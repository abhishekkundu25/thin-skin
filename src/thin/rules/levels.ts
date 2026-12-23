/** Which jelly comes when, and how near to the honey one has to get. */
import type { MouldId } from "../../core/types.ts";
import type { LiquidId, Order, Spot } from "../contract.ts";
import { random, type Random } from "./random.ts";
import { LESSON, MOVES, type Tuning } from "./tuning.ts";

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

/** Shapes that hang there from the first run on, and those that join them later, one with each run. */
const PLAIN: readonly MouldId[] = ["dome", "cube", "pudding", "heart", "bear", "duck", "star", "egg", "bunny"], LATE: readonly MouldId[] = ["octopus", "wheel", "ring", "wedge"];
/** All that there are, in the order in which one meets them. */
export const SHAPES: readonly MouldId[] = [...PLAIN, ...LATE];
/** Runs after which any of them can come first. Until then it is the dome, by which one learns. */
const OPENS = 3;
/** All of them clear, so that one sees the honey. The first one of a run has no colour at all. */
const FLAVOURS = ["rose", "mint", "lilac", "sea", "smoke", "glass"];

/** What is in the last one of each set, so that one sees that it is a gift. */
const GIFTS: readonly LiquidId[] = ["cherry", "raspberry"];

/** How many jellies are left to keep, from this one on, until a gift comes, and what is in it. */
export function giftAfter(number: number, { set }: Tuning): { readonly toGift: number; readonly gift: LiquidId } {
  return { toGift: set.length - 1 - ((number - 1) % set.length), gift: GIFTS[Math.floor((number - 1) / set.length) % GIFTS.length]! };
}

/** The shape that is new for somebody who has played so many runs, or null. It comes as the second jelly. */
export const newIn = (runs: number): MouldId | null => LATE[runs - 1] ?? null;

/** All shapes that somebody knows, in the order in which they come. `round` counts how often all of them were there already. */
function shapesOf(seed: number, round: number, runs: number): readonly MouldId[] {
  const list = random(seed, 11, round).shuffle([...PLAIN, ...LATE.slice(0, runs)]), begin: readonly (MouldId | null)[] = [runs < OPENS ? "dome" : null, newIn(runs)];
  if (round === 0) {
    // Whoever has to come at a certain place changes places with the one that would have been there.
    begin.forEach((mould, i) => mould && ([list[list.indexOf(mould)], list[i]] = [list[i]!, mould]));
  } else if (list[0] === shapesOf(seed, round - 1, runs).at(-1)) list.push(list.shift()!);
  return list;
}

/** The shape of the jelly with this number in a run. Each comes once before any comes again, and none twice in a row. */
export function shapeOf(seed: number, number: number, runs: number): MouldId {
  const { length } = shapesOf(seed, 0, runs);
  return shapesOf(seed, Math.floor((number - 1) / length), runs)[(number - 1) % length]!;
}

/** How far out the line of a new jelly is after so much heat, in millimetres. */
function lineAt(heat: number, { line: { first, hot, last }, heat: { full } }: Tuning): number {
  return heat < full ? first + ((hot - first) * heat) / full : last + (hot - last) * Math.exp((full - heat) / full);
}

/** Whoever plays the run of a day gets all shapes, as if they had played for ever. */
const ALL = Infinity;

/**
 * The jelly with this number in a run, counted from 1, that has so much heat by now, for somebody who has played so many `runs`.
 * That of a day is the same for everybody, but for the line on the first jellies that somebody ever sees.
 */
export function levelOf(number: number, seed: number, half: Spot, grip: number, heat: number, tuning: Tuning, runs: number, isDaily = false): Level {
  const { set } = tuning, dice: Random = random(seed, 5, number), place = (number - 1) % set.length, round = Math.floor((number - 1) / set.length), isGift = place === set.length - 1;
  const mould = shapeOf(seed, number, isDaily ? ALL : runs);
  // One new thing in each set: at first only shapes, then they swing, then turn faster, then lean, and then swing faster.
  const grows = (from: number, [still, first, most]: readonly [number, number, number]) => (isGift || round < from ? still : first + (most - first) * Math.min(1, (round - from + 0.25 * place) / 3));
  const side = dice.chance(0.5) ? 1 : -1, { swing, turn, lean, beat } = MOVES;
  return {
    order: {
      mould, flavour: number === 1 || isGift ? "glass" : dice.pick(FLAVOURS), liquid: isGift ? GIFTS[round % GIFTS.length]! : "honey", size: sizeOf(mould, half),
      swing: grows(1, swing), turn: side * grows(2, turn), lean: side * grows(3, lean), beat: grows(4, beat),
    },
    need: grip * lineAt(heat, tuning) * set[place]! * ((runs === 0 && LESSON[number - 1]) || 1),
    times: isGift ? 2 : 1,
  };
}
