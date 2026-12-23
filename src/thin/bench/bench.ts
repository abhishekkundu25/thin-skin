import * as THREE from "three";
import { Flight, middleOf, type Flyer, type Launch } from "../../arena/flight";
import { SurfaceKind, type BodyShape, type CutPlane, type CutResult, type DeformedSurface, type MouldId, type Vec3 } from "../../core/types";
import { cutBody, deformSurface } from "../../geometry";
import { GAP, HEAVY, type Level } from "../../liquid/loose";
import { pointsIn, poseOf, sidesOf, SPECK, toRest, toWorld, type Pose, type Side } from "../../liquid/pocket";
import { RemoteLiquids } from "../../liquid/remote";
import { stiffnessOf, type Stiffness } from "../../physics/material";
import type { Stage } from "../../render/stage";
import { FLAVOURS, LIQUIDS, type Flavour } from "../../render/flavours";
import { MM, PEELED, type Bench, type Command, type GameEvent, type LiquidId, type Order, type Spot } from "../contract";
import { Blade, type Line, type Seen } from "./blade";
import * as feel from "./feel";
import { clearanceOf, gapOf, honeyOf, Lodging, type Honey, type Vec } from "./honey";
import { interiorOf, type Interior } from "./interior";
import { shapeOf } from "./moulds";
import { nearness, Outline } from "./outline";
import type { Part, Piece } from "./piece";
import { quiver, type Thin } from "./quiver";
import { Thread } from "./thread";
import { Wreck } from "./wreck";

/** What the bench shows itself on. */
export type Scene = Pick<Stage, "addBody" | "updateBody" | "removeBody" | "setLiquids"> & {
  /** Where the inside of the jelly that hangs there is at rest now, by which its honey can be drawn just where a cut would meet it. */
  setInterior?(id: number, interior: Interior): void;
};

/** How finely loose honey is divided: a pocket is about so many particles. When its thread is too slow for that, there are fewer. */
const FINE = 2200, COARSE = 900, MOST = { fine: 3000, coarse: 1200 } as const;
/** It is too slow when liquid is older than so many frames on average, for so many seconds. */
const LATE = 1.7, PATIENCE = 1;
/** A frame never counts as longer than this. */
const LONGEST = 1 / 30;
/** Frames of a rehearsal, and the milliseconds after which nobody waits for a worker any more. */
const REHEARSED = 50, LONGEST_WAIT = 1500;
/** Seconds between two events about the blade. */
const BLADE_BEAT = 0.05;
/** Metres that a finger goes before a stroke that cuts nothing is told. Less is a tap. */
const TAP = 0.5;
/** Millimetres by which a plane may move for a clean face, in this order. Above 0 is away from the honey. */
const NUDGES = [0, 0.02, -0.02, 0.05, 0.1, -0.05, 0.2] as const;
/** Honey that falls out of the picture is told when it is this part of a pocket, and so many seconds after the last. */
const DROP = 0.02, DROP_BEAT = 0.12;
/** So far beyond the side of the picture something is gone. */
const BEYOND = 0.4;

/** The one that hangs there and can be cut. */
interface Jelly {
  readonly order: Order;
  readonly thread: Thread;
  readonly honey: Honey;
  piece: Piece;
  /** Where it is as a whole. */
  pose: Pose;
  lodging: Lodging;
  /** Metres of jelly over each point of the honey, and the least of them. */
  readonly skins: Float32Array;
  thinnest: number;
  /** Where the cuts have left it thin. */
  readonly thin: Thin[];
  /** Seconds since it was ordered. */
  age: number;
  isReady: boolean;
}

/** One that goes up and away. */
interface Leaving {
  readonly piece: Piece;
  /** Or only to make room. */
  readonly isKept: boolean;
}

const clamp = (a: number, low: number, high: number): number => Math.min(high, Math.max(low, a));
const seen = (x: number, y: number, z: number): Spot => ({ x: x * nearness(z), y: y * nearness(z) });

