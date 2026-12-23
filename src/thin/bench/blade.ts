import type { Spot } from "../contract.ts";
import { BLADE_MEMORY, SLOWEST, WITHIN } from "./feel.ts";
import type { Outline } from "./outline.ts";

/** The straight cut that a hand has made, at the moment at which it is made. */
export interface Line {
  /** Where the blade came into the jelly and where it went out. */
  readonly from: Spot;
  readonly to: Spot;
  /** Of the blade on this way, in metres in a real second. */
  readonly speed: number;
  readonly stroke: number;
}

/** The jelly as the blade sees it: its outline as it was drawn last, the point that it hangs by, and how far that goes in the frame at hand. */
export interface Seen extends Spot {
  readonly outline: Outline;
  readonly dx: number;
  readonly dy: number;
}

/** A place of the blade as seen from the point that the jelly hangs by, at that moment, and when that was in real seconds. */
interface Mark extends Spot {
  readonly time: number;
}

/** So finely the way of the blade is compared with the outline, in metres. */
const FINE = 0.08;

/**
 * Finds the cut that a stroke makes: straight from where the blade came into the jelly to where it goes out. All of it is
 * seen from the jelly, so one that swings is cut where the blade has met it, not where it was before.
 *
 * The cut is made when the blade leaves the jelly. Nothing before that knows where the hand will go.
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
  /** Where it has been since the last frame, and the place before that. */
  private fresh: Spot[] = [];
  private last: Mark | null = null;
  private clock = 0;
  private lifted = false;
  /** Where it came into the jelly, or where the stroke began if that was inside. */
  private entry: (Mark & { readonly isWithin: boolean }) | null = null;
  private isInside = false;
  private readonly lately: { readonly time: number; readonly way: number }[] = [];
  private gone = 0;

  start(at: Spot): void {
    this.forget();
    this.down = true;
    this.stroke++;
    this.at = at;
    this.fresh = [at];
    this.way = this.gone = this.speed = 0;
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
    this.entry = this.last = null;
    this.isInside = this.lifted = false;
    this.fresh = [];
  }

  /** The straight cut as it would be if the blade went on like this, from one side of the jelly to the other. */
  aim(jelly: Seen): { readonly from: Spot; readonly to: Spot } | null {
    const { entry, last } = this;
    if (!entry || !last || !this.isInside) return null;
    const line = through(jelly, entry, last);
    return line && { from: line.from, to: line.to };
  }

  /** Goes along the way since the last frame. `dt` is real time. `cut` says whether something was cut, after which the jelly is another one. */
  sweep(dt: number, jelly: Seen | null, cut: (line: Line) => void): void {
    if (!this.active) return;
    const { fresh } = this, start = this.clock;
    this.clock += dt;
    this.measure(dt);
    this.fresh = [];
    // A blade that stands still is met by a jelly that swings.
    if (this.down && fresh.length === 0) fresh.push(this.at);
    if (jelly) fresh.forEach((spot, i) => {
      const when = (i + 1) / fresh.length;
      this.go({ x: spot.x - jelly.x - jelly.dx * when, y: spot.y - jelly.y - jelly.dy * when, time: start + dt * when }, jelly, cut);
    });
    if (!this.lifted) return;
    if (jelly) this.leaveWithin(jelly, cut);
    this.forget();
  }

  /** Follows it to its next place, in and out of the jelly. */
  private go(to: Mark, jelly: Seen, cut: (line: Line) => void): void {
    const outside = (p: Spot) => jelly.outline.outside({ x: p.x + jelly.x, y: p.y + jelly.y }), from = this.last;
    this.last = to;
    if (!from) {
      this.isInside = outside(to) < 0;
      this.entry = this.isInside ? { ...to, isWithin: true } : null;
      return;
    }
    const long = Math.hypot(to.x - from.x, to.y - from.y), steps = Math.max(1, Math.ceil(long / FINE)), at = (t: number): Mark => between(from, to, t);
    for (let i = 1; i <= steps; i++) {
      const inside = outside(at(i / steps)) < 0;
      if (inside === this.isInside) continue;
      let low = (i - 1) / steps, high = i / steps;
      for (let k = 0; k < 8; k++) {
        const middle = (low + high) / 2;
        if (outside(at(middle)) < 0 === inside) high = middle;
        else low = middle;
      }
      const edge = at(high), { entry } = this;
      this.isInside = inside;
      this.entry = inside ? { ...edge, isWithin: false } : null;
      if (!inside && entry) this.offer(entry, edge, jelly, cut, entry.isWithin ? WITHIN.part : 0);
    }
  }

  /** The finger is lifted over the jelly. If the blade was fast and has gone through most of it, it goes on by itself. */
  private leaveWithin(jelly: Seen, cut: (line: Line) => void): void {
    const { entry, last, isInside } = this;
    if (isInside && entry && last && this.speed >= WITHIN.speed) this.offer(entry, last, jelly, cut, WITHIN.part);
  }

  /** Makes the cut if the blade has gone through at least this part of the jelly, and fast enough. */
  private offer(from: Mark, to: Mark, jelly: Seen, cut: (line: Line) => void, part: number): void {
    const long = Math.hypot(to.x - from.x, to.y - from.y), speed = long / Math.max(1 / 240, to.time - from.time);
    const line = through(jelly, from, to);
    if (line && speed >= SLOWEST && long >= part * line.long) cut({ from: line.from, to: line.to, speed, stroke: this.stroke });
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

const between = (a: Mark, b: Mark, t: number): Mark => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), time: a.time + t * (b.time - a.time) });

/** The line through two places, seen from the jelly, from where it enters the outline to where it leaves it. These are places of the bench. */
function through({ outline, x, y }: Seen, a: Spot, b: Spot): { from: Spot; to: Spot; long: number } | null {
  const long = Math.hypot(b.x - a.x, b.y - a.y);
  if (long < 1e-4) return null;
  const ux = (b.x - a.x) / long, uy = (b.y - a.y) / long, at = (t: number): Spot => ({ x: x + a.x + ux * t, y: y + a.y + uy * t });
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
  return { from: at(near), to: at(far), long: far - near };
}
