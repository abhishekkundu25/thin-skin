/** Which jelly comes when, and how near to the honey one has to get. */
import type { MouldId } from "../../core/types.ts";
import type { LiquidId, Order, Spot } from "../contract.ts";
import { random, type Random } from "./random.ts";
import { LESSON, type Tuning } from "./tuning.ts";

export interface Level {
  readonly order: Omit<Order, "id">;
  /** The line, in millimetres. */
  readonly need: number;
  /** What multiplies the first cut. */
  readonly times: number;
}

/** How large each is, so that all of them fill the picture alike: around the vertical, and from top to bottom. */
type Box = readonly [wide: number, high: number];
const BOX: Partial<Record<MouldId, Box>> = {
  dome: [2.02, 1.06], cube: [1.8, 1.36], pudding: [1.98, 1.2], heart: [2.02, 0.98], star: [2.02, 0.98], bear: [1.5, 1.4], bunny: [1.4, 1.45], duck: [1.6, 1.4], egg: [1.4, 1.5], octopus: [2.06, 1.36], wheel: [2.18, 0.7], ring: [2.08, 0.88], wedge: [2, 0.8],
};
export const boxOf = (mould: MouldId): Box => BOX[mould] ?? [2, 1.4];
/** The part of the picture that a jelly may fill, and no more than so many metres. */
const FILL = { wide: 2 / 3, high: 0.46, most: 5.6 } as const;

export function sizeOf(mould: MouldId, half: Spot): number {
  const [wide, high] = boxOf(mould);
  return Math.min(Math.min(FILL.most, FILL.wide * 2 * half.x) / wide, (FILL.high * 2 * Math.min(half.y, 1.35 * half.x)) / high);
}

/** Shapes that hang there at first, and those that join them later. */
const PLAIN: readonly MouldId[] = ["cube", "pudding", "heart", "bear", "duck", "star", "egg", "bunny"], LATE: readonly MouldId[] = ["octopus", "wheel", "ring", "wedge"];
/** All of them clear, so that one sees the honey. The first one of a run has no colour at all. */
const FLAVOURS = ["rose", "mint", "lilac", "sea", "smoke", "glass"];

/** What is in the last one of each set, so that one sees that it is a gift. */
const GIFTS: readonly LiquidId[] = ["cherry", "raspberry"];

/** How many jellies are left to keep, from this one on, until a gift comes, and what is in it. */
export function giftAfter(number: number, { set }: Tuning): { readonly toGift: number; readonly gift: LiquidId } {
  return { toGift: set.length - 1 - ((number - 1) % set.length), gift: GIFTS[Math.floor((number - 1) / set.length) % GIFTS.length]! };
}

/** The shapes of a run, none twice in a row. */
function shapeOf(seed: number, number: number): MouldId {
  if (number === 1) return "dome";
  const round = Math.floor((number - 2) / PLAIN.length), list = random(seed, 11, round).shuffle(round ? [...PLAIN, ...LATE].filter((_, i, all) => (i + round) % all.length < PLAIN.length) : PLAIN);
  return list[(number - 2) % PLAIN.length]!;
}

/** How far out the line of a new jelly is after so much heat, in millimetres. */
function lineAt(heat: number, { line: { first, hot, last }, heat: { full } }: Tuning): number {
  return heat < full ? first + ((hot - first) * heat) / full : last + (hot - last) * Math.exp((full - heat) / full);
}

/** The jelly with this number in a run, counted from 1, that has so much heat by now. In the first run of all the line is farther out at first. */
export function levelOf(number: number, seed: number, half: Spot, grip: number, heat: number, tuning: Tuning, isFirst = false): Level {
  const { set } = tuning, dice: Random = random(seed, 5, number), place = (number - 1) % set.length, round = Math.floor((number - 1) / set.length), isGift = place === set.length - 1;
  const mould = shapeOf(seed, number);
  // One new thing in each set: at first only shapes, then faster, then they lean, then they swing.
  const grows = (from: number) => (isGift ? 0 : Math.min(1, Math.max(0, (round - from + 0.25 * (place + 1)) / 3)));
  const side = dice.chance(0.5) ? 1 : -1;
  return {
    order: {
      mould, flavour: number === 1 || isGift ? "glass" : dice.pick(FLAVOURS), liquid: isGift ? GIFTS[round % GIFTS.length]! : "honey", size: sizeOf(mould, half),
      turn: side * (0.07 + 0.13 * grows(1)), lean: side * 0.45 * grows(2), swing: 0.7 * grows(3), beat: 0.22 + 0.16 * grows(4),
    },
    need: grip * lineAt(heat, tuning) * set[place]! * ((isFirst && LESSON[number - 1]) || 1),
    times: isGift ? 2 : 1,
  };
}