/** The bench with real jelly on it. Needs no page, so tests and other programs can play on it. */
export class JellyBench implements Bench {
  half: Spot = { x: 7.2, y: 4.5 };
  time = 0;
  readonly flight = new Flight();
  readonly blade = new Blade();
  readonly liquids: RemoteLiquids;
  /** All the jelly there is, by the number of its body. */
  readonly pieces = new Map<number, Piece>();
  private jelly: Jelly | null = null;
  private leaving: Leaving[] = [];
  private wreck: Wreck | null = null;
  /** Where the honey that is loose came from, what it is, and how much it was. */
  private last: { readonly x: number; readonly liquid: LiquidId; readonly much: number } | null = null;
  private events: GameEvent[] = [];
  private pace = 1;
  /** Where the pace goes to, and how much it changes in a real second. */
  private goal = { pace: 1, rate: 0 };
  private rehearsing = false;
  private coarse = false;
  /** Seconds for which liquid was too late, less those in which it was not. */
  private lateness = 0;
  private bladeBeat = 0;
  /** All honey there was in the last frame, how much has left the picture since that was told, and when that was. */
  private honey = { volume: 0, fallen: 0, told: 0 };
  /** Whether this stroke has cut something. */
  private hasCut = false;
  private look_: Seen | null = null;
  private interior: Interior | undefined;
  private readonly stiffness: Stiffness = { shear: 0, bulk: 0, viscosity: 0, slow: 0 };

  constructor(private readonly scene: Scene, liquids = new RemoteLiquids(LIQUIDS.map(({ id }) => id))) {
    this.liquids = liquids;
    stiffnessOf({ firmness: feel.FIRMNESS, damping: feel.DAMPING }, this.stiffness);
    liquids.brim = true;
    liquids.onGush = ({ x, y, z }, strength) => this.gush(seen(x, y, z), strength);
    this.resize(this.half);
    scene.setLiquids(liquids);
  }

  /** The picture has another size now. */
  resize(half: Spot): void {
    this.half = half;
    this.liquids.sky = { ...half, drag: 0 };
  }

  do(command: Command): void {
    this.endRehearsal();
    this.obey(command);
  }

  private obey(command: Command): void {
    switch (command.kind) {
      case "hang":
        return this.hang(command.order);
      case "take":
        return this.take();
      case "time":
        this.goal = { pace: command.pace, rate: command.over > 0 ? Math.abs(command.pace - this.pace) / command.over : 0 };
        if (command.over <= 0) this.pace = command.pace;
        return;
      case "clear":
        for (const id of this.pieces.keys()) this.scene.removeBody(id);
        this.pieces.clear();
        this.flight.clear();
        this.liquids.clear();
        this.jelly = this.wreck = this.look_ = this.last = null;
        this.leaving = [];
        this.blade.forget();
        return;
    }
  }

  stroke(phase: "start" | "move" | "end", at: Spot): void {
    this.endRehearsal();
    this.lead(phase, at);
  }

  private lead(phase: "start" | "move" | "end", at: Spot): void {
    const { blade } = this;
    if (phase === "move") return blade.move(at);
    if (phase === "start") {
      this.bladeBeat = 0;
      this.hasCut = false;
      blade.start(at);
    } else {
      if (!blade.down) return;
      blade.move(at);
      blade.end();
    }
    this.events.push({ kind: "stroke", time: this.time, stroke: blade.stroke, phase, at });
  }

  touches(at: Spot): boolean {
    const jelly = this.look();
    return jelly !== null && jelly.outline.outside(at) < feel.FINGER;
  }

  /** The straight cut that the blade would make if it went on as it does, while it is in the jelly. */
  get aim(): { readonly from: Spot; readonly to: Spot } | null {
    const jelly = this.look();
    return jelly && this.blade.aim(jelly);
  }

  /** How far the honey and all of the jelly reach in a direction of the picture at this moment, in metres from its middle. */
  reach({ x, y }: Spot): { readonly honey: number; readonly jelly: number } | null {
    const { jelly } = this, now = this.look();
    if (!jelly || !now) return null;
    const { position: p } = jelly.piece.surface, honey = now.honey.reduce((far, a, i, all) => (i % 2 ? far : Math.max(far, x * (a + now.x) + y * (all[i + 1]! + now.y))), -Infinity);
    return { honey, jelly: p.reduce((far, a, i) => (i % 3 ? far : Math.max(far, (x * a + y * p[i + 1]!) * nearness(p[i + 2]!))), -Infinity) };
  }

  step(real: number): readonly GameEvent[] {
    return this.rehearsing ? [] : this.advance(real);
  }

  /**
   * Plays a jelly, a cut and a burst that nobody hears of. An engine compiles code when it first runs, so without this the
   * first cut of a game stutters. `draw` is called after some of the steps. Then the same once more for the thread of the
   * liquid, as fast as that wakes up and answers. It ends as soon as somebody wants to play.
   */
  async rehearse(draw: () => void): Promise<void> {
    this.rehearsing = true;
    for (let i = 0; i < REHEARSED; i++) {
      this.practise(i);
      if (i % 12 === 3) draw();
    }
    // Only the last of these pictures is ever shown, and nothing is to be in that.
    this.obey({ kind: "clear" });
    draw();
    const end = performance.now() + LONGEST_WAIT;
    for (let i = 0; this.rehearsing && i < REHEARSED && performance.now() < end; ) {
      await new Promise((done) => setTimeout(done, 0));
      if (this.rehearsing && this.liquids.isIdle) this.practise(i++);
    }
    this.endRehearsal();
  }

