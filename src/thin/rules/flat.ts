/**
 * A bench without jelly, for tests, for players made of code and for play-flat.html. It keeps the contract: a mould full of
 * points hangs there and turns, the blade takes all points beyond a plane through the eye, and the skin is what is left
 * between that plane and the honey.
 */
import { EYE } from "../bench/feel.ts";
import { MM, PEELED, type Bench, type GameEvent, type Order, type Spot } from "../contract.ts";
import { solidOf, type Solid } from "./solids.ts";

type Vec = readonly [number, number, number];

/** The face of a cut, as it lies in the mould: which way it looks, and how far it is from the middle. */
export interface Face {
  readonly normal: Vec;
  readonly far: number;
}

export interface Hanging {
  readonly order: Order;
  readonly solid: Solid;
  readonly faces: readonly Face[];
  /** Which points inside are still there. */
  readonly stays: Uint8Array;
  readonly thinnest: number;
  readonly bare: number;
  readonly burst: boolean;
  /** Seconds since it came. */
  readonly age: number;
}

/** What one sees of it: points as x and y in the picture. */
export interface View {
  readonly honey: Float32Array;
  readonly jelly: Float32Array;
}

export interface FlatBench extends Bench {
  half: Spot;
  readonly hanging: Hanging | null;
  /** How it will be seen in so many seconds. */
  look(ahead?: number): View | null;
  /** From a place in the mould to the picture. */
  see(ahead?: number): (x: number, y: number, z: number) => Spot;
}

/** Seconds until it can be cut, and those of its wobble. */
const COMES = 0.3, CALMS = 0.4;
/** How far it shakes, in metres, and how often in a second. */
const SHAKES = 0.09, BEATS = 2.6;
/** A slice that is a smaller part of the whole does not count. */
const LEAST = 0.003;
/** Points this near to the blade are under it, for a jelly of size 1, and the blade is looked at so often on its way. */
const NEAR = 0.075, STEP = 0.08;
/** The blade has to go through this part of what is before it, when it is lifted inside. */
const ENOUGH = 0.6;

/** The state of a jelly that hangs there. */
interface Held extends Hanging {
  faces: Face[];
  thinnest: number;
  bare: number;
  burst: boolean;
  age: number;
  left: number;
  /** How thick the jelly over each point of the honey is, in metres. */
  readonly over: Float32Array;
  /** Since when it shakes, and where to. */
  shaken: number;
  shake: Spot;
}

