import { describe, expect, test } from "vitest";
import { SurfaceKind, type BodyState, type MouldId } from "../src/core/types";
import { CORES, coreField } from "../src/geometry/core";
import { polygonise } from "../src/geometry/polygonise";
import { JellyBench, type Scene } from "../src/thin/bench/bench";
import { EYE } from "../src/thin/bench/feel";
import { FILLED } from "../src/thin/bench/filled";
import { Keeper } from "../src/liquid/keeper";
import { HELLO, type Answer } from "../src/liquid/messages";
import { RemoteLiquids, type Line } from "../src/liquid/remote";
import { MM, PEELED, type GameEvent, type Order, type Spot } from "../src/thin/contract";

const FRAME = 1 / 60, SCREENS = { computer: { x: 7.2, y: 4.5 }, phone: { x: 4.05, y: 8.77 } } as const;
const nobody: Scene = { addBody() {}, updateBody() {}, removeBody() {}, setLiquids() {} };
type Shave = Extract<GameEvent, { kind: "shave" }>;
type Burst = Extract<GameEvent, { kind: "burst" }>;

const order = (more: Partial<Order> = {}): Order => ({ id: 1, mould: "dome", flavour: "lime", liquid: "honey", size: 2.5, turn: 0.1, lean: 0, swing: 0, beat: 0.3, ...more });

function randomOf(seed: number): () => number {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

/** A bench with a jelly that can be cut. */
function hanging(more: Partial<Order> = {}, half: Spot = SCREENS.computer): JellyBench {
  const bench = new JellyBench(nobody);
  bench.resize(half);
  bench.do({ kind: "hang", order: order(more) });
  for (let i = 0; i < 24; i++) bench.step(FRAME);
  return bench;
}

function play(bench: JellyBench, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds - 1e-9; t += FRAME) events.push(...bench.step(FRAME));
  return events;
}

/** A straight swipe in so many frames of `dt` seconds. */
function swipe(bench: JellyBench, from: Spot, to: Spot, frames = 5, dt = FRAME): GameEvent[] {
  const events: GameEvent[] = [], at = (t: number): Spot => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  bench.stroke("start", at(0));
  for (let k = 1; k <= frames; k++) {
    bench.stroke("move", at((k - 0.5) / frames));
    bench.stroke(k === frames ? "end" : "move", at(k / frames));
    events.push(...bench.step(dt));
  }
  return events;
}

/** Across the picture, so far from the middle in this direction. */
const across = (bench: JellyBench, angle: number, off: number): readonly [Spot, Spot] => {
  const x = Math.cos(angle), y = Math.sin(angle), long = Math.min(bench.half.x, bench.half.y) - 0.1;
  return [{ x: off * x - long * y, y: off * y + long * x }, { x: off * x + long * y, y: off * y - long * x }];
};

const pointsOf = new Map<MouldId, Float64Array>();
/** The honey of a mould as very many points. */
function finely(mould: MouldId): Float64Array {
  let points = pointsOf.get(mould);
  if (!points) pointsOf.set(mould, (points = polygonise(coreField(CORES[mould]), [-1.2, -0.1, -1.2], [1.2, 1.7, 1.2], 0.02).points));
  return points;
}

/** Takes places at rest to where they are now, by looking for the cell that each is in. Slow, and by other means than the bench. */
function carried({ shape: { lattice: { cells, nodeRest, cellSize } }, position }: Pick<BodyState, "shape" | "position">, points: Float64Array): Float64Array {
  const cube = new Map<string, number>(), out = new Float64Array(points.length);
  for (let c = 0; c < cells.length; c += 8) cube.set([0, 1, 2].map((k) => Math.round(nodeRest[3 * cells[c]! + k]! / cellSize)).join(), c);
  for (let i = 0; i < points.length; i += 3) {
    const first = [0, 1, 2].map((k) => Math.floor(points[i + k]! / cellSize)), c = cube.get(first.join());
    if (c === undefined) throw new Error("honey outside of the jelly");
    const [u, v, w] = first.map((a, k) => points[i + k]! / cellSize - a) as [number, number, number];
    for (let k = 0; k < 8; k++) for (let a = 0; a < 3; a++) out[i + a]! += (k & 1 ? u : 1 - u) * (k & 2 ? v : 1 - v) * (k & 4 ? w : 1 - w) * position[3 * cells[c + k]! + a]!;
  }
  return out;
}

