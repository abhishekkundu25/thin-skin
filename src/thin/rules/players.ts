/**
 * Players made of code, for tuning. They look, choose a side, and swipe along the honey as near as they dare. Their hand is
 * off by some pixels at both ends of the line, by more the faster it goes. These are guesses about people, not measurements.
 */
import { MM, type Bench, type GameEvent, type Spot } from "../contract.ts";
import type { View } from "./flat.ts";
import type { Random } from "./random.ts";

/** A bench that somebody made of code can look at. */
export interface Table extends Bench {
  readonly hanging: { readonly order: { readonly size: number }; readonly burst: boolean; readonly age: number } | null;
  /** How it will be seen in so many seconds. */
  look(ahead?: number): View | null;
}

export interface Hand {
  /** Pixels that each end of a slow line is off by, and how much more at 1000 pixels in a second. That grows with the square. */
  readonly off: number;
  readonly haste: number;
  /** Pixels in a second of an easy swipe. Where the line is near to the honey they go slower. */
  readonly speed: number;
  /** Seconds to look and to bring the hand to the next line. */
  readonly look: number;
}

export const HANDS = {
  mouse: {
    beginner: { off: 6, haste: 8.2, speed: 1300, look: 1.5 },
    average: { off: 3.6, haste: 7, speed: 1000, look: 1.05 },
    good: { off: 2.2, haste: 5.3, speed: 800, look: 0.75 },
  },
  thumb: {
    beginner: { off: 10, haste: 11.8, speed: 900, look: 1.5 },
    average: { off: 6.5, haste: 9.6, speed: 700, look: 1.05 },
    good: { off: 4.3, haste: 8, speed: 600, look: 0.75 },
  },
} as const satisfies Record<string, Record<string, Hand>>;
export type Skill = keyof (typeof HANDS)["mouse"];

export interface Nerve {
  /** Where between the honey and the line it aims: 0 is on the honey, and 1 is the smallest cut that counts. */
  readonly inside: number;
  /** But not farther from the honey than so many times what the hand is off by, as it feels safe there. */
  readonly safe: number;
  /** Keeps a jelly after so many cuts that counted. */
  readonly cuts: number;
  /** But goes on after that when the ring is closed so far already. */
  readonly ring?: number;
  /** Keeps it before that when the line is nearer than so many times what the hand is off by. */
  readonly tight: number;
  /** Always cuts at the same side of the picture. */
  readonly side?: number;
  /** Shaves towards the line in steps of so many millimetres, from outside. */
  readonly creeps?: number;
}

const DARING: Nerve = { inside: 0.6, safe: 3, cuts: 4, tight: 0 };
export const NERVES = {
  /** Keeps as soon as it may. */
  early: { ...DARING, cuts: 1 },
  daring: DARING,
  late: { ...DARING, cuts: 7 },
  never: { ...DARING, cuts: Infinity },
  /** Looks at the ring around the pot, and wants to close it when that is near. */
  reader: { ...DARING, cuts: 5, ring: 0.75 },
  /** Always the smallest cut that counts, as long as the line is not too near. */
  smallest: { ...DARING, inside: 0.93, safe: Infinity, cuts: Infinity, tight: 2 },
  /** Cuts outside of the line from fear, gets inside of it by mistake, and is glad to keep that. */
  fearful: { ...DARING, inside: 1.3, safe: Infinity, cuts: 1 },
  /** The same on purpose: comes nearer in small steps from outside, and then dares. */
  creeping: { ...DARING, creeps: 1 },
  /** Has time, and tries just at the line until one counts. */
  patient: { ...DARING, inside: 1, safe: Infinity, cuts: 1 },
} as const satisfies Record<string, Nerve>;

export interface Player {
  hear(events: readonly GameEvent[]): void;
  /** Moves the blade for the next `dt` seconds. Returns true when it wants to keep the jelly. */
  play(bench: Table, dt: number): boolean;
}

/** Where a line lies: the way it is seen from the middle, and how far out it is. */
interface Line {
  readonly angle: number;
  readonly far: number;
}

/** How far points in the picture reach in a direction. */
function reach(points: Float32Array, angle: number): number {
  const x = Math.cos(angle), y = Math.sin(angle);
  let far = -Infinity;
  for (let i = 0; i < points.length; i += 2) far = Math.max(far, x * points[i]! + y * points[i + 1]!);
  return far;
}

/** Directions that are looked at, and the least that is worth a cut, in millimetres. */
const SIDES = 20, SLICE = 0.8;