  private practise(i: number): void {
    if (i === 0) {
      this.obey({ kind: "clear" });
      this.obey({ kind: "hang", order: { id: 0, mould: "cube", flavour: "lime", liquid: "honey", size: 2, turn: 0.2, lean: 0, swing: 0, beat: 1 } });
    }
    for (const [begin, from, to] of [[26, { x: -5, y: 1.25 }, { x: 5, y: 1.3 }], [34, { x: 5, y: 0.1 }, { x: -5, y: 0 }]] as const) {
      if (i === begin) this.lead("start", from);
      if (i > begin && i <= begin + 3) this.lead(i === begin + 3 ? "end" : "move", { x: from.x + ((to.x - from.x) * (i - begin)) / 3, y: from.y + ((to.y - from.y) * (i - begin)) / 3 });
    }
    this.advance(1 / 60);
  }

  private endRehearsal(): void {
    if (!this.rehearsing) return;
    this.rehearsing = false;
    this.obey({ kind: "clear" });
    this.lead("end", this.blade.at);
    Object.assign(this, { time: 0, lateness: 0, events: [] });
    this.blade.stroke = 0;
  }

  private advance(real: number): readonly GameEvent[] {
    const wait = clamp(real, 0, LONGEST), { goal, blade } = this;
    this.pace += clamp(goal.pace - this.pace, -goal.rate * wait, goal.rate * wait);
    const dt = wait * this.pace;
    if (wait > 0 && blade.active) {
      const isEnd = !blade.down, { at, way } = blade;
      blade.sweep(wait, this.jelly?.isReady ? this.look(dt) : null, (line) => this.cut(line));
      if (isEnd && !this.hasCut && way > TAP) this.events.push({ kind: "past", time: this.time, stroke: blade.stroke, at, ...(blade.missed && { why: blade.missed }) });
      this.tellBlade(wait);
    }
    if (dt > 0) this.move(dt);
    return this.events.splice(0);
  }

  /** The jelly as it was drawn last, for the blade. `dt` is the step that comes. */
  private look(dt = 0): Seen | null {
    const { jelly } = this;
    if (!jelly) return null;
    if (!this.look_) {
      const { pose, thread: { point }, lodging, honey: { points }, piece: { surface, state: { position } } } = jelly, { x, y, z } = toWorld(pose, point.x, point.y, point.z), at = seen(x, y, z);
      const honey = new Float32Array((2 * points.length) / 3), here: Vec = [0, 0, 0];
      for (let v = 0; v < honey.length / 2; v++) {
        lodging.place(position, points[3 * v]!, points[3 * v + 1]!, points[3 * v + 2]!, here);
        const near = nearness(here[2]);
        honey[2 * v] = here[0] * near - at.x;
        honey[2 * v + 1] = here[1] * near - at.y;
      }
      this.look_ = { outline: new Outline(surface.position), honey, ...at, dx: 0, dy: 0 };
    }
    const { piece: { state: { drift: [vx, vy], middle: [, , z] } } } = jelly, near = nearness(z);
    return { ...this.look_, dx: vx * near * dt, dy: vy * near * dt };
  }

  private move(dt: number): void {
    this.time += dt;
    const { flight, pieces, liquids, jelly, wreck, half } = this, fall = feel.FALL * half.y;
    for (const { state } of pieces.values()) state.fall = fall;
    if (jelly) {
      const { thread, piece: { state } } = jelly;
      state.fall = 0;
      jelly.age += dt;
      this.come(jelly);
      thread.step(dt);
      thread.lead(flight, state, jelly.pose, dt);
      quiver(flight, state, jelly.pose, jelly.thin, this.time, dt);
    }
    wreck?.step(dt, fall);
    for (const one of this.leaving) this.whisk(one, dt);
    const steps = Math.max(1, Math.ceil(dt / feel.STEP - 1e-6));
    flight.step(steps, dt / steps, this.stiffness);
    if (jelly) jelly.pose = poseOf(jelly.piece.state);
    this.look_ = null;
    for (const piece of [...pieces.values()]) {
      if (piece.fades < Infinity) piece.fades -= dt;
      if (this.isGone(piece)) this.lose(piece);
      else this.draw(piece);
    }
    if (jelly) this.tellInterior(jelly);
    if (jelly && !jelly.isReady && jelly.age >= feel.COME.ready) this.welcome(jelly);
    liquids.step(dt, bodiesOf(pieces.values()), fall);
    liquids.flush(pieces.values());
    this.tellFallen();
    if (liquids.lag === 0 || this.coarse) return;
    // Then it stays so. A change to and fro would show.
    this.lateness = Math.max(0, this.lateness + dt * Math.sign(liquids.lag / dt - LATE));
    if (this.lateness > PATIENCE) this.coarse = true;
  }