/** The distance of all these places from the plane through the eye and a line of the picture. */
function fromPlane(places: Float64Array, a: Spot, b: Spot): Float64Array {
  const u = [a.x, a.y, -EYE], v = [b.x, b.y, -EYE], n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], long = Math.hypot(...n);
  return Float64Array.from({ length: places.length / 3 }, (_, i) => (n[0]! * places[3 * i]! + n[1]! * places[3 * i + 1]! + n[2]! * (places[3 * i + 2]! - EYE)) / long);
}

/**
 * How far these places are at the least from the face of the last cut, as the mesh has it, given how far each is from its
 * plane. In Infinity where there is no such face.
 */
function fromFace(bench: JellyBench, places: Float64Array, distances: Float64Array, a: Spot, b: Spot): number {
  const { state: { shape: { surface: { indices, kind } } }, surface: { position } } = [...bench.pieces.values()].find(({ state }) => state.fall === 0)!;
  // The cutter may have moved the plane by hundredths of a millimetre, and an older face can lie as near to it.
  const off = fromPlane(Float64Array.from(position), a, b), lying = (at: number) => {
    const corners: number[][] = [];
    for (let i = 0; i < indices.length; i += 3) if ([0, 1, 2].every((k) => kind[indices[i + k]!] === SurfaceKind.Cut && Math.abs(off[indices[i + k]!]! - at) < 2e-4)) corners.push([0, 1, 2].flatMap((k) => [...position.subarray(3 * indices[i + k]!, 3 * indices[i + k]! + 3)]));
    return corners;
  };
  const corners = [0, 0.002, -0.002, 0.005, -0.005, 0.01, -0.01, 0.02, -0.02].map(lying).sort((one, other) => other.length - one.length)[0]!;
  let least = Infinity;
  for (const v of Array.from(distances.keys()).sort((v, w) => Math.abs(distances[v]!) - Math.abs(distances[w]!)))  {
    if (Math.abs(distances[v]!) >= least) break;
    for (const triangle of corners) least = Math.min(least, fromTriangle([...places.subarray(3 * v, 3 * v + 3)], triangle));
  }
  return least;
}

