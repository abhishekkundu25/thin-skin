import type { Spot } from "../contract.ts";
import { BLADE_MEMORY, SLOWEST, SOON, TOUCH, WITHIN } from "./feel.ts";
import type { Outline } from "./outline.ts";

/** The straight cut that a hand has made, at the moment at which it is made. */
export interface Line {
  /** Where it goes into the jelly and where it comes out. */
  readonly from: Spot;
  readonly to: Spot;
  /** The part of that on which the blade itself was. It can be less, where the line goes through an ear and on through the head. */
  readonly made: { readonly from: Spot; readonly to: Spot };
  /** Of the blade on this way, in metres in a real second. */
  readonly speed: number;
  readonly stroke: number;
}

/** The jelly as it was drawn last, and how far it goes in the frame at hand. x and y are those of the point that it hangs by. */
export interface Seen extends Spot {
  readonly outline: Outline;
  /** Points on the honey in the picture, seen from the point that the jelly hangs by, packed xy. */
  readonly honey: Float32Array;
  readonly dx: number;
  readonly dy: number;
}

/** A place of the blade as seen from the point that the jelly hangs by, at that moment, and when that was in real seconds. */
interface Mark extends Spot {
  readonly time: number;
  /** The honey as it was drawn then. */
  readonly honey: Float32Array;
}

/** So finely the way of the blade is looked at, in metres. */
const FINE = 0.08;
/** The part of its way over which the blade is smoothed where it passes the honey. */
const SMOOTH = 0.22;
/** A line is only known when the blade has gone so far. */
const SHORTEST = 0.25;

/**
 * Finds the cut that a stroke makes. Its direction is straight from where the blade came into the jelly to where it goes out,
 * and it lies just where the blade has passed the honey. A thumb goes in a bow: straight from in to out would burst every
 * fourth jelly that the blade was seen to pass, or leave millimetres where it nearly touched. docs/bench.md has the numbers.
 *
 * All of it is seen from the jelly and against the honey as it was drawn at that moment, so one that swings and turns is cut
 * where the blade has met it, not where it was before.
 */
export class Blade {
  down = false;
  /** How many strokes there have been. */
  stroke = 0;
  at: Spot = { x: 0, y: 0 };
  /** Metres in a real second, over the last moments. */
  speed = 0;
  /** How far it has gone in this stroke. */
  way = 0;
  /** Why the last way through the jelly was no cut, if it was none: too slow, or it did not go through. */
  missed: "slow" | "short" | null = null;
  /** Where it has been since the last frame. */
  private fresh: Spot[] = [];
  private last: Mark | null = null;
  private clock = 0;
  private lifted = false;
  /** Its way since it came into the jelly, or since the stroke began if that was inside. Empty while it is outside. */
  private marks: Mark[] = [];
  private isWithin = false;
  /** It has made its cut and has yet to leave what was the jelly before that. */
  private leaves: Outline | null = null;
  /** Since when it is in the honey. */
  private touched = Infinity;
  private readonly lately: { readonly time: number; readonly way: number }[] = [];
  private gone = 0;

  start(at: Spot): void {
    this.forget();
    this.down = true;
    this.stroke++;
    this.at = at;
    this.fresh = [at];
    this.way = this.gone = this.speed = 0;
    this.missed = null;
    this.lately.length = 0;
  }

  move(at: Spot): void {
    if (!this.down) return;
    this.fresh.push(at);
    const far = Math.hypot(at.x - this.at.x, at.y - this.at.y);
    this.gone += far;
    this.way += far;
    this.at = at;
  }

  end(): void {
    if (this.down) this.lifted = true;
    this.down = false;
  }

  /** Whether there is something to look at in this frame. */
  get active(): boolean {
    return this.down || this.lifted;
  }

  /** The jelly is another one now, or is gone. The way so far counts for nothing. */
  forget(): void {
    this.last = this.leaves = null;
    this.marks = [];
    this.lifted = false;
    this.touched = Infinity;
    this.fresh = [];
  }

  /** The straight cut as it would be if the blade went on like this, from one side of the jelly to the other. */
  aim(jelly: Seen): { readonly from: Spot; readonly to: Spot } | null {
    const line = this.marks.length > 1 ? lineOf(this.marks, jelly) : null;
    return line && { from: line.from, to: line.to };
  }

  /** Goes along the way since the last frame. `dt` is real time. There is at most one cut in a frame, since that makes the jelly another one. */
  sweep(dt: number, jelly: Seen | null, cut: (line: Line) => void): void {
    if (!this.active) return;
    const { fresh } = this, start = this.clock;
    let now = jelly;
    this.clock += dt;
    this.measure(dt);
    this.fresh = [];
    // A blade that stands still is met by a jelly that swings.
    if (this.down && fresh.length === 0) fresh.push(this.at);
    fresh.forEach((spot, i) => {
      if (!now) return;
      const when = (i + 1) / fresh.length;
      now = this.go({ x: spot.x - now.x - now.dx * when, y: spot.y - now.y - now.dy * when, time: start + dt * when, honey: now.honey }, now, cut);
    });
    if (now && this.marks.length > 1 && !this.leaves) this.offerSoon(now, cut);
    if (!this.lifted) return;
    if (this.marks.length > 1 && !this.leaves) this.missed ??= "short";
    this.forget();
  }

