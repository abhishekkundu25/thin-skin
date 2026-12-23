import { SAMPLES } from "../../render/overlay";
import type { Spot } from "../contract";

/** Real seconds for which a place of the finger stays to be seen, and metres after which its trail ends anyway. */
const LIFE = 0.13, LONGEST = 5;
/** What a point of it is: x, y, how wide it is from 0 to 1, and how old from 0 to 1. */
const NUMBERS = 4;

interface Mark extends Spot {
  age: number;
}

/** Where the finger was in the last moments, as a smooth line that is thin at both ends. */
export class Trail {
  readonly points = new Float32Array(NUMBERS * SAMPLES);
  down = false;
  /** The newest first. */
  private marks: Mark[] = [];
  private fresh: Spot[] = [];

  start(at: Spot): void {
    this.marks = [];
    this.fresh = [at];
    this.down = true;
  }

  move(at: Spot): void {
    if (this.down) this.fresh.push(at);
  }

  end(): void {
    this.down = false;
  }

  /** Where the finger is, or was last. */
  get tip(): Spot | null {
    return this.fresh.at(-1) ?? this.marks[0] ?? null;
  }

  /** Goes on by `dt` real seconds and writes `points`. Returns how many there are. */
  update(dt: number): number {
    const { fresh, marks, points } = this;
    for (const mark of marks) mark.age += this.down ? dt : 2 * dt;
    // What came since the last picture is spread over the time between the two.
    fresh.forEach(({ x, y }, i) => marks.unshift({ x, y, age: (dt * (fresh.length - 1 - i)) / fresh.length }));
    this.fresh = [];
    while (marks.length > 0 && marks.at(-1)!.age > LIFE && (marks.length > 1 || !this.down)) marks.pop();
    const ways = [0];
    for (let i = 1; i < marks.length; i++) ways.push(ways[i - 1]! + Math.hypot(marks[i]!.x - marks[i - 1]!.x, marks[i]!.y - marks[i - 1]!.y));
    const long = Math.min(ways.at(-1)!, LONGEST);
    if (marks.length < 2 || long < 0.02) return 0;
    for (let k = 0, i = 0; k < SAMPLES; k++) {
      const u = k / (SAMPLES - 1), at = u * long;
      while (i < marks.length - 2 && ways[i + 1]! < at) i++;
      const a = marks[i]!, b = marks[i + 1]!, step = ways[i + 1]! - ways[i]!, t = step > 0 ? Math.min(1, (at - ways[i]!) / step) : 0;
      const old = Math.min(1, Math.max(u, (a.age + (b.age - a.age) * t) / LIFE));
      points.set([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, (1 - old) * Math.min(1, 0.4 + 6 * u), old], NUMBERS * k);
    }
    return SAMPLES;
  }
}