/** The nearest place of a triangle is above it, on an edge or at a corner. */
function fromTriangle(p: number[], t: number[]): number {
  const sub = (i: number, q: number[]) => [t[i]! - q[0]!, t[i + 1]! - q[1]!, t[i + 2]! - q[2]!], dot = (u: number[], v: number[]) => u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!;
  const cross = (u: number[], v: number[]) => [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
  const a = sub(0, p), b = sub(3, p), c = sub(6, p), ab = b.map((x, k) => x - a[k]!), bc = c.map((x, k) => x - b[k]!), ca = a.map((x, k) => x - c[k]!), n = cross(ab, ca.map((x) => -x)), long = Math.hypot(...n);
  if (long < 1e-12) return Math.hypot(...a);
  if ([[a, ab], [b, bc], [c, ca]].every(([q, e]) => dot(cross(e!, q!.map((x) => -x)), n) >= 0)) return Math.abs(dot(a, n)) / long;
  return Math.min(...[[a, ab], [b, bc], [c, ca]].map(([q, e]) => {
    const s = Math.max(0, Math.min(1, -dot(q!, e!) / dot(e!, e!)));
    return Math.hypot(...q!.map((x, k) => x + s * e![k]!));
  }));
}

/** The body that hangs there. */
const bodyOf = (bench: JellyBench): Pick<BodyState, "shape" | "position"> => {
  const { shape, position } = [...bench.pieces.values()].find(({ state }) => state.fall === 0)!.state;
  return { shape, position: position.slice() };
};
const kinds = (events: readonly GameEvent[]) => events.filter(({ kind }) => kind !== "blade" && kind !== "stroke").map(({ kind }) => kind);

describe("a jelly", () => {
  test.each(Object.entries(SCREENS))("comes in on a %s, and can be cut within 0.4 seconds", (_, half) => {
    const bench = new JellyBench(nobody);
    bench.resize(half);
    bench.do({ kind: "hang", order: order() });
    const events = play(bench, 0.4);
    expect(kinds(events)).toEqual(["hung"]);
    const [hung] = events;
    if (hung?.kind !== "hung") throw new Error();
    expect(Math.hypot(hung.at.x, hung.at.y)).toBeLessThan(0.1);
    expect(hung.skin).toBeCloseTo(0.165 * 2.5 * MM, 1);
    expect(kinds(swipe(bench, ...across(bench, 0, 2.1)))).toEqual(["shave"]);
  });

  test("turns as fast as it was ordered, and swings to both sides", () => {
    const bench = hanging({ turn: 0.25, swing: 0.8, beat: 0.5 });
    play(bench, 2);
    const angle = () => {
      const { shape: { lattice: { nodeRest } }, position } = bodyOf(bench);
      let x = 0, z = 0;
      for (let i = 0; i < position.length; i += 3) (x += nodeRest[i]! * position[i]!), (z -= nodeRest[i]! * position[i + 2]!);
      return Math.atan2(z, x);
    };
    const xs: number[] = [], before = angle();
    for (let i = 0; i < 60; i++) {
      bench.step(FRAME);
      xs.push([...bench.pieces.values()][0]!.state.middle[0]);
    }
    expect((((angle() - before) / (2 * Math.PI) + 1.5) % 1) - 0.5).toBeCloseTo(0.25, 1);
    play(bench, 1);
    for (let i = 0; i < 60; i++) xs.push((bench.step(FRAME), [...bench.pieces.values()][0]!.state.middle[0]));
    expect(Math.max(...xs)).toBeGreaterThan(0.7);
    expect(Math.min(...xs)).toBeLessThan(-0.7);
  });

  test("says how far it and its honey reach, so that one can be shown where to cut", () => {
    const empty = new JellyBench(nobody);
    expect(empty.reach({ x: 1, y: 0 })).toBeNull();
    for (const mould of FILLED) {
      const bench = hanging({ mould, turn: 0.2, lean: 0.2 });
      play(bench, 0.7);
      for (const angle of [0.2, 3]) {
        const { honey, jelly } = bench.reach({ x: Math.cos(angle), y: Math.sin(angle) })!;
        // There is nothing beyond it, and half way between the two a slice comes off and the honey stays in.
        expect(kinds(swipe(bench, ...across(bench, angle, jelly + 0.1))), `${mould} ${angle}`).not.toContain("shave");
        expect(kinds(swipe(bench, ...across(bench, angle, (honey + jelly) / 2))), `${mould} ${angle}`).toContain("shave");
        play(bench, 0.5);
      }
    }
  });

  test("goes up and away when it is taken, and the next can come at once", () => {
    const bench = hanging();
    bench.do({ kind: "take" });
    bench.do({ kind: "hang", order: order({ id: 2, mould: "cube" }) });
    const events = play(bench, 0.6);
    expect(kinds(events).sort()).toEqual(["gone", "hung"]);
    expect(events.find(({ kind }) => kind === "gone")).toMatchObject({ id: 1 });
    expect(events.find(({ kind }) => kind === "hung")).toMatchObject({ id: 2 });
    expect(bench.pieces.size).toBe(1);
  });
});

describe("the skin", () => {
  test("is told as it is, to a hundredth of a millimetre, also while the jelly wobbles", () => {
    const random = randomOf(5), off: number[] = [];
    let shaves = 0, bursts = 0;
    for (let round = 0; round < 65; round++) {
      const mould = FILLED[round % FILLED.length]!, bench = hanging({ mould, size: 2 + random(), turn: 0.4 * random() - 0.2, lean: random() - 0.5, swing: 0.6 * random() });
      for (let cut = 0; cut < 3; cut++) {
        // Often at once after the last one, when it still moves.
        play(bench, 0.4 * random() * random());
        const angle = 6.3 * random(), places = carried(bodyOf(bench), finely(mould)), x = Math.cos(angle), y = Math.sin(angle);
        let far = -Infinity;
        for (let i = 0; i < places.length; i += 3) far = Math.max(far, ((x * places[i]! + y * places[i + 1]!) * EYE) / (EYE - places[i + 2]!));
        // In no time, so that the jelly is where it was looked at, before and after.
        const events = swipe(bench, ...across(bench, angle, far + 0.25 * random() - 0.05), 1, 1e-6);
        const told = events.find((event): event is Shave | Burst => event.kind === "shave" || event.kind === "burst");
        if (!told) continue;
        const distances = fromPlane(places, told.from, told.to), low = Math.min(...distances), high = Math.max(...distances);
        if (told.kind === "burst") {
          bursts++;
          expect(low < 0 && high > 0).toBe(true);
          off.push(told.deep - Math.min(high, -low) * MM);
          break;
        }
        shaves++;
        // A few points can lie a little in front of others that are farther out.
        expect(low > -2e-4 || high < 2e-4).toBe(true);
        const face = fromFace(bench, places, distances, told.from, told.to) * MM;
        off.push(told.skin - face);
        // Where an earlier cut has taken the jelly away, the plane goes by nearer than its face.
        expect(told.skin).toBeGreaterThan((low > -high ? low : -high) * MM - 0.04);
        expect(told.before).toBeGreaterThanOrEqual(told.skin);
      }
    }
    expect(shaves).toBeGreaterThan(60);
    expect(bursts).toBeGreaterThan(10);
    // The nearest place mostly lies between the points here, which then find a little more skin than there is.
    expect(Math.min(...off)).toBeGreaterThan(-0.06);
    expect(Math.max(...off)).toBeLessThan(0.02);
  }, 30_000);

  test("is told for all sides, with what was there before and how much of the honey is bare", () => {
    // The walls of these are thicker than what counts as peeled.
    for (const mould of ["dome", "egg", "cube"] as const) {
      const bench = hanging({ mould, turn: 0 }), thin = finely(mould), least = new Float64Array(thin.length / 3).fill(Infinity), skins: number[] = [];
      let left = 1;
      for (const [angle, skin] of [[0, 0.8], [2, 1.5], [4, 0.3], [0.1, 0.5]] as const) {
        play(bench, 1.5);
        const places = carried(bodyOf(bench), thin), x = Math.cos(angle), y = Math.sin(angle);
        let far = -Infinity;
        for (let i = 0; i < places.length; i += 3) far = Math.max(far, ((x * places[i]! + y * places[i + 1]!) * EYE) / (EYE - places[i + 2]!));
        const shave = swipe(bench, ...across(bench, angle, far + skin / MM), 1).find((event): event is Shave => event.kind === "shave")!;
        expect(shave.skin).toBeCloseTo(skin, 0);
        const distances = fromPlane(places, shave.from, shave.to);
        distances.forEach((d, v) => (least[v] = Math.min(least[v]!, Math.abs(d) * MM)));
        skins.push(shave.skin);
        expect(shave.thinnest).toBe(Math.min(...skins));
        // The points here do not lie quite evenly.
        expect(shave.bare).toBeCloseTo(least.filter((d) => d < PEELED).length / least.length, 1);
        expect(shave.before).toBeGreaterThan(shave.skin);
        // Where a first cut was, no more is left than that.
        if (angle === 0.1) expect(shave.before).toBeLessThan(1);
        else expect(shave.before).toBeGreaterThan(0.14 * 2.5 * MM);
        expect(shave.left + shave.slice).toBeCloseTo(left, 5);
        left = shave.left;
      }
      expect(left).toBeLessThan(0.95);
    }
  });
});

describe("a stroke", () => {
  /** How near a way of the blade comes to the honey as it is drawn now, in millimetres where the honey is and not in the plane of the blade. */
  const passes = (bench: JellyBench, way: readonly Spot[]): number => {
    const places = carried(bodyOf(bench), finely("dome"));
    let least = Infinity;
    for (let i = 0; i < places.length; i += 3) {
      const near = EYE / (EYE - places[i + 2]!), x = places[i]! * near, y = places[i + 1]! * near;
      for (const spot of way) least = Math.min(least, Math.hypot(spot.x - x, spot.y - y) / near);
    }
    return least * MM;
  };

  test.each([["straight", 0], ["in a bow around the honey", 0.3], ["in a bow away from it", -0.3]])("cuts where the blade passes the honey, when it goes %s", (_, bow) => {
    const bench = hanging({ turn: 0 }), when: string[][] = [];
    play(bench, 3);
    const at = (t: number): Spot => ({ x: 1.95 + bow * (4 * t * (1 - t) - 1), y: 4 - 8 * t }), seen = passes(bench, Array.from({ length: 600 }, (_, i) => at(i / 600)));
    let shave: Shave | undefined;
    bench.stroke("start", at(0));
    for (let k = 1; k <= 24; k++) {
      bench.stroke(k === 24 ? "end" : "move", at(k / 24));
      const events = bench.step(FRAME);
      when.push(kinds(events));
      shave ??= events.find((event): event is Shave => event.kind === "shave");
    }
    expect(seen).toBeGreaterThan(1);
    expect(Math.abs(shave!.skin - seen)).toBeLessThan(0.05);
    expect(when.flat()).toEqual(["shave"]);
    // The blade goes out of the jelly in frame 15 or 16, and the gap is there in the picture of that.
    const cut = when.findIndex((list) => list.length > 0);
    expect(cut).toBeGreaterThan(11);
    expect(cut).toBeLessThan(16);
  });

  test.each([["towards the blade", 1, 2.55], ["away from it", -1, 1.5]])("cuts a jelly that swings %s where the blade has met it", (_, way, x) => {
    const bench = hanging({ turn: 0, swing: 1.2, beat: 0.5 }), state = () => [...bench.pieces.values()][0]!.state;
    // It is fastest in the middle.
    while (Math.abs(state().middle[0]) > 0.05 || state().drift[0] * way < 0) bench.step(FRAME);
    let least = Infinity, shave: Shave | undefined;
    bench.stroke("start", { x, y: 4 });
    for (let k = 1; k <= 16; k++) {
      const from = { x, y: 4 - 0.5 * (k - 1) }, to = { x, y: 4 - 0.5 * k };
      if (!shave) least = Math.min(least, passes(bench, Array.from({ length: 40 }, (_, i) => ({ x: from.x, y: from.y + ((to.y - from.y) * i) / 40 }))));
      bench.stroke("move", to);
      shave ??= bench.step(FRAME).find((event): event is Shave => event.kind === "shave");
    }
    // It goes four millimetres in the time of the stroke, and half of one in a frame.
    expect(least).toBeGreaterThan(0.3);
    expect(Math.abs(shave!.skin - least)).toBeLessThan(0.35);
  });

  test("bursts the honey while the blade is in it, and does not wait for the end", () => {
    const bench = hanging({ turn: 0 }), events: GameEvent[] = [];
    bench.stroke("start", { x: -4, y: 0.2 });
    for (let k = 1; k <= 20 && !events.some(({ kind }) => kind === "burst"); k++) {
      bench.stroke("move", { x: -4 + 0.2 * k, y: 0.2 });
      events.push(...bench.step(FRAME));
    }
    expect(kinds(events)).toContain("burst");
    expect(bench.blade.at.x).toBeLessThan(0);
  });

  test("that ends inside counts when it was fast and nearly through, and else can be taken back", () => {
    const lift = (y: number, frames: number) => kinds(swipe(hanging({ turn: 0 }), { x: 2.1, y: 4 }, { x: 2.1, y }, frames));
    expect(lift(-0.9, 6)).toEqual(["shave"]);
    expect(lift(0, 6)).toEqual(["past"]);
    const bench = hanging({ turn: 0 }), events = swipe(bench, { x: 2.1, y: 4 }, { x: 2.1, y: -0.9 }, 6);
    expect(kinds(events)).toEqual(["shave"]);
    // It stops, as a hand does, before it is lifted.
    const slow = hanging({ turn: 0 }), told: GameEvent[] = [];
    slow.stroke("start", { x: 2.1, y: 4 });
    for (let k = 1; k <= 30; k++) {
      const t = Math.min(1, k / 20);
      slow.stroke(k === 30 ? "end" : "move", { x: 2.1, y: 4 - 4.9 * t * t * (3 - 2 * t) });
      told.push(...slow.step(FRAME));
    }
    expect(kinds(told)).toEqual(["past"]);
  });

  test("that begins inside counts when it goes through most of the jelly", () => {
    expect(kinds(swipe(hanging({ turn: 0 }), { x: 2.1, y: 0.1 }, { x: 2.1, y: -4 }))).toEqual(["shave"]);
    expect(kinds(swipe(hanging({ turn: 0 }), { x: 2.1, y: -1 }, { x: 2.1, y: -4 }))).toEqual(["past"]);
  });

  test.each([0.5, 2, 5])("that stops in the jelly for %f seconds and then goes through cuts all the same", (pause) => {
    for (const half of [SCREENS.computer, SCREENS.phone]) {
      const bench = hanging({ turn: 0 }, half), told: GameEvent[] = [];
      bench.stroke("start", { x: 2.1, y: 4 });
      for (const [from, to, seconds] of [[4, 0.4, 0.25], [0.4, 0.4, pause], [0.4, -4, 0.35]] as const) {
        const frames = Math.round(seconds / FRAME);
        for (let k = 1; k <= frames; k++) bench.stroke("move", { x: 2.1, y: from + ((to - from) * k) / frames }), told.push(...bench.step(FRAME));
      }
      bench.stroke("end", { x: 2.1, y: -4 });
      told.push(...bench.step(FRAME));
      expect(kinds(told)).toEqual(["shave"]);
    }
  });

  test("that has cut nothing says why, so that one can be told what to do", () => {
    const why = (events: readonly GameEvent[]) => events.flatMap((event) => (event.kind === "past" ? [event.why ?? "beside"] : []));
    // Through all of it, but slower than anybody who means it.
    expect(why(swipe(hanging({ turn: 0 }), { x: 2.1, y: 2 }, { x: 2.1, y: -2 }, 260))).toEqual(["slow"]);
    expect(why(swipe(hanging({ turn: 0 }), { x: 2.1, y: 4 }, { x: 2.1, y: 0 }, 6))).toEqual(["short"]);
    expect(why(swipe(hanging({ turn: 0 }), { x: 5, y: 3 }, { x: 5, y: -3 }))).toEqual(["beside"]);
  });

  test("beside the jelly is told once, and a tap is nothing", () => {
    const bench = hanging();
    expect(kinds(swipe(bench, { x: 5, y: 3 }, { x: 5, y: -3 }))).toEqual(["past"]);
    expect(kinds(swipe(bench, { x: 0, y: 0 }, { x: 0.05, y: 0 }, 1))).toEqual([]);
    expect(bench.touches({ x: 0, y: 0 })).toBe(true);
    expect(bench.touches({ x: 4, y: 3 })).toBe(false);
  });
});

describe("what a blade has not touched", () => {
  test("does not burst when it cuts off an ear, although the line would go on into the honey", () => {
    const bench = hanging({ mould: "bunny", turn: 0, id: 0 });
    play(bench, 1.5);
    const jelly = bodyOf(bench), { shape: { surface: { rest } } } = jelly, honey = carried(jelly, finely("bunny")), { position } = [...bench.pieces.values()][0]!.surface;
    // The tip of the ear on the left, as one sees it, and the top of the honey.
    let ear = 0, top = 0;
    for (let i = 0; i < rest.length; i += 3) if (position[i]! < -0.3 && position[i + 1]! > position[ear + 1]!) ear = i;
    for (let i = 0; i < honey.length; i += 3) if (honey[i + 1]! > honey[top + 1]!) top = i;
    // From there straight at the middle of the honey, but the blade stops where the ear does.
    const tip = { x: position[ear]!, y: position[ear + 1]! - 0.35 }, way = { x: honey[top]! + 0.2 - tip.x, y: honey[top + 1]! - 0.8 - tip.y }, long = Math.hypot(way.x, way.y), u = { x: way.x / long, y: way.y / long };
    const events = swipe(bench, { x: tip.x - 1.2 * u.x, y: tip.y - 1.2 * u.y }, { x: tip.x + 0.55 * u.x, y: tip.y + 0.55 * u.y }, 6);
    expect(kinds(events)).not.toContain("burst");
    // The same line all the way does.
    expect(kinds(swipe(bench, { x: tip.x - 1.2 * u.x, y: tip.y - 1.2 * u.y }, { x: tip.x + 5 * u.x, y: tip.y + 5 * u.y }, 8))).toContain("burst");
  });
});

describe("whatever comes", () => {
  /** One whose liquid has a worker, whose answers come in the next frame, or a few later. */
  function withWorker(late: () => boolean) {
    const answers: Answer[] = [];
    let line: Line | null = null, isReady = false;
    const liquids = new RemoteLiquids(["honey", "cherry", "raspberry"], (names) => {
      const keeper = new Keeper(names, false, (answer, transfer) => void answers.push(structuredClone(answer, { transfer })));
      return (line = { send: (mail, transfer) => keeper.take(structuredClone(mail, { transfer })), onAnswer: null, onEnd: null, close() {} });
    });
    const bench = new JellyBench(nobody, liquids);
    return { bench, hear() {
      if (line && !isReady) (isReady = true), line.onAnswer?.(HELLO);
      if (!late()) for (const answer of answers.splice(0)) line!.onAnswer?.(answer);
    } };
  }

  test.each([1, 2, 3])("it goes on: orders, swipes and slow motion at any moment (%i)", (seed) => {
    const random = randomOf(17 * seed), { bench, hear } = withWorker(() => random() < 0.2), told = new Map<string, number>();
    let id = 0, down = false, at: Spot = { x: 0, y: 0 }, way: Spot = { x: 0, y: 0 }, last = Infinity;
    for (let frame = 0; frame < 1500; frame++) {
      const what = random();
      if (what < 0.012) bench.do({ kind: "hang", order: order({ id: ++id, mould: FILLED[Math.floor(random() * FILLED.length)]!, liquid: (["honey", "cherry", "raspberry"] as const)[id % 3]!, size: 1.5 + 1.5 * random(), turn: random() - 0.5, lean: random() - 0.5, swing: random(), beat: random() }) });
      else if (what < 0.016) bench.do({ kind: "take" });
      else if (what < 0.03) bench.do({ kind: "time", pace: random() < 0.5 ? 1 : 0.1 + 0.5 * random(), over: 0.2 * random() });
      else if (what < 0.031) bench.do({ kind: "clear" });
      else if (what < 0.033) bench.resize(random() < 0.5 ? SCREENS.phone : SCREENS.computer);
      if (!down && random() < 0.08) {
        // Most of them near the rim of the honey.
        const angle = 6.3 * random(), aside = (random() < 0.5 ? 1 : -1) * (0.25 + 0.3 * random());
        [down, at, way] = [true, { x: 4 * Math.cos(angle), y: 4 * Math.sin(angle) }, { x: -0.7 * Math.cos(angle + aside), y: -0.7 * Math.sin(angle + aside) }];
        bench.stroke("start", at);
      } else if (down) {
        at = { x: at.x + way.x + 0.1 * random(), y: at.y + way.y + 0.1 * random() };
        const ends = random() < 0.07;
        bench.stroke(ends ? "end" : "move", at);
        down = !ends;
      }
      const events = bench.step(random() < 0.05 ? 0.2 * random() : FRAME);
      hear();
      void bench.aim;
      for (const event of events) {
        told.set(event.kind, (told.get(event.kind) ?? 0) + 1);
        for (const [name, value] of Object.entries(event)) if (typeof value === "number") expect(Number.isFinite(value), `${event.kind}.${name}`).toBe(true);
        if (event.kind === "hung") last = event.skin;
        if (event.kind !== "shave") continue;
        expect(event.skin).toBeGreaterThanOrEqual(0);
        expect(event.before).toBeGreaterThanOrEqual(event.skin);
        expect(event.thinnest).toBeLessThanOrEqual(Math.min(last, event.skin) + 1e-9);
        expect(event.slice).toBeGreaterThan(0);
        last = event.thinnest;
      }
      for (const { state: { position }, surface } of bench.pieces.values()) {
        expect(position.every(Number.isFinite)).toBe(true);
        expect(surface.position.every(Number.isFinite)).toBe(true);
      }
      expect(bench.pieces.size).toBeLessThan(24);
    }
    for (const kind of ["hung", "shave", "burst", "past", "gone", "gush", "splash", "blade", "stroke"]) expect(told.get(kind) ?? 0, kind).toBeGreaterThan(0);
  }, 60_000);
});

describe("the honey", () => {
  test.each(FILLED)("in a %s hangs together, so that no cut goes between two parts of it", (mould) => {
    const { indices, points } = polygonise(coreField(CORES[mould]), [-1.2, -0.1, -1.2], [1.2, 1.7, 1.2], 0.04), next = Array.from({ length: points.length / 3 }, (_, i) => i);
    const root = (i: number): number => (next[i] === i ? i : (next[i] = root(next[i]!)));
    for (let i = 0; i < indices.length; i += 3) (next[root(indices[i]!)] = root(indices[i + 1]!)), (next[root(indices[i + 1]!)] = root(indices[i + 2]!));
    expect(new Set(next.map((_, i) => root(i))).size).toBe(1);
  });
});

describe("a burst", () => {
  test("comes from the slightest touch, and never without one", () => {
    const random = randomOf(11);
    let bursts = 0, shaves = 0;
    for (let round = 0; round < 60; round++) {
      const mould = FILLED[round % FILLED.length]!, bench = hanging({ mould, turn: 0.3 * random() }), angle = 6.3 * random(), x = Math.cos(angle), y = Math.sin(angle);
      const places = carried(bodyOf(bench), finely(mould));
      let far = -Infinity;
      for (let i = 0; i < places.length; i += 3) far = Math.max(far, ((x * places[i]! + y * places[i + 1]!) * EYE) / (EYE - places[i + 2]!));
      // Within six hundredths of a millimetre.
      const off = 0.012 * (random() - 0.5), [event] = swipe(bench, ...across(bench, angle, far + off), 1, 1e-6).filter(({ kind }) => kind !== "stroke" && kind !== "blade");
      expect(event!.kind, `${mould} ${off}`).toMatch(/shave|burst/);
      if (off < -0.0005) expect(event!.kind, `${mould} ${off}`).toBe("burst");
      // The points lie a little inside, at a sharp rim by up to two hundredths of a millimetre.
      if (off > 0.003) expect(event!.kind, `${mould} ${off}`).toBe("shave");
      if (event!.kind === "burst") bursts++;
      else shaves++;
    }
    expect(bursts).toBeGreaterThan(15);
    expect(shaves).toBeGreaterThan(15);
  });

  test("tells how much jelly there was on that side, which is the wall or what a cut has left of it", () => {
    const edge = (bench: JellyBench) => carried(bodyOf(bench), finely("cube")).reduce((far, x, i, all) => (i % 3 ? far : Math.max(far, (x * EYE) / (EYE - all[i + 2]!))), -Infinity);
    const into = (bench: JellyBench) => swipe(bench, ...across(bench, 0, edge(bench) - 0.03)).find((event): event is Burst => event.kind === "burst")!;
    const whole = hanging({ mould: "cube", turn: 0 }), thin = hanging({ mould: "cube", turn: 0 });
    // Its half is 0.7 wide and the honey 0.55, at a size of 2.5.
    expect(into(whole).before).toBeCloseTo(0.15 * 2.5 * MM, -0.5);
    const { skin } = swipe(thin, ...across(thin, 0, edge(thin) + 0.12)).find((event): event is Shave => event.kind === "shave")!;
    play(thin, 1.5);
    const { before, deep } = into(thin);
    expect(before).toBeCloseTo(skin, 0);
    expect(deep).toBeCloseTo(0.03 * MM, 1);
  });

  test("lets the honey run out, and nothing hangs there any more", () => {
    const bench = hanging(), before = bench.liquids.volume, events = swipe(bench, ...across(bench, 1.2, 0.5));
    expect(kinds(events).filter((kind) => kind !== "gush")).toEqual(["burst"]);
    const burst = events.find((event): event is Burst => event.kind === "burst")!;
    expect(burst).toMatchObject({ id: 1, liquid: "honey" });
    expect(burst.thinnest).toBeCloseTo(0.165 * 2.5 * MM, 1);
    expect(burst.deep).toBeGreaterThan(1);
    const after = [...events, ...play(bench, 1.2)];
    expect(kinds(after)).toContain("gush");
    // It falls out of the picture.
    expect(after.some((event) => event.kind === "splash" && event.liquid === "honey" && event.at.y === -bench.half.y)).toBe(true);
    expect(bench.liquids.volume).toBeLessThan(0.5 * before);
    expect(bench.touches({ x: 0, y: 0 })).toBe(false);
    const missed = kinds(swipe(bench, ...across(bench, 0, 1.9)));
    expect(missed).toContain("past");
    expect(missed).not.toContain("shave");
    // What is left falls as well.
    play(bench, 2);
    expect(bench.pieces.size).toBe(0);
  });

  test.each([0.3, 1.9, 3.4, 5])("turns its wound to the eye, from %f around", (angle) => {
    const bench = hanging({ mould: "cube" });
    swipe(bench, ...across(bench, angle, 1.2));
    const body = () => [...bench.pieces.values()].reduce((a, b) => (a.share > b.share ? a : b));
    play(bench, 0.35);
    const { state: { shape: { surface: { kind } } }, surface: { normal } } = body();
    let z = 0, count = 0;
    kind.forEach((one, v) => one !== SurfaceKind.Skin && ((z += normal[3 * v + 2]!), count++));
    expect(z / count).toBeGreaterThan(0.45);
  });
});
