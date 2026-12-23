import { LIQUIDS, type Flavour } from "./flavours";

type Rgb = readonly [number, number, number];

/** What a metre of it takes from light, and what it throws back. */
export interface Seen {
  readonly absorb: Rgb;
  readonly scatter: Rgb;
}

/** A metre of jelly takes no more than this from any colour, so that one sees the honey through any flavour. */
const PALEST = 0.60, MILKIEST = 0.06;
/** Honey in a jelly of the usual size is about two metres thick, and still has to let light through. */
const HONEY = { absorb: 0.50, scatter: 0.40 } as const;

const scaled = (dye: Rgb, much: number): Rgb => [dye[0] * much, dye[1] * much, dye[2] * much];

/** How a flavour or a liquid shows when one has to look through it. */
export function seenThrough(medium: Flavour): Seen {
  const { absorb, scatter } = medium;
  if (LIQUIDS.includes(medium)) return { absorb: scaled(absorb, HONEY.absorb), scatter: scaled(scatter, HONEY.scatter) };
  return { absorb: scaled(absorb, Math.min(1, PALEST / Math.max(...absorb))), scatter: scaled(scatter, Math.min(1, MILKIEST / Math.max(...scatter))) };
}
