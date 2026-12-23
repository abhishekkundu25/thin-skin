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

/** A box around its middle. */
export interface Box extends Point, Size {}

/** How much of a box lies in an area, from 0 to 1. */
const partIn = ({ x, y, width, height }: Box, { left, right, top, bottom }: Area): number =>
  (Math.max(0, Math.min(x + width / 2, right) - Math.max(x - width / 2, left)) * Math.max(0, Math.min(y + height / 2, bottom) - Math.max(y - height / 2, top))) / (width * height);
const areaOf = ({ x, y, wide, high }: Oval): Area => ({ left: x - wide, right: x + wide, top: y - high, bottom: y + high });

/** How much worse it is to cover something that is written than the jelly. */
const NEVER = 100;
/**
 * Where something small stands next to a number: below it, or else beside it or above it, wherever it lies on none of the
 * `taken` places and on as little of the jelly as possible.
 */
export function nextTo(number: Box, { width, height }: Size, area: Area, taken: readonly Area[], jelly: Oval): Point {
  const across = (number.width + width) / 2, up = (number.height + height) / 2, { x, y } = number;
  const beside = [0, up - height, height - up].flatMap((down) => [{ x: x + across, y: y + down }, { x: x - across, y: y + down }]), places = [{ x, y: y + up }, ...beside, { x, y: y - up }];
  const cost = (at: Point): number => {
    const box = { ...at, width, height };
    return NEVER * (1 - partIn(box, area) + taken.reduce((sum, one) => sum + partIn(box, one), 0)) + partIn(box, areaOf(jelly));
  };
  // The first of the best.
  return places.reduce((best, at) => (cost(at) < cost(best) - 0.02 ? at : best));
}

/** Between the jelly and what stands beside it, and by how much the way is turned from one try to the next. */
const GAP = 14, TURN = Math.PI / 15;

/**
 * Where a number stands that belongs to a thin place: straight out from there, and if there is no room, further around the
 * jelly, rather up than down, because a hand is below. Some places are `taken`. `isFree` is false when it lies on something
 * everywhere.
 */
export function standOf(out: Point, { width, height }: Size, area: Area, jelly: Oval, taken: readonly Area[] = []): Point & { readonly isFree: boolean } {
  const [w, h] = [width / 2, height / 2], first = Math.atan2(out.y, out.x), up = out.x < 0 ? 1 : -1;
  const inside = (at: number, low: number, high: number) => Math.min(Math.max(low, high), Math.max(low, at));
  let best: Point = { x: jelly.x, y: area.top + h }, freest = -Infinity;
  for (let i = 0; i <= 15; i++) for (const way of i ? [up, -up] : [1]) {
    const angle = first + way * i * TURN, x = Math.cos(angle), y = Math.sin(angle);
    const far = 1 / Math.hypot(x / jelly.wide, y / jelly.high) + GAP + Math.abs(x) * w + Math.abs(y) * h;
    const at = { x: inside(jelly.x + x * far, area.left + w, area.right - w), y: inside(jelly.y + y * far, area.top + h, area.bottom - h) };
    // The point of the box that is nearest to the middle of the jelly.
    const dx = Math.max(0, Math.abs(at.x - jelly.x) - w), dy = Math.max(0, Math.abs(at.y - jelly.y) - h), free = Math.hypot(dx / jelly.wide, dy / jelly.high), covered = taken.reduce((sum, one) => sum + partIn({ ...at, width, height }, one), 0);
    if (free >= 1 && covered === 0) return { ...at, isFree: true };
    if (free - 3 * covered > freest) [best, freest] = [at, free - 3 * covered];
  }
  return { ...best, isFree: false };
}

/** How much smaller something may become when there is no room for it. The last step is for the smallest phones. */
const SMALLER = [1, 0.88, 0.76, 0.66] as const;

/** The same, and as small as it has to be to stand beside the jelly. */
export function fitted(out: Point, { width, height }: Size, area: Area, jelly: Oval, taken: readonly Area[] = []): Point & { readonly scale: number } {
  let place: Point & { readonly scale: number } = { x: 0, y: 0, scale: 1 };
  for (const scale of SMALLER) {
    const { x, y, isFree } = standOf(out, { width: scale * width, height: scale * height }, area, jelly, taken);
    place = { x, y, scale };
    if (isFree) break;
  }
  return place;
}