  /** Follows it to its next place, in and out of the jelly. */
  private go(to: Mark, jelly: Seen, cut: (line: Line) => void): Seen | null {
    const { last: from } = this;
    let now: Seen | null = jelly;
    this.last = to;
    if (!from) {
      this.isWithin = isIn(jelly, to);
      if (this.isWithin) this.marks = [to];
      return now;
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / FINE));
    for (let i = 1, before = from; i <= steps && now; i++) {
      const at = between(from, to, i / steps), { leaves, marks } = this;
      if (leaves) {
        if (leaves.outside({ x: at.x + now.x, y: at.y + now.y }) > 0) this.leaves = null;
      } else if (isIn(now, at)) {
        if (marks.length === 0) (this.isWithin = false), marks.push(edgeOf(now, before, at));
        marks.push(at);
      } else if (marks.length > 0) {
        marks.push(edgeOf(now, at, before));
        if (this.offer(now, cut, this.isWithin ? WITHIN.part : 0)) now = null;
        this.marks = [];
      }
      before = at;
    }
    return now;
  }

  /**
   * Makes the cut before the blade is out of the jelly, if it will be in a moment and has passed the honey: where that was does
   * not change any more. The gap needs as long to open. If the blade is in the honey that bursts, and not only at the end.
   */
  private offerSoon(jelly: Seen, cut: (line: Line) => void): void {
    const { marks, speed, clock, down } = this, last = marks.at(-1)!, line = lineOf(marks, jelly);
    if (!line) return;
    if (!down) {
      // Lifted over the jelly. If the blade was fast and has gone through most of it, it goes on by itself.
      if (speed >= WITHIN.speed) this.offer(jelly, cut, WITHIN.part);
      return;
    }
    this.touched = isInHoney(last) ? Math.min(this.touched, clock) : Infinity;
    const isSoon = line.left <= speed * SOON && line.isPast && (!this.isWithin || line.part >= WITHIN.part), isIn = line.gap < 0 && clock - this.touched >= TOUCH;
    if (!isSoon && !isIn) return;
    if (this.offer(jelly, cut, 0)) this.leaves = jelly.outline;
    this.marks = [];
  }

  /** Makes the cut if the blade has gone through at least this part of the jelly, and fast enough. */
  private offer(jelly: Seen, cut: (line: Line) => void, part: number): boolean {
    const { marks } = this, [first] = marks as [Mark], last = marks.at(-1)!, line = lineOf(marks, jelly);
    if (!line) return false;
    const speed = Math.hypot(last.x - first.x, last.y - first.y) / Math.max(1 / 240, last.time - first.time);
    // Whoever stops to think and then goes through means it. So how fast the blade is in the end counts as well.
    this.missed = line.part < part ? "short" : Math.max(speed, this.speed) < SLOWEST ? "slow" : null;
    if (this.missed) return false;
    const { from, to } = line, isAll = part > 0 || line.left > 0;
    cut({ from, to, made: isAll ? { from: this.isWithin ? from : line.begin, to } : { from: line.begin, to: line.end }, speed, stroke: this.stroke });
    return true;
  }

  /** The way of the blade in the last moments by the time it took. A mouse can be silent for a frame. */
  private measure(dt: number): void {
    const { lately } = this;
    lately.push({ time: dt, way: this.gone });
    this.gone = 0;
    let time = 0, sum = 0, i = lately.length;
    while (i > 0 && time < BLADE_MEMORY) (time += lately[--i]!.time), (sum += lately[i]!.way);
    lately.splice(0, i);
    this.speed = time > 0 ? sum / Math.max(time, 1 / 120) : 0;
  }
}

const isIn = ({ outline, x, y }: Seen, at: Spot): boolean => outline.outside({ x: at.x + x, y: at.y + y }) < 0;
const between = (a: Mark, b: Mark, t: number): Mark => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), time: a.time + t * (b.time - a.time), honey: b.honey });

/** Where the way from outside of the jelly to inside goes through its outline. */
function edgeOf(jelly: Seen, outside: Mark, inside: Mark): Mark {
  let low = 0, high = 1;
  for (let k = 0; k < 8; k++) {
    const middle = (low + high) / 2;
    if (isIn(jelly, between(outside, inside, middle))) high = middle;
    else low = middle;
  }
  return between(outside, inside, high);
}

/** Whether a place of the blade is over the honey: in every direction there is some of it that is farther out. */
function isInHoney({ x, y, honey }: Mark): boolean {
  for (let k = 0; k < 24; k++) {
    const a = Math.cos((k * Math.PI) / 12), b = Math.sin((k * Math.PI) / 12);
    if (farthest(honey, a, b).far < a * x + b * y) return false;
  }
  return true;
}

