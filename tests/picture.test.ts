import { describe, expect, it } from "vitest";
import * as THREE from "three";
import type { BodyState } from "../src/core/types";
import { CORES, coreField, createFilled, cutBody } from "../src/geometry";
import { poseOf } from "../src/liquid";
import { honeyOf, Lodging } from "../src/thin/bench/honey";
import { interiorOf } from "../src/thin/bench/interior";
import { seenThrough } from "../src/render/clear";
import { facesOf, isSame } from "../src/render/faces";
import { FLAVOURS } from "../src/render/flavours";
import { goalLine, honeyPoints, WAYS } from "../src/render/goal";
import { Light, type LightOptions } from "../src/render/overlay";
import type { Mood } from "../src/render/stage";
import { MM, type GameEvent, type Spot } from "../src/thin/contract";
import { createPicture } from "../src/thin/picture";
import { Trail } from "../src/thin/picture/trail";

const EYE = 18, SIZE = 2.5;
type Posed = "cube" | "dome" | "ring" | "heart" | "bear";

/** A jelly in some pose, which can be bent as when it wobbles. */
function posed(mould: Posed, turn = 0.7, bend = 0): BodyState {
  const shape = createFilled(mould, 0.17, 0.05), { nodeRest } = shape.lattice, position = new Float32Array(nodeRest.length), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < nodeRest.length; i += 3) {
    p.fromArray(nodeRest, i).sub(new THREE.Vector3(0, 0.6, 0)).multiplyScalar(SIZE);
    p.x += bend * p.y * p.y;
    p.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(up, turn)).applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.3).toArray(position, i);
  }
  return { id: 1, shape, size: SIZE, position, velocity: new Float32Array(position.length) };
}

/** Points of the honey where they really are, and as the eye has them. */
function honeyIn(state: BodyState, mould: Posed): { at: number[][]; seen: Spot[] } {
  const { points } = honeyOf(mould), lodging = new Lodging(state.shape), at: number[][] = [];
  for (let i = 0; i < points.length; i += 3) {
    const p = [0, 0, 0];
    if (lodging.place(state.position, points[i]!, points[i + 1]!, points[i + 2]!, p)) at.push(p);
  }
  return { at, seen: at.map(([x, y, z]) => ({ x: (x! * EYE) / (EYE - z!), y: (y! * EYE) / (EYE - z!) })) };
}

describe("the line of the goal", () => {
  it.each([["cube", 0], ["dome", 0], ["ring", 0], ["dome", 0.03]] as const)("is where a straight cut leaves just so much of a %s bent by %s", (mould, bend) => {
    const state = posed(mould, 0.7, bend), pose = poseOf(state), out = new Float32Array(2 * WAYS), skin = 2 / MM, { at } = honeyIn(state, mould);
    goalLine(honeyPoints(mould), pose, interiorOf(honeyOf(mould), new Lodging(state.shape), state, pose), EYE, skin, out);
    const eye = new THREE.Vector3(0, 0, EYE);
    for (let k = 0; k < WAYS; k += 7) {
      // The cut that touches the line there, through the eye.
      const angle = (2 * Math.PI * k) / WAYS, a = new THREE.Vector3(out[2 * k]!, out[2 * k + 1]!, 0), b = a.clone().add(new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0));
      const normal = a.clone().sub(eye).cross(b.clone().sub(eye)).normalize(), side = Math.sign(normal.x * Math.cos(angle) + normal.y * Math.sin(angle));
      const left = Math.min(...at.map(([x, y, z]) => side * normal.dot(a.clone().sub(new THREE.Vector3(x, y, z)))));
      expect(Math.abs(left - skin) * MM).toBeLessThan(0.12);
    }
  });

  it("has points that all lie on the honey", () => {
    for (const mould of ["cube", "dome", "ring", "bear", "duck"] as const) {
      const field = coreField(CORES[mould]), points = honeyPoints(mould);
      expect(points.length).toBeGreaterThan(600);
      for (let i = 0; i < points.length; i += 3) expect(Math.abs(field(points[i]!, points[i + 1]!, points[i + 2]!))).toBeLessThan(2e-3);
    }
  });
});

it("the line of the goal never folds over itself, however far out it is", () => {
  for (const mould of ["heart", "bear", "ring"] as const) for (const turn of [0, 0.4, 0.9, 1.7, 2.6]) for (const skin of [0.05, 0.4, 1.8]) {
    const state = posed(mould, turn), pose = poseOf(state), out = new Float32Array(2 * WAYS);
    goalLine(honeyPoints(mould), pose, null, EYE, skin, out);
    const at = (k: number) => [out[2 * (k % WAYS)]!, out[2 * (k % WAYS) + 1]!] as const;
    // It always bends to the same side, but for what a straight piece is off by.
    for (let k = 0; k < WAYS; k++) {
      const [a, b, c] = [at(k), at(k + 1), at(k + 2)];
      expect((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), `${mould}, ${turn}, ${skin}, ${k}`).toBeGreaterThan(-2e-3);
    }
  }
});

