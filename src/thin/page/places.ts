/** Where things stand in the picture, in pixels of the page, without a page. */
import type { Spot } from "../contract.ts";

/** A phone held upright, one held sideways, and everything else. The styles have the same three under `data-shape`. */
export type Shape = "tall" | "low" | "wide";
export const shapeOf = (width: number, height: number): Shape => (width < 0.8 * height ? "tall" : height < 520 ? "low" : "wide");

/** How much larger than on a phone numbers and words are, so that they stay as easy to read on a large screen. */
export const zoomOf = (width: number, height: number): number => Math.min(1.8, Math.max(1, Math.min(width, height) / 670));

export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Size {
  readonly width: number;
  readonly height: number;
}
/** The jelly as an oval: its middle, and how far it reaches to the side and up. */
export interface Oval extends Point {
  readonly wide: number;
  readonly high: number;
}
/** Where something may stand. */
export interface Area {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** From the bench to the page. */
export const pixelsOf = (at: Spot, half: Spot, { width, height }: Size): Point => ({ x: (width * (1 + at.x / half.x)) / 2, y: (height * (1 - at.y / half.y)) / 2 });

/** Between the jelly and what stands beside it, and by how much the way is turned from one try to the next. */
const GAP = 14, TURN = Math.PI / 15;

/**
 * Where a number stands that belongs to a thin place: straight out from there, and if there is no room, further around the
 * jelly, rather up than down, because a hand is below. It never lies over the jelly if that can be had.
 */
export function standOf(out: Point, { width, height }: Size, area: Area, jelly: Oval): Point {
  const [w, h] = [width / 2, height / 2], first = Math.atan2(out.y, out.x), up = out.x < 0 ? 1 : -1;
  const inside = (at: number, low: number, high: number) => Math.min(Math.max(low, high), Math.max(low, at));
  let best: Point = { x: jelly.x, y: area.top + h }, freest = -Infinity;
  for (let i = 0; i <= 15; i++) for (const way of i ? [up, -up] : [1]) {
    const angle = first + way * i * TURN, x = Math.cos(angle), y = Math.sin(angle);
    const far = 1 / Math.hypot(x / jelly.wide, y / jelly.high) + GAP + Math.abs(x) * w + Math.abs(y) * h;
    const at = { x: inside(jelly.x + x * far, area.left + w, area.right - w), y: inside(jelly.y + y * far, area.top + h, area.bottom - h) };
    // The point of the box that is nearest to the middle of the jelly.
    const dx = Math.max(0, Math.abs(at.x - jelly.x) - w), dy = Math.max(0, Math.abs(at.y - jelly.y) - h), free = Math.hypot(dx / jelly.wide, dy / jelly.high);
    if (free >= 1) return at;
    if (free > freest) [best, freest] = [at, free];
  }
  return best;
}