export function createFlatBench(half: Spot): FlatBench {
  let time = 0, pace = 1, goal = 1, change = 0, held: Held | null = null, events: GameEvent[] = [];
  let stroke = 0, blade: Spot | null = null, went = 0;
  /** Where the blade came into the jelly, and when that was in real seconds. */
  let since: (Spot & { readonly at: number }) | null = null, clock = 0, hits = 0;
  let moves: { phase: "start" | "move" | "end"; at: Spot }[] = [];

  /** Where it is and how it is turned. */
  function pose({ order, age, shaken, shake }: Held, ahead: number) {
    const t = age + ahead, angle = 2 * Math.PI * order.turn * t, rest = shaken + ahead, wild = Math.exp(-rest / CALMS) * Math.sin(2 * Math.PI * BEATS * rest);
    return {
      cos: Math.cos(angle), sin: Math.sin(angle), up: Math.cos(order.lean), aside: Math.sin(order.lean), size: order.size,
      x: order.swing * Math.sin(2 * Math.PI * order.beat * t) + shake.x * wild, y: shake.y * wild,
    };
  }
  type Pose = ReturnType<typeof pose>;

  const seer = ({ cos, sin, up, aside, size, x: ox, y: oy }: Pose) => (x: number, y: number, z: number): Spot => {
    const wide = x * cos + z * sin, deep = EYE / (EYE - size * (z * cos - x * sin));
    return { x: (ox + size * (wide * up - y * aside)) * deep, y: (oy + size * (wide * aside + y * up)) * deep };
  };

  /** The plane through the eye and a line in the picture, as it lies in the mould. */
  function faceOf(a: Spot, b: Spot, { cos, sin, up, aside, size, x, y }: Pose): Face {
    const dx = b.x - a.x, dy = b.y - a.y, n = [dy * EYE, -dx * EYE, dy * a.x - dx * a.y] as const, long = Math.hypot(...n);
    const [nx, ny, nz] = n.map((k) => k / long) as [number, number, number], wide = nx * up + ny * aside;
    return { normal: [wide * cos - nz * sin, ny * up - nx * aside, wide * sin + nz * cos], far: -(nx * x + ny * y - nz * EYE) / size };
  }

  /** All points of a list in the picture, or only those that are still there. */
  function seen(list: Float32Array, { cos, sin, up, aside, size, x: ox, y: oy }: Pose, stays?: Uint8Array): Float32Array {
    const out = new Float32Array((2 * list.length) / 3);
    let n = 0;
    for (let i = 0; i < list.length; i += 3) {
      if (stays && !stays[i / 3]) continue;
      const x = list[i]!, y = list[i + 1]!, z = list[i + 2]!, wide = x * cos + z * sin, deep = EYE / (EYE - size * (z * cos - x * sin));
      out[n++] = (ox + size * (wide * up - y * aside)) * deep;
      out[n++] = (oy + size * (wide * aside + y * up)) * deep;
    }
    return out.subarray(0, n);
  }
  const jellyOf = (one: Held, ahead = 0) => seen(one.solid.inside, pose(one, ahead), one.stays);

  function look(ahead = 0): View | null {
    return held && { honey: seen(held.solid.honey, pose(held, ahead)), jelly: jellyOf(held, ahead) };
  }

  function isOver(jelly: Float32Array, { x, y }: Spot, near: number): boolean {
    for (let i = 0; i < jelly.length; i += 2) if (Math.abs(jelly[i]! - x) < near && Math.abs(jelly[i + 1]! - y) < near) return true;
    return false;
  }

  const bareOf = ({ over, solid: { share } }: Held): number => share.reduce((sum, part, i) => sum + (MM * over[i]! < PEELED ? part : 0), 0);

  /** How much jelly there is straight out from a point of the honey, until the way leaves what is still there. */
  function roomOver({ solid: { honey, thick }, faces }: Held, point: number, [nx, ny, nz]: Vec): number {
    const [x, y, z] = [honey[3 * point]!, honey[3 * point + 1]!, honey[3 * point + 2]!];
    return faces.reduce((far, { normal: [fx, fy, fz], far: edge }) => {
      const out = fx * nx + fy * ny + fz * nz;
      return out > 1e-6 ? Math.min(far, (edge - fx * x - fy * y - fz * z) / out) : far;
    }, thick(point, [nx, ny, nz]));
  }

  /** As on the real bench it is cut as it was when the blade passed the honey, half way through. `took` is how long it was in the jelly. */
  function cut(one: Held, from: Spot, to: Spot, speed: number, took: number): void {
    const { order: { id, size, liquid, flavour }, solid: { honey, inside }, stays, over } = one, now = pose(one, -0.5 * took * pace), see = seer(now);
    let { normal, far } = faceOf(from, to, now);
    const along = (list: Float32Array, i: number) => normal[0] * list[i]! + normal[1] * list[i + 1]! + normal[2] * list[i + 2]!;
    let low = 0, high = 0;
    for (let i = 3; i < honey.length; i += 3) {
      const d = along(honey, i);
      if (d < along(honey, low)) low = i;
      if (d > along(honey, high)) high = i;
    }
    const below = far - along(honey, low), above = along(honey, high) - far, wobble = Math.exp(-one.shaken / CALMS);
    hits++;
    if (below > 0 && above > 0) {
      // From whichever side it went in less far.
      const point = below < above ? low : high, out = below < above ? -1 : 1, deep = MM * size * Math.min(below, above), spot = see(honey[point]!, honey[point + 1]!, honey[point + 2]!);
      one.burst = true;
      events.push({ kind: "burst", time, id, at: spot, from, to, speed, deep, before: MM * size * roomOver(one, point / 3, [out * normal[0], out * normal[1], out * normal[2]]), thinnest: one.thinnest, liquid, flavour });
      events.push({ kind: "gush", time, at: spot, liquid, strength: 1 });
      return;
    }
    // The face looks away from the honey.
    if (below <= 0) [normal, far] = [[-normal[0], -normal[1], -normal[2]], -far];
    const near = below <= 0 ? low : high, gap = Math.max(0, far - along(honey, near));
    let gone = 0;
    for (let i = 0; i < stays.length; i++) if (stays[i] && along(inside, 3 * i) > far) gone++;
    if (gone < LEAST * stays.length) return void events.push({ kind: "past", time, stroke, at: to });
    for (let i = 0; i < stays.length; i++) if (along(inside, 3 * i) > far) stays[i] = 0;
    const [x, y, z] = [honey[near]!, honey[near + 1]!, honey[near + 2]!], before = roomOver(one, near / 3, normal);
    one.faces = [...one.faces, { normal, far }];
    one.left -= gone / stays.length;
    for (let i = 0; i < over.length; i++) over[i] = Math.min(over[i]!, size * (far - along(honey, 3 * i)));
    const skin = MM * size * gap, bare = (one.bare = bareOf(one));
    one.thinnest = Math.min(one.thinnest, skin);
    const long = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    one.shaken = 0;
    one.shake = { x: (SHAKES * (to.x - from.x)) / long, y: (SHAKES * (to.y - from.y)) / long };
    events.push({
      kind: "shave", time, id, stroke, at: see(x, y, z), from, to, speed, slice: gone / stays.length, left: one.left,
      skin, before: MM * size * Math.max(before, gap), thinnest: one.thinnest, bare, liquid, flavour, wobble,
    });
  }

  /** Follows the blade from one place to the next, in steps so short that it cannot jump over anything. */
  function follow(from: Spot, to: Spot, dt: number): void {
    if (!held || held.burst || held.age < COMES) return;
    const long = Math.hypot(to.x - from.x, to.y - from.y), steps = Math.max(1, Math.ceil(long / STEP)), near = NEAR * held.order.size;
    let jelly = jellyOf(held);
    for (let i = 1; i <= steps; i++) {
      const at = { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }, over = isOver(jelly, at, near), when = clock + (dt * i) / steps;
      if (over && !since) since = { ...at, at: when };
      else if (!over && since) {
        const way = Math.hypot(at.x - since.x, at.y - since.y), begin = since;
        since = null;
        if (way < 2 * STEP) continue;
        cut(held, { x: begin.x, y: begin.y }, at, way / Math.max(1e-3, when - begin.at), when - begin.at);
        if (held.burst) return;
        jelly = jellyOf(held);
      }
    }
  }

  /** The blade is lifted inside: most of the way through is as good as through. */
  function lift(at: Spot): void {
    if (!held || held.burst || !since) return;
    const dx = at.x - since.x, dy = at.y - since.y, long = Math.hypot(dx, dy), near = NEAR * held.order.size;
    if (long < 2 * STEP) return;
    const jelly = jellyOf(held), begin = since;
    let end = 0;
    for (let i = 0; i < jelly.length; i += 2) {
      const x = jelly[i]! - begin.x, y = jelly[i + 1]! - begin.y;
      if (Math.abs(x * dy - y * dx) / long < near) end = Math.max(end, (x * dx + y * dy) / long);
    }
    if (long > ENOUGH * end) cut(held, { x: begin.x, y: begin.y }, at, long / Math.max(1e-3, clock - begin.at), clock - begin.at);
  }

  function strokes(dt: number): void {
    const many = moves.filter(({ phase }) => phase !== "start").length || 1;
    for (const { phase, at } of moves) {
      if (phase === "start") {
        [since, went, hits] = [null, 0, 0];
        stroke++;
        events.push({ kind: "stroke", time, stroke, phase, at });
      } else if (blade) {
        const way = Math.hypot(at.x - blade.x, at.y - blade.y);
        went += way;
        follow(blade, at, dt / many);
        clock += dt / many;
        events.push({ kind: "blade", time, at, speed: way / Math.max(1e-3, dt / many) });
      }
      blade = at;
      if (phase !== "end") continue;
      lift(at);
      if (!hits && went > 0.5 && held && !held.burst) events.push({ kind: "past", time, stroke, at });
      events.push({ kind: "stroke", time, stroke, phase, at });
      [blade, since] = [null, null];
    }
    moves = [];
  }

  function hang(order: Order): void {
    const solid = solidOf(order.mould), wall = Math.min(...solid.wall);
    held = {
      order, solid, faces: [], stays: new Uint8Array(solid.inside.length / 3).fill(1), thinnest: MM * order.size * wall, bare: 0, burst: false, age: 0, left: 1,
      over: solid.wall.map((thick) => thick * order.size), shaken: 0, shake: { x: 0, y: -SHAKES },
    };
    held.bare = bareOf(held);
    since = null;
  }

  return {
    half,
    get time() {
      return time;
    },
    get hanging() {
      return held;
    },
    look,
    see: (ahead = 0) => seer(pose(held!, ahead)),
    do(command) {
      if (command.kind === "hang") hang(command.order);
      else if (command.kind === "time") {
        goal = command.pace;
        change = Math.abs(goal - pace) / Math.max(command.over, 1e-6);
        if (command.over === 0) pace = goal;
      } else {
        if (command.kind === "take" && held) events.push({ kind: "gone", time, id: held.order.id });
        held = null;
      }
    },
    stroke(phase, at) {
      moves.push({ phase, at });
    },
    touches(at) {
      return held !== null && !held.burst && isOver(jellyOf(held), at, 1.5 * NEAR * held.order.size);
    },
    step(real) {
      const before = pace, came = held?.age ?? 0;
      pace = pace < goal ? Math.min(goal, pace + change * real) : Math.max(goal, pace - change * real);
      const dt = (real * (before + pace)) / 2;
      time += dt;
      if (held) {
        held.age += dt;
        held.shaken += dt;
        if (came < COMES && held.age >= COMES) events.push({ kind: "hung", time, id: held.order.id, at: { x: 0, y: 0 }, skin: held.thinnest, bare: held.bare });
      }
      strokes(real);
      const happened = events;
      events = [];
      return happened;
    },
  };
}