describe("the faces of cuts", () => {
  const field = coreField(CORES.cube), cut = (state: BodyState, x: number, side: 1 | -1, normal: [number, number, number] = [1, 0, 0]) => cutBody(state, { origin: [normal[0] * x, normal[1] * x, normal[2] * x], normal, roughness: 0, seed: 1 })!.pieces.find((piece) => piece.side === side)!;
  /** In its mould, so that the world and the places at rest are the same. */
  const whole = (): BodyState => {
    const shape = createFilled("cube", 0.17, 0.05);
    return { id: 1, shape, position: shape.lattice.nodeRest.slice(), velocity: new Float32Array(shape.lattice.nodeRest.length) };
  };
  const after = (piece: ReturnType<typeof cut>): BodyState => ({ id: 2, shape: piece.shape, position: piece.shape.lattice.nodeRest.slice(), velocity: new Float32Array(piece.shape.lattice.nodeRest.length) });

  it("are none on a whole jelly", () => expect(facesOf(whole().shape.surface, field)).toEqual([]));

  it("are found with the skin that is left, the thinnest first", () => {
    const one = cut(whole(), 0.63, -1), two = cut(after(one), 0.58, -1, [0, 0, 1]), faces = facesOf(two.shape.surface, field);
    expect(faces.length).toBe(2);
    expect(faces[0]!.skin).toBeCloseTo(0.03, 2);
    expect(faces[1]!.skin).toBeCloseTo(0.08, 2);
    expect(faces[0]!.normal[2]).toBeCloseTo(1, 2);
    expect(faces[0]!.reach).toBeCloseTo(0.58, 2);
    expect(faces[0]!.at[1]).toBeCloseTo(0.7, 1);
    expect(faces[0]!.wide).toBeGreaterThan(0.6);
  });

  it("are known again after another cut, so that the fresh one stands out", () => {
    const one = cut(whole(), 0.63, -1), before = facesOf(one.shape.surface, field), now = facesOf(cut(after(one), 0.58, -1, [0, 0, 1]).shape.surface, field);
    expect(now.filter((face) => !before.some((old) => isSame(old, face))).map(({ normal }) => Math.round(normal[2]))).toEqual([1]);
  });
});

describe("what one looks through", () => {
  it("lets one see the honey through any flavour", () => {
    for (const flavour of FLAVOURS) {
      const { absorb, scatter } = seenThrough(flavour);
      expect(Math.max(...absorb)).toBeLessThanOrEqual(0.6 + 1e-9);
      expect(Math.max(...scatter)).toBeLessThanOrEqual(0.06 + 1e-9);
      // Its colour stays the same.
      if (Math.max(...flavour.absorb) > 0.6) expect(absorb.map((a) => a / Math.max(...absorb)).map((a) => a.toFixed(3))).toEqual(flavour.absorb.map((a) => (a / Math.max(...flavour.absorb)).toFixed(3)));
    }
  });
});

describe("the trail of the finger", () => {
  it("is in the picture of the frame in which it moved", () => {
    const trail = new Trail();
    trail.start({ x: 0, y: 0 });
    trail.move({ x: 1, y: 0 });
    expect(trail.update(1 / 60)).toBeGreaterThan(1);
    expect(trail.points[0]).toBeCloseTo(1);
    expect(trail.tip).toEqual(expect.objectContaining({ x: 1, y: 0 }));
  });

  it("is soon gone when it is lifted", () => {
    const trail = new Trail();
    trail.start({ x: 0, y: 0 });
    trail.move({ x: 1, y: 0 });
    trail.end();
    trail.update(1 / 60);
    let frames = 0;
    while (trail.update(1 / 60) > 0) frames++;
    expect(frames).toBeLessThan(8);
  });
});

/** A stage that only notes what is asked of it. */
function setup() {
  const mood: Mood = {
    clock: 0, dust: 0, lamp: 1, shine: 1, grip: 1, dare: 0, beat: 0, eye: new THREE.Vector2(), spill: new THREE.Color(0), flood: { at: new THREE.Vector2(), color: new THREE.Color(0) }, molten: 0, need: 0,
    glows: [0, 1, 2].map(() => ({ at: new THREE.Vector3(), color: new THREE.Color(0) })), fresh: { way: new THREE.Vector2(1, 0), run: 0, running: 0, around: 0, glinting: 0 },
  };
  const lights: LightOptions[] = [], overlay = { time: 0, benchTime: 0, aim: new THREE.Vector4(), reached: 0, aimed: 0, goal: 0, met: 0, trail: 0, setTrail(_: Float32Array, count: number) { this.trail = count; }, add: (light: LightOptions) => void lights.push(light) };
  const bench: { time: number; aim: { from: Spot; to: Spot } | null } = { time: 0, aim: null };
  const picture = createPicture({ mood, overlay, half: new THREE.Vector2(7.2, 4.5) } as never, bench);
  const go = (seconds: number, ...events: GameEvent[]) => {
    picture.hear(events, 1 / 60);
    for (let i = 1; i < seconds * 60; i++) picture.hear([], 1 / 60);
  };
  return { mood, lights, overlay, bench, picture, go };
}
const at = { x: 1, y: 0 }, line = { from: { x: 1, y: 2 }, to: { x: 1, y: -2 } };
const shave = (skin: number): GameEvent => ({ kind: "shave", time: 1, id: 1, stroke: 1, at, ...line, speed: 30, slice: 0.1, left: 0.9, skin, before: 5, thinnest: skin, bare: 0.1, liquid: "honey", flavour: "glass", wobble: 0 });
const burst: GameEvent = { kind: "burst", time: 1, id: 1, at, ...line, speed: 30, deep: 0.4, thinnest: 0.3, liquid: "honey", flavour: "glass" };