  private tellInterior({ honey, lodging, piece: { state }, pose }: Jelly): void {
    if (this.scene.setInterior) this.scene.setInterior(state.id, (this.interior = interiorOf(honey, lodging, state, pose, this.interior)));
  }

  /** Finds the surface of a piece again, smaller while it fades or has just come. */
  private draw(piece: Piece): void {
    const { state, surface, fades } = piece, { jelly } = this;
    deformSurface(state.shape, state.position, surface);
    const grown = jelly?.piece === piece ? jelly.age / feel.COME.grows : fades / feel.SLICES.fades;
    if (grown < 1) shrink(piece, grown);
    this.scene.updateBody(state.id);
  }

  private hang(order: Order): void {
    this.drop();
    const { mould, size, id } = order, shape = shapeOf(mould), honey = honeyOf(mould), { from, over, spins } = feel.COME;
    const thread = new Thread(order, new THREE.Vector3(0, heightOf(shape) / 2, 0), 2.4 * id, 2 * Math.PI * order.turn + (order.turn < 0 ? -spins : spins));
    thread.place.set(0, 0, from);
    const turn = thread.turn.clone(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(turn), speed = (-3 * from) / over;
    const middle = new THREE.Vector3(...middleOf(shape)), axis = up.clone().multiplyScalar(thread.rate), v = new THREE.Vector3();
    const launch: Launch = (rest, x, to, at) => {
      p.fromArray(rest).add(middle).sub(thread.point).multiplyScalar(size).applyQuaternion(turn);
      const along = p.dot(up);
      // Longer and thinner at first, and then to and fro.
      v.crossVectors(axis, p).addScaledVector(p, -feel.JOY / 2).addScaledVector(up, 1.5 * feel.JOY * along);
      v.z += speed;
      p.add(thread.place).toArray(x, at);
      v.toArray(to, at);
    };
    const state = this.flight.add(shape, size, launch);
    if (!state) throw new RangeError("there is no room for a jelly");
    const piece: Piece = { state, surface: surfaceFor(shape), order, share: 1, sides: [], fades: Infinity };
    const skins = honey.walls.map((wall) => wall * size);
    this.jelly = { order, thread, honey, piece, pose: poseOf(state), lodging: new Lodging(shape), skins, thinnest: Math.min(...skins), thin: [], age: 0, isReady: false };
    this.grade(honey, size);
    this.liquids.fill(state, mould, order.liquid);
    this.show(piece);
  }

  /** Chooses how large the particles are, so that the honey in this jelly is always as many of them. */
  private grade({ mould }: Honey, size: number): void {
    const { liquids, coarse } = this, volume = (pointsIn(mould).length / 3) * SPECK * size ** 3;
    const scale = Math.cbrt(volume / (HEAVY * (coarse ? COARSE : FINE))) / GAP;
    const level: Level = { scale, pace: 2.1, most: coarse ? MOST.coarse : MOST.fine, thin: feel.THIN };
    liquids.grain = level;
    // This one is only used when there is no thread for it.
    if (liquids.loose.count === 0) liquids.loose.refine(level);
  }

  /** The way out of the dark. */
  private come({ thread, age }: Jelly): void {
    const { from, over } = feel.COME, left = Math.max(0, 1 - age / over);
    thread.place.z = from * left ** 3;
    thread.speed.z = (-3 * from * left ** 2) / over;
  }

  private welcome(jelly: Jelly): void {
    const { order: { id }, pose, thread: { point }, thinnest } = jelly, { x, y, z } = toWorld(pose, point.x, point.y, point.z);
    jelly.isReady = true;
    this.events.push({ kind: "hung", time: this.time, id, at: seen(x, y, z), skin: thinnest * MM, bare: bareOf(jelly) });
  }

  private take(isKept = true): void {
    const { jelly } = this;
    if (!jelly) return;
    this.jelly = this.look_ = null;
    this.blade.forget();
    this.leaving.push({ piece: jelly.piece, isKept });
  }

  /** Makes room for another one. What is left of one that has burst falls. */
  private drop(): void {
    this.take(false);
    this.wreck = null;
  }

  /** Pulls it up and out, its top first. */
  private whisk(one: Leaving, dt: number): void {
    const { piece: { state } } = one, { over, stretch } = feel.WHISK, [, my, mz] = state.middle;
    const push = ((2 * (this.half.y / nearness(mz) + state.reach)) / over ** 2) * dt;
    state.fall = 0;
    this.flight.push(state, (_x, y, _z, v, i) => (v[i + 1]! += push * (1 + (stretch * (y - my)) / state.reach)));
  }

  private isGone({ state: { middle: [x, y, z], drift: [vx, vy], reach }, fades }: Piece): boolean {
    const near = nearness(z), { half } = this;
    return fades <= 0 || (vy < 0 && (y + reach) * near < -half.y) || (vy > 0 && (y - reach) * near > half.y) || (vx * x > 0 && (Math.abs(x) - reach) * near > half.x + BEYOND);
  }

  private lose(piece: Piece): void {
    const { state: { id, middle: [x, y, z], drift: [, vy] }, order, share } = piece, left = this.leaving.findIndex((one) => one.piece === piece);
    if (vy < 0 && y < 0 && piece.fades > 0) this.events.push({ kind: "splash", time: this.time, at: { x: x * nearness(z), y: -this.half.y }, liquid: null, strength: clamp(5 * share, 0.1, 1) });
    this.liquids.remove(id);
    this.flight.remove(id);
    this.scene.removeBody(id);
    this.pieces.delete(id);
    if (this.wreck?.body === piece) this.wreck = null;
    if (left < 0) return;
    const [{ isKept }] = this.leaving.splice(left, 1) as [Leaving];
    if (isKept) this.events.push({ kind: "gone", time: this.time, id: order.id });
  }

  private show(piece: Piece): void {
    const { state, surface, order: { flavour, liquid, mould, id } } = piece;
    deformSurface(state.shape, state.position, surface);
    this.scene.addBody(state.id, state.shape, surface, { flavour: flavourOf(flavour), filling: this.liquids.has(state.id) ? liquidOf(liquid) : null, clear: true, mould, jelly: id });
    this.pieces.set(state.id, piece);
  }

  /** The blade has gone through the jelly along this line. Either a slice comes off, or the honey does. */
  private cut(line: Line): void {
    const { jelly } = this;
    if (!jelly) return;
    const { from, to } = line, eye = new THREE.Vector3(0, 0, feel.EYE), a = new THREE.Vector3(from.x, from.y, 0);
    // The plane goes through the eye, so that the cut is where the blade seems to be.
    const normal = a.clone().sub(eye).cross(new THREE.Vector3(to.x, to.y, 0).sub(eye)).normalize();
    const plane: CutPlane = { origin: [a.x, a.y, 0], normal: normal.toArray() as unknown as Vec3, roughness: 0, seed: 1 };
    const { low, lowAt, high, highAt, all } = clearanceOf(jelly.honey, jelly.lodging, jelly.piece.state, { normal: plane.normal as [number, number, number], far: normal.dot(a) });
    if (low < 0 && high > 0) {
      const isAbove = high < -low;
      // Only the line goes on into the honey, but the blade was never near it.
      if (!this.wasThere(line, isAbove ? highAt : lowAt, isAbove ? all : all.map((d) => -d))) return;
      return this.burst(jelly, line, plane, { wide: high - low, out: isAbove ? 1 : -1, ...(isAbove ? { deep: high, at: highAt } : { deep: -low, at: lowAt }) });
    }
    const { piece } = jelly, side = low >= 0 ? 1 : -1, wobble = this.flight.wobbleOf(piece.state), made = this.part(jelly, line, plane, side, Math.min(Math.abs(low), Math.abs(high)));
    if (!made) return;
    const { skin, at, before } = this.skinUnder(jelly, piece, made.plane, side, { far: Math.min(Math.abs(low), Math.abs(high)) + made.moved, at: side > 0 ? lowAt : highAt });
    for (let v = 0; v < all.length; v++) jelly.skins[v] = Math.min(jelly.skins[v]!, Math.abs(all[v]!) + made.moved);
    jelly.thinnest = Math.min(jelly.thinnest, skin);
    jelly.thin.push({ at: toRest(jelly.pose, ...at), out: jelly.piece.sides.at(-1)!.normal, skin: skin * MM });
    const bare = bareOf(jelly), { order: { id, liquid, flavour }, share } = jelly.piece;
    this.hasCut = true;
    this.events.push({
      kind: "shave", time: this.time, id, stroke: line.stroke, at: seen(...at), from, to, speed: line.speed, slice: piece.share - share, left: share,
      skin: skin * MM, before: before * MM, thinnest: jelly.thinnest * MM, bare, liquid, flavour, wobble: clamp(wobble / feel.WILD, 0, 1),
    });
  }

  /** Whether the blade itself, and not only the line that it stands for, was next to any honey that lies beyond the plane. `most` is where that is farthest beyond. */
  private wasThere({ made: { from, to } }: Line, most: Vec, beyond: Float32Array): boolean {
    const { x, y, honey } = this.look()!, long = Math.hypot(to.x - from.x, to.y - from.y) || 1, ux = (to.x - from.x) / long, uy = (to.y - from.y) / long;
    const isNear = (spot: Spot): boolean => {
      const at = (spot.x - from.x) * ux + (spot.y - from.y) * uy;
      return at > -feel.NEAR && at < long + feel.NEAR;
    };
    return isNear(seen(...most)) || beyond.some((far, v) => far > 0 && isNear({ x: honey[2 * v]! + x, y: honey[2 * v + 1]! + y }));
  }

  /**
   * How much jelly is left between the face of a new cut and the honey, where that is least, and how much there was. `nearest`
   * is where the honey comes nearest to the plane. Mostly the face is there. But an earlier cut can have taken the jelly away
   * at that place, and then the new face is somewhere else, and so is its skin. `old` is the jelly before the cut.
   */
  private skinUnder({ honey, lodging, piece }: Jelly, old: Piece, { origin, normal }: CutPlane, side: 1 | -1, nearest: { readonly far: number; readonly at: Vec }): { skin: number; at: Vec; before: number } {
    const out = normal.map((n) => -side * n) as Vec, straight = thickness(old, nearest.at, out);
    if (straight > nearest.far - 1e-4) return { skin: nearest.far, at: nearest.at, before: Math.max(straight, nearest.far) };
    const { state, surface: { position: p } } = piece, { rest, kind, indices } = state.shape.surface, now: number[] = [], then: number[] = [];
    const isNew = kind.map((one, v) => +(one === SurfaceKind.Cut && Math.abs((p[3 * v]! - origin[0]) * normal[0] + (p[3 * v + 1]! - origin[1]) * normal[1] + (p[3 * v + 2]! - origin[2]) * normal[2]) < 1e-3));
    for (let i = 0; i < indices.length; i += 3) {
      const corners = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
      if (corners.every((v) => isNew[v])) for (const v of corners) now.push(p[3 * v]!, p[3 * v + 1]!, p[3 * v + 2]!), then.push(rest[3 * v]!, rest[3 * v + 1]!, rest[3 * v + 2]!);
    }
    if (now.length === 0) return { skin: nearest.far, at: nearest.at, before: nearest.far };
    const { far, at, from } = gapOf(honey, lodging, state, { now, rest: then });
    return { skin: far, at, before: Math.max(far, thickness(old, at, from.map((q, k) => (q - at[k]!) / far) as Vec)) };
  }

  /**
   * Cuts a slice off. What holds the honey is on this side of the plane and goes on hanging. Where the cutter cannot close the
   * face, the plane moves by hundredths of a millimetre, but never into the honey, which is so far away. Returns how far it
   * was `moved` away from it and where it is then, or null when there was nothing to cut off.
   */
  private part(jelly: Jelly, line: Line, asked: CutPlane, side: 1 | -1, skin: number): { readonly plane: CutPlane; readonly moved: number } | null {
    const { piece, honey } = jelly, { state } = piece;
    let result: CutResult | null = null, plane = asked, moved = 0;
    for (const try_ of NUDGES) {
      if (try_ <= -skin * MM) continue;
      moved = try_ / MM;
      plane = { ...asked, origin: asked.origin.map((o, k) => o - side * moved * asked.normal[k]!) as unknown as Vec3 };
      if ((result = cutBody(state, plane, true))) break;
    }
    if (!result || result.pieces.length < 2) return null;
    const whole = poseOf(state), states = this.flight.split(state.id, result);
    if (!states) return null;
    const lodgings = states.map(({ shape }) => new Lodging(shape)), { points } = honey;
    const holds = lodgings.map((lodging, i) => {
      let count = 0;
      if (result.pieces[i]!.side === side) for (let v = 0; v < points.length; v += 9) count += +lodging.has(points[v]!, points[v + 1]!, points[v + 2]!);
      return count;
    });
    const own = holds.indexOf(Math.max(...holds)), sides = sidesOf(whole, plane, states.map(poseOf));
    this.liquids.pass(state.id, states[own]!, sides[own]!);
    const made = this.replace(piece, states, sides);
    const kept = made[own]!;
    jelly.piece = kept;
    jelly.pose = poseOf(kept.state);
    jelly.lodging = lodgings[own]!;
    this.look_ = null;
    made.forEach((one, i) => i !== own && this.fling(one, line, plane, result.pieces[i]!.side));
    this.shove(kept.state, line, plane, side);
    this.thin();
    return { plane, moved };
  }

  /** A slice flies off, along with the blade and into the dark. */
  private fling({ state }: Piece, { from, to, speed }: Line, { normal: [nx, ny, nz] }: CutPlane, side: number, more = 0): void {
    const { along, back, lift, tumble } = feel.SLICE, away = feel.SLICE.away + more, [mx, my, mz] = state.middle, long = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const drag = (along * speed) / long, dx = drag * (to.x - from.x), dy = drag * (to.y - from.y);
    // It turns over the edge of the cut, away from the jelly.
    const tx = side * tumble * ny, ty = -side * tumble * nx;
    this.flight.push(state, (x, y, z, v, i) => {
      v[i]! += side * nx * away + dx + ty * (z - mz);
      v[i + 1]! += side * ny * away + dy + lift - tx * (z - mz);
      v[i + 2]! += side * nz * away - back + tx * (y - my) - ty * (x - mx);
    });
  }

  /** The jelly feels the blade, most of all next to the cut. */
  private shove(state: Flyer, { from, to, speed }: Line, { origin: [ox, oy, oz], normal: [nx, ny, nz] }: CutPlane, side: number): void {
    const { back, along, ripple, deep } = feel.SHOVE, far = deep * state.size, long = Math.hypot(to.x - from.x, to.y - from.y) || 1, drag = (along * speed) / long, dx = drag * (to.x - from.x), dy = drag * (to.y - from.y);
    this.flight.push(state, (x, y, z, v, i) => {
      const near = Math.exp(-Math.abs((x - ox) * nx + (y - oy) * ny + (z - oz) * nz) / far), out = side * (back - ripple * near), drawn = 1 + 2 * near;
      v[i]! += nx * out + dx * drawn;
      v[i + 1]! += ny * out + dy * drawn;
      v[i + 2]! += nz * out;
    });
  }

  /** The honey was hit, and comes out of both sides. `at` is where it reaches farthest beyond the plane, and `out` whether that is along its normal or against it. */
  private burst(jelly: Jelly, line: Line, plane: CutPlane, { deep, wide, at, out }: { readonly deep: number; readonly wide: number; readonly at: Vec; readonly out: 1 | -1 }): void {
    const { piece, thread, order: { id, liquid, flavour }, thinnest, pose } = jelly, { from, to, speed } = line, before = thickness(piece, at, plane.normal.map((n) => out * n) as Vec);
    this.hasCut = true;
    this.events.push({ kind: "burst", time: this.time, id, at: seen(...at), from, to, speed, deep: deep * MM, before: before * MM, thinnest: thinnest * MM, liquid, flavour });
    this.jelly = this.look_ = null;
    this.last = { x: seen(...at).x, liquid, much: this.liquids.volumeIn(piece.state.id) || 1 };
    const parts = this.split(piece, plane), point = toRest(pose, ...at);
    if (!parts) return this.liquids.burst(piece.state.id, 1, 2);
    const main = parts.reduce((a, b) => (a.piece.share > b.piece.share ? a : b));
    for (const { piece: one, side } of parts) if (one !== main.piece) this.fling(one, line, plane, side, feel.BURST.lid);
    this.wreck = new Wreck(this.hands, main.piece, thread, { at: point, face: main.piece.sides.at(-1)!, deep: feel.BURST.deeper * wide - deep, wide: 0.5 * wide });
  }

  private readonly hands = {
    flight: this.flight,
    split: (piece: Piece, plane: CutPlane) => this.split(piece, plane),
    push: (at: Vec, way: Vec, reach: number) => this.liquids.push(at, way, reach),
  };

  /** Cuts a piece and its honey along a plane. Returns null when nothing was cut. */
  private split(piece: Piece, plane: CutPlane): Part[] | null {
    const { state } = piece, result = cutBody(state, plane), whole = poseOf(state), states = result && result.pieces.length > 1 ? this.flight.split(state.id, result) : null;
    if (!result || !states) return null;
    const sides = sidesOf(whole, plane, states.map(poseOf));
    this.liquids.split(state.id, whole, states, sides);
    return this.replace(piece, states, sides).map((one, i) => ({ piece: one, side: result.pieces[i]!.side }));
  }

  /** Puts the parts of a piece in its place. */
  private replace({ state: { id, shape }, order, share, sides: before }: Piece, states: readonly Flyer[], sides: readonly Side[]): Piece[] {
    this.scene.removeBody(id);
    this.pieces.delete(id);
    return states.map((state, i) => {
      const one: Piece = { state, surface: surfaceFor(state.shape), order, share: (share * state.shape.volume) / shape.volume, sides: [...before, sides[i]!], fades: Infinity };
      this.show(one);
      return one;
    });
  }

  /** Too many slices only hide the jelly. */
  private thin(): void {
    const slices = [...this.pieces.values()].filter((piece) => piece !== this.jelly?.piece && piece.fades === Infinity && !this.leaving.some((one) => one.piece === piece));
    for (const slice of slices.slice(0, Math.max(0, slices.length - feel.SLICES.most))) slice.fades = feel.SLICES.fades;
  }

  private tellBlade(real: number): void {
    const { blade } = this;
    this.bladeBeat -= real;
    if (this.bladeBeat > 0 || !blade.down) return;
    this.bladeBeat = BLADE_BEAT;
    this.events.push({ kind: "blade", time: this.time, at: blade.at, speed: blade.speed });
  }

  /** Tells of honey that has left the picture. */
  private tellFallen(): void {
    const { honey, liquids: { volume }, last, time, half } = this;
    honey.fallen = last ? honey.fallen + Math.max(0, honey.volume - volume) / last.much : 0;
    honey.volume = volume;
    if (!last || honey.fallen < DROP || time < honey.told + DROP_BEAT) return;
    this.events.push({ kind: "splash", time, at: { x: last.x, y: -half.y }, liquid: last.liquid, strength: clamp(4 * honey.fallen, 0.1, 1) });
    Object.assign(honey, { fallen: 0, told: time });
  }

  private gush(at: Spot, strength: number): void {
    if (this.last) this.events.push({ kind: "gush", time: this.time, at, liquid: this.last.liquid, strength });
  }
}

/** The part of the honey that is under a skin that is hardly there. */
const bareOf = ({ honey: { shares }, skins }: Jelly): number => shares.reduce((sum, share, v) => sum + (skins[v]! * MM < PEELED ? share : 0), 0);

/** How far it is from a place in a jelly to its outside in a direction. */
function thickness({ surface: { position: p }, state: { shape: { surface: { indices } } } }: Piece, [ox, oy, oz]: Vec, [dx, dy, dz]: Vec): number {
  let most = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * indices[i]!, b = 3 * indices[i + 1]!, c = 3 * indices[i + 2]!;
    const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!, vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
    const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-12) continue;
    const tx = ox - p[a]!, ty = oy - p[a + 1]!, tz = oz - p[a + 2]!, s = (tx * px + ty * py + tz * pz) / det;
    if (s < 0 || s > 1) continue;
    const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, t = (dx * qx + dy * qy + dz * qz) / det;
    if (t < 0 || s + t > 1) continue;
    const far = (vx * qx + vy * qy + vz * qz) / det;
    if (far > 0 && (most === 0 || far < most)) most = far;
  }
  return most;
}