/** `pixels` is how many of them a metre of the bench has. */
export function createPlayer(hand: Hand, nerve: Nerve, pixels: number, dice: Random): Player {
  let need = 0, cuts = 0, ring = 0, can = false, rests = hand.look, waited = 0;
  let stroke: { from: Spot; to: Spot; long: number; time: number } | null = null;

  /** What a line is off by where it touches the honey, in millimetres. That is between its two ends. */
  const wrong = (speed: number) => ((hand.off + hand.haste * (speed / 1000) ** 2) / Math.SQRT2 / pixels) * MM;
  /** Slower where it has to be exact, but nobody creeps. */
  const speedFor = () => hand.speed * Math.min(1, Math.max(0.4, (need / (4 * wrong(hand.speed))) ** 0.7));

  function choose(bench: Table, aim: number, ahead: number): Line | null {
    const view = bench.look(ahead), turn = dice.next(), all: (Line & { room: number })[] = [];
    if (!view) return null;
    for (let i = 0; i < SIDES; i++) {
      const angle = nerve.side ?? (2 * Math.PI * (i + turn)) / SIDES, honey = reach(view.honey, angle), room = MM * (reach(view.jelly, angle) - honey);
      // Where the line is outside of the jelly any slice counts, and then it is a small one.
      const far = nerve.creeps ? Math.max(aim, room - nerve.creeps) : cuts ? aim : Math.min(aim, room - SLICE);
      if (room >= far + (nerve.creeps ? 0.3 * nerve.creeps : SLICE) && far > 0) all.push({ angle, far: honey + far / MM, room });
      if (nerve.side !== undefined) break;
    }
    // One goes where most of the jelly is, more or less.
    return all.sort((a, b) => b.room - a.room)[Math.floor(dice.next() ** 2 * all.length)] ?? null;
  }

  function plan(bench: Table): void {
    const speed = speedFor(), aim = Math.min(nerve.safe * wrong(speed), nerve.inside * need), { size } = bench.hanging!.order;
    const long = 2 * (1.15 * size + 0.5), time = (long * pixels) / speed, ahead = 0.5 * time;
    // People feel well how something swings, but not when their own hand will be there.
    const line = choose(bench, aim, ahead + dice.normal() * (0.03 + 0.1 * ahead));
    if (!line) {
      // The turn will bring another side. If it does not, what is left has to do.
      rests = 0.3;
      waited += rests;
      if (waited > 6) need *= 0.8;
      return;
    }
    waited = 0;
    const x = Math.cos(line.angle), y = Math.sin(line.angle), side = dice.chance(0.5) ? 1 : -1, end = () => line.far + ((hand.off + hand.haste * (speed / 1000) ** 2) * dice.normal()) / pixels;
    const at = (t: number, far: number): Spot => ({ x: far * x - side * t * y, y: far * y + side * t * x });
    stroke = { from: at(-long / 2, end()), to: at(long / 2, end()), long: time, time: 0 };
    bench.stroke("start", stroke.from);
  }

  return {
    hear(events) {
      for (const event of events) {
        if (event.kind === "goal") {
          [need, cuts, ring, can] = [event.need, 0, 0, false];
          rests = hand.look * dice.between(0.8, 1.2);
        } else if (event.kind === "pot") {
          need = event.need!;
          ring = event.ring!;
          can = event.can;
          if (event.gain) cuts++;
        }
      }
    },
    play(bench, dt) {
      if (stroke) {
        stroke.time += dt;
        const { from, to, long, time } = stroke, t = Math.min(1, time / long), at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
        bench.stroke("move", at);
        if (t < 1) return false;
        bench.stroke("end", at);
        stroke = null;
        rests = hand.look * dice.between(0.8, 1.2);
        return false;
      }
      if (!bench.hanging || bench.hanging.burst || bench.hanging.age < 0.35 || (rests -= dt) > 0) return false;
      // Nothing is left to cut, or it is enough.
      if (can && ((cuts >= nerve.cuts && ring < (nerve.ring ?? 1)) || need < nerve.tight * wrong(speedFor()) || waited > 3)) return true;
      plan(bench);
      return false;
    },
  };
}

/** Zigzags over the jelly without looking. The rules must not reward that. */
export function createScribbler(dice: Random): Player {
  let t = 0, down = false;
  const wide = dice.between(1.2, 3), tilt = dice.between(0, Math.PI), off = dice.between(1, 3);
  const spot = (): Spot => {
    const u = wide * Math.sin(t * 19), v = off + 1.4 * Math.sin(t * 2.1);
    return { x: u * Math.cos(tilt) - v * Math.sin(tilt), y: u * Math.sin(tilt) + v * Math.cos(tilt) };
  };
  return {
    hear() {},
    play(bench, dt) {
      if (!down) bench.stroke("start", spot());
      down = true;
      t += dt;
      bench.stroke("move", spot());
      return dice.chance(0.01);
    },
  };
}
