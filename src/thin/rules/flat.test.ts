import { expect, test } from "vitest";
import { EYE } from "../../arena/feel.ts";
import { MM, type GameEvent, type Order, type Spot } from "../contract.ts";
import { createFlatBench } from "./flat.ts";
import { random } from "./random.ts";

const HALF: Spot = { x: 7.2, y: 4.5 }, FRAME = 1 / 60;
type Of<K extends GameEvent["kind"]> = Extract<GameEvent, { kind: K }>;
const order = (more: Partial<Order> = {}): Order => ({ id: 1, mould: "cube", flavour: "lime", liquid: "honey", size: 2.8, turn: 0, lean: 0, swing: 0, beat: 0, ...more });

function hang(more: Partial<Order> = {}) {
  const bench = createFlatBench(HALF), events: GameEvent[] = [];
  bench.do({ kind: "hang", order: order(more) });
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += FRAME) events.push(...bench.step(FRAME));
  };
  run(2);
  /** A stroke along the line that lies `off` from the middle, looked at in the direction `angle`. */
  const swipe = (angle: number, off: number, frames = 8) => {
    const [x, y] = [Math.cos(angle), Math.sin(angle)], spot = (t: number): Spot => ({ x: off * x - t * y, y: off * y + t * x });
    bench.stroke("start", spot(-4));
    for (let i = 1; i <= frames; i++) {
      bench.stroke("move", spot(-4 + (8 * i) / frames));
      events.push(...bench.step(FRAME));
    }
    bench.stroke("end", spot(4));
    events.push(...bench.step(FRAME));
    return events.splice(0);
  };
  return { bench, run, swipe, events };
}
const only = <K extends GameEvent["kind"]>(events: readonly GameEvent[], kind: K) => events.filter((event): event is Of<K> => event.kind === kind);

test("the skin is the way from the cut to the honey, to a hundredth of a millimetre", () => {
  // The pocket of the cube is a ball. Seen from the eye, a plane that is `off` away in the picture passes its middle nearer.
  const R = 0.55, size = 2.8;
  for (let i = 0; i < 40; i++) {
    const { swipe, bench } = hang({ turn: 0.13, size }), angle = i * 0.7, off = R * size + 0.02 + 0.01 * i;
    const [shave] = only(swipe(angle, off), "shave"), middle = bench.hanging!.solid, far = (off * EYE) / Math.hypot(off, EYE);
    // The middle of all points is not quite that of the ball.
    const [x, y, z] = [0, 1, 2].map((k) => (Math.max(...middle.honey.filter((_, n) => n % 3 === k)) + Math.min(...middle.honey.filter((_, n) => n % 3 === k))) / 2) as [number, number, number];
    expect(Math.hypot(x, z)).toBeLessThan(0.01);
    const shift = (size * y * Math.sin(angle) * EYE) / Math.hypot(off, EYE);
    expect(shave!.skin).toBeCloseTo(MM * (far - R * size - shift), 1);
    expect(shave!.thinnest).toBeLessThanOrEqual(shave!.skin);
  }
});

test("a blade that goes into the honey bursts it, by as much as it went in", () => {
  const { swipe } = hang(), [burst] = only(swipe(0, 0.55 * 2.8 - 0.05), "burst");
  expect(burst!.deep).toBeGreaterThan(0.3);
  expect(burst!.deep).toBeLessThan(0.7);
  const straight = hang(), [through] = only(straight.swipe(0.4, 0), "burst");
  expect(through!.deep).toBeGreaterThan(13);
  // Nothing more can happen to it.
  expect(only(straight.swipe(1, 1), "burst")).toEqual([]);
  // How much was there is the wall, or what a cut has left of it.
  const shaved = hang(), [{ skin }] = only(shaved.swipe(0, 0.55 * 2.8 + 0.12), "shave") as [Of<"shave">];
  expect(burst!.before).toBeCloseTo(MM * (0.7 - 0.55) * 2.8, 0);
  shaved.run(3);
  expect(only(shaved.swipe(0, 0.55 * 2.8 - 0.05), "burst")[0]!.before).toBeCloseTo(skin, 1);
});

test("a stroke that takes nothing off goes past, and a touch is no stroke", () => {
  const { swipe, bench, events, run } = hang();
  expect(only(swipe(0, 3), "past")).toHaveLength(1);
  bench.stroke("start", { x: 0, y: 0 });
  bench.stroke("end", { x: 0, y: 0 });
  run(0.1);
  expect(only(events, "past")).toEqual([]);
  expect(bench.touches({ x: 0, y: 0 })).toBe(true);
  expect(bench.touches({ x: 5, y: 0 })).toBe(false);
});

test("what was cut stays cut while it turns, and the shares add up", () => {
  const { swipe, run, bench } = hang({ mould: "dome", turn: 0.2, lean: 0.3 });
  let left = 1, thinnest = Infinity;
  for (let i = 0; i < 6; i++) {
    const view = bench.look()!;
    let reach = -Infinity;
    for (let k = 0; k < view.honey.length; k += 2) reach = Math.max(reach, view.honey[k]!);
    const [shave] = only(swipe(0, reach + 0.12), "shave");
    if (!shave) continue;
    expect(shave.left).toBeCloseTo(left - shave.slice, 6);
    expect(shave.before).toBeGreaterThanOrEqual(shave.skin);
    [left, thinnest] = [shave.left, Math.min(thinnest, shave.skin)];
    expect(shave.thinnest).toBeCloseTo(Math.min(thinnest, bench.hanging!.thinnest), 6);
    run(0.6);
  }
  expect(left).toBeLessThan(0.8);
  expect(thinnest).toBeLessThan(2);
});

test("a blade lifted near the far side has gone through, and one lifted early has not", () => {
  for (const [to, cuts] of [[1.4, 1], [-0.6, 0]] as const) {
    const { bench } = hang(), dice = random(1), events: GameEvent[] = [];
    bench.stroke("start", { x: 1.8, y: -3 });
    for (let y = -3; y < to; y += 0.3) bench.stroke("move", { x: 1.8 + 0.001 * dice.normal(), y }), events.push(...bench.step(FRAME));
    bench.stroke("end", { x: 1.8, y: to });
    events.push(...bench.step(FRAME));
    expect(only(events, "shave")).toHaveLength(cuts);
  }
});