/** How far points in the picture reach in a direction, and which of them does. */
function farthest(points: Float32Array, a: number, b: number): { readonly far: number; readonly at: number } {
  let far = -Infinity, at = 0;
  for (let i = 0; i < points.length; i += 2) {
    const here = a * points[i]! + b * points[i + 1]!;
    if (here > far) (far = here), (at = i);
  }
  return { far, at };
}

interface Course {
  /** Where it enters the outline of the jelly and leaves it, in places of the bench. */
  readonly from: Spot;
  readonly to: Spot;
  /** The part of the way between these that the blade has made, and how far it has yet to go. */
  readonly part: number;
  readonly left: number;
  /** What is nearest on the line to the first and the last place of the blade. */
  readonly begin: Spot;
  readonly end: Spot;
  /** Whether it has passed the place where the honey is nearest to the line. */
  readonly isPast: boolean;
  /** How far the blade was from the honey when it passed that place, below 0 in it. */
  readonly gap: number;
}

interface Side {
  readonly nx: number;
  readonly ny: number;
  /** How far the blade was from the honey, and where the line has to be for that. */
  readonly gap: number;
  readonly off: number;
  readonly isPast: boolean;
}

/** The straight line that a way of the blade means. Null as long as nobody can tell. */
function lineOf(marks: readonly Mark[], jelly: Seen): Course | null {
  const first = marks[0]!, last = marks.at(-1)!, long = Math.hypot(last.x - first.x, last.y - first.y);
  if (long < SHORTEST) return null;
  const ux = (last.x - first.x) / long, uy = (last.y - first.y) / long;
  // On either side of the honey. The blade passes on that on which it goes in less far.
  const [a, b] = ([1, -1] as const).map((side) => {
    const nx = -uy * side, ny = ux * side, now = farthest(jelly.honey, nx, ny), at = (jelly.honey[now.at]! - first.x) * ux + (jelly.honey[now.at + 1]! - first.y) * uy;
    const s = Math.min(long, Math.max(0, at)), then = marks.find((mark) => (mark.x - first.x) * ux + (mark.y - first.y) * uy >= s) ?? last;
    // How far the blade was from the honey as one saw it then.
    const gap = smoothed(marks, first, ux, uy, nx, ny, s, SMOOTH * long) - farthest(then.honey, nx, ny).far;
    return { nx, ny, gap, off: now.far + gap, isPast: at < 0.85 * long };
  }) as [Side, Side];
  const { nx, ny, off, gap, isPast } = a.gap > b.gap ? a : b, shift = off - nx * first.x - ny * first.y;
  const a0 = { x: first.x + shift * nx, y: first.y + shift * ny }, a1 = { x: last.x + shift * nx, y: last.y + shift * ny }, line = through(jelly, a0, a1), placeOf = ({ x, y }: Spot): Spot => ({ x: x + jelly.x, y: y + jelly.y });
  return line && { from: line.from, to: line.to, begin: placeOf(a0), end: placeOf(a1), part: long / Math.max(line.long, 1e-6), left: Math.max(0, line.far - long), isPast, gap };
}

/** How far out the way of the blade is, `s` metres along the line, without the shaking of the hand: a parabola that fits it best there. */
function smoothed(marks: readonly Mark[], first: Mark, ux: number, uy: number, nx: number, ny: number, s: number, wide: number): number {
  let m0 = 0, m1 = 0, m2 = 0, m3 = 0, m4 = 0, v0 = 0, v1 = 0, v2 = 0;
  for (const { x, y } of marks) {
    const z = ((x - first.x) * ux + (y - first.y) * uy - s) / wide, w = Math.exp(-z * z), out = nx * x + ny * y, z2 = z * z;
    m0 += w, m1 += w * z, m2 += w * z2, m3 += w * z2 * z, m4 += w * z2 * z2;
    v0 += w * out, v1 += w * z * out, v2 += w * z2 * out;
  }
  const a = m2 * m4 - m3 * m3, b = m1 * m4 - m2 * m3, c = m1 * m3 - m2 * m2, all = m0 * a - m1 * b + m2 * c;
  return all > 1e-9 * m0 ** 3 ? (v0 * a - v1 * b + v2 * c) / all : v0 / m0;
}

/** The line through two places, seen from the jelly, from where it enters the outline to where it leaves it. `far` is how far that is from the first place. */
function through({ outline, x, y }: Seen, a: Spot, b: Spot): { from: Spot; to: Spot; long: number; far: number } | null {
  const long = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / long, uy = (b.y - a.y) / long, at = (t: number): Spot => ({ x: x + a.x + ux * t, y: y + a.y + uy * t });
  const middle = long / 2, most = 2 * outline.reach + long;
  /** Goes out from the middle of the two to where the jelly ends for good. */
  const edge = (way: 1 | -1): number => {
    let last = middle;
    for (let far = 0; far < most; far += FINE) if (outline.outside(at(middle + way * far)) < 0) last = middle + way * far;
    let low = last, high = last + way * FINE;
    for (let k = 0; k < 8; k++) {
      const half = (low + high) / 2;
      if (outline.outside(at(half)) < 0) low = half;
      else high = half;
    }
    return low;
  };
  const near = edge(-1), far = edge(1);
  return { from: at(near), to: at(far), long: far - near, far };
}