describe("the picture", () => {
  it("shows the goal from when there is a jelly until it is gone, and moves it with every cut", () => {
    const { overlay, mood, go } = setup();
    go(0.5, { kind: "goal", id: 1, number: 1, need: 4 });
    expect(overlay.goal).toBeLessThan(0.01);
    go(1, { kind: "hung", time: 0.4, id: 1, at, skin: 4 });
    expect(overlay.goal).toBeGreaterThan(0.5);
    expect(mood.need).toBeCloseTo(4, 1);
    go(0.05, shave(1), { kind: "pot", pot: 50, gain: 50, times: 2, can: true, skin: 1, at, word: null, need: 3 });
    expect(overlay.met).toBeGreaterThan(0.8);
    go(1);
    expect(mood.need).toBeCloseTo(3, 1);
    go(0.5, burst);
    expect(overlay.goal).toBeLessThan(0.01);
  });

  it("draws the straight cut as the bench has it, and how far the finger is", () => {
    const { overlay, bench, picture, go } = setup();
    picture.stroke("start", { x: 1, y: 3 });
    picture.stroke("move", { x: 1.1, y: 1 });
    bench.aim = line;
    go(0.1);
    expect(overlay.aim.toArray()).toEqual([1, 2, 1, -2]);
    expect(overlay.reached).toBeCloseTo(0.25);
    expect(overlay.aimed).toBeGreaterThan(0.9);
    bench.aim = null;
    go(0.4);
    expect(overlay.aimed).toBeLessThan(0.01);
  });

  it("opens a star only at a very thin cut", () => {
    const stars = (skin: number, grip = 1) => {
      const { lights, picture, go } = setup();
      picture.grip = grip;
      go(0.1, shave(skin));
      return lights.filter(({ kind }) => kind === Light.Star).length;
    };
    expect(stars(2)).toBe(0);
    expect(stars(0.4)).toBe(1);
    // As thin as that is what a thumb can do on a small screen.
    expect(stars(2, 2.7)).toBe(1);
  });

  it("lets all light out in a burst, is dark then, and light again for the next one", () => {
    const { mood, go } = setup();
    go(1, { kind: "hung", time: 0.4, id: 1, at, skin: 4 });
    go(0.1, burst);
    expect(mood.flood.color.r).toBeGreaterThan(0.4);
    expect(mood.molten).toBeCloseTo(1, 1);
    go(3);
    expect(mood.lamp).toBeLessThan(0.25);
    expect(mood.flood.color.r).toBeLessThan(0.02);
    go(0.5, { kind: "goal", id: 2, number: 2, need: 4 });
    expect(mood.lamp).toBeGreaterThan(0.9);
  });

  it("beats with what is at stake, much less while a finger aims, and not at all for those whom that makes sick", () => {
    const swing = (prepare: (kit: ReturnType<typeof setup>) => void) => {
      const kit = setup();
      kit.go(3, { kind: "dare", level: 1 });
      prepare(kit);
      const seen = Array.from({ length: 90 }, () => (kit.go(1 / 60), kit.mood.beat));
      return Math.max(...seen) - Math.min(...seen);
    };
    const free = swing(() => {}), aiming = swing(({ picture }) => picture.stroke("start", at)), still = swing(({ picture }) => (picture.still = true));
    expect(free).toBeGreaterThan(0.5);
    expect(aiming).toBeLessThan(0.4 * free);
    expect(still).toBeLessThan(1e-6);
  });

  it("holds the room still for those whom motion makes sick, also in a burst", () => {
    const { mood, picture, go } = setup();
    picture.still = true;
    go(0.2, burst);
    expect(mood.eye.length()).toBe(0);
  });

  it("goes on by real time, but dust follows that of the bench", () => {
    const { mood, bench, go } = setup();
    bench.time = 5;
    go(1);
    expect(mood.dust).toBe(5);
    expect(mood.clock).toBeCloseTo(1, 1);
  });
});