/** Draws the surface of a piece together around its middle. */
function shrink({ surface: { position: p }, state: { middle: [x, y, z] } }: Piece, part: number): void {
  const t = Math.max(0, part), size = t * (2 - t);
  for (let i = 0; i < p.length; i += 3) (p[i] = x + size * (p[i]! - x)), (p[i + 1] = y + size * (p[i + 1]! - y)), (p[i + 2] = z + size * (p[i + 2]! - z));
}

function surfaceFor({ surface: { rest: { length } } }: BodyShape): DeformedSurface {
  return { position: new Float32Array(length), normal: new Float32Array(length) };
}

/** The highest point of a shape at rest. */
const heightOf = ({ surface: { rest } }: BodyShape): number => rest.reduce((high, y, i) => (i % 3 === 1 && y > high ? y : high), 0);

/** The pieces as the liquid wants them. */
function* bodiesOf(pieces: Iterable<Piece>): Iterable<{ readonly state: Flyer; readonly surface: DeformedSurface; readonly mould: MouldId; readonly sides: readonly Side[] }> {
  for (const { state, surface, sides, order: { mould } } of pieces) yield { state, surface, sides, mould };
}

const flavourOf = (id: string): Flavour => FLAVOURS.find((flavour) => flavour.id === id) ?? FLAVOURS[0]!;
const liquidOf = (id: string): Flavour => LIQUIDS.find((liquid) => liquid.id === id) ?? LIQUIDS[0]!;
