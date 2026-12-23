/**
 * Everything that the page says about a cut or a run, without a page. Each text says what to do next, or how much was missing,
 * and none only judges. See docs/page.md for the list of all of them.
 */
import type { MouldId } from "../../core/types.ts";
import type { Best, Tally } from "../rules/records.ts";
import { TUNING } from "../rules/tuning.ts";

/** Tenths of a millimetre, and hundredths where it gets exciting. Nothing that is there is told as nothing. */
export const inMillimetres = (skin: number): string => (skin < 0.995 ? Math.max(0.01, skin).toFixed(2) : skin.toFixed(1));

export const number = (value: number): string => Math.round(value).toLocaleString("en").replaceAll(",", "\u2009");

/** What people call a shape. */
export const nameOf = (mould: MouldId): string => (mould === "ring" ? "crown" : mould);

/** What to do with the jelly that hangs there before a run, and what comes after it if that is new. Nothing for somebody who knows. */
export function begin({ isFirst, isNew, isTitle, isFinger, coming }: { readonly isFirst: boolean; readonly isNew: boolean; readonly isTitle: boolean; readonly isFinger: boolean; readonly coming: MouldId | null }): string {
  if (isFirst || (isTitle && isNew && !coming)) return isFinger ? "Swipe off a slice" : "Press and drag to cut off a slice";
  if (coming) return `Cut it, then comes the ${nameOf(coming)}`;
  return isNew ? "Cut it to play again" : "";
}

/** The number at a thin place: what stands above it, how many millimetres it says, and what stands below. */
export interface Say {
  readonly above: string;
  readonly millimetres: number;
  readonly below: string;
  /** Whether it is about the ring around the pot. */
  readonly isRing?: boolean;
}

/** Millimetres. There is hardly more jelly than this over the honey anywhere but in a corner, so any slice will do. */
const THICK = 9;
/** Runs after which one knows the game, and after how many times in a row the same thing counts as not understood. */
const KNOWS = 3, AGAIN = 2;
/** So often a newcomer is told what a good cut is for, and what the ring around the pot. */
const TOLD = 2;
/** How far that is closed when it is told. */
const HALF = 0.5;
/** The part of the record from which one wants to know how much was missing. */
const CLOSE = 0.8;
/** How far the ring has to be closed for one or two more cuts to close it, and up to how many millimetres a burst was a near miss. */
const RING = { one: 0.9, two: 0.75 } as const, MISS = 1.5;

/** What there is to win or to lose now: records that fall if the jelly at hand is kept. Null if there are none. */
export function stakes({ score, pot, skin }: { readonly score: number; readonly pot: number; readonly skin: number }, best: Best): string | null {
  if (best.score && score <= best.score && score + pot > best.score) return "a new best if you keep it";
  return best.skin !== null && skin < best.skin ? "your thinnest if you keep it" : null;
}

/** What one reads after a run. */
export interface Ending {
  /** What was reached, or else the nearest thing to go for. */
  readonly goal: string;
  readonly isBest: boolean;
  /** How to cut better than the last time, and what that is good for. */
  readonly how: readonly [string, string];
}

/** The nearest thing to go for, however far away the best run was. */
function nearest({ score, lost, ring, toGift, gift }: Tally, best: number): string {
  if (best && score >= CLOSE * best) return score === best ? "Exactly your best" : `${number(best - score)} short of your best`;
  if (ring >= RING.two) return ring >= RING.one ? "One more thin side closes the ring" : "Two more thin sides close the ring";
  const honey = `${gift === "cherry" ? "red" : "blue"} honey`;
  if (toGift) return `${toGift === 1 ? "One more jelly" : "Two more jellies"}, then ${honey} ×2`;
  return lost ? `Keep would have saved the ${honey}` : `Keep the ${honey} after one good cut`;
}

/**
 * How much is explained. Somebody new reads whole sentences. Later a word is enough, and when the same thing goes wrong again
 * the sentences come back.
 */
export class Help {
  private thick = 0;
  private good = 0;
  private rings = 0;
  /** Runs in a row at the end of which more was spilled than kept. */
  private spilled = 0;

  /** `runs` is how many were played to the end so far. */
  constructor(private readonly runs: () => number) {}

  get isNew(): boolean {
    return this.runs() < KNOWS;
  }
  private get isStuck(): boolean {
    return this.isNew || this.thick >= AGAIN;
  }

  /** After a cut that counts. `word` is what the rules call its skin, and `ring` how far the ring is closed. */
  counts(skin: number, word: string | null, ring = 0): Say {
    this.thick = 0;
    this.good++;
    if (ring >= HALF && ring < 1 && this.rings < TOLD) {
      this.rings++;
      return { above: "", millimetres: skin, below: `cut every side thin: pot ×${TUNING.prize}`, isRing: true };
    }
    return { above: "", millimetres: skin, below: word ?? (this.isNew && this.good <= TOLD ? "thinner pays more" : "") };
  }

  /** After one outside of the line: how much nearer to the honey it has to be. */
  tooThick(skin: number, need: number): Say {
    this.thick++;
    return { above: "cut", millimetres: skin - need, below: this.isStuck ? "closer to the honey" : "closer" };
  }

  /** What to do as long as nothing can be kept. */
  order(need: number): string {
    return need > THICK ? "Cut off a slice" : this.isStuck ? "Cut inside the dashed line" : "Cut inside the line";
  }

  /** After a run, which had to beat the best one before it. */
  end(tally: Tally, { score: best }: Pick<Best, "score">): Ending {
    const { score, lost, deep, farther, pays } = tally, isBest = best > 0 && score > best, away = (skin: number) => `${inMillimetres(skin)} mm farther ${this.isNew ? "from the honey" : "out"}`;
    this.thick = 0;
    this.spilled = lost > score ? this.spilled + 1 : 0;
    // What a good hand could have done there. Where it went far too deep, that is no use to anybody.
    const how = deep < MISS ? ([away(farther), `pays ${number(pays)}`] as const) : ([away(deep), "next time"] as const);
    if (isBest) return { goal: `New best, ${number(score - best)} above the old one`, isBest, how };
    if (best && score + lost > best) return { goal: "Keep would have made it a new best", isBest, how };
    return { goal: lost && (this.isNew || this.spilled >= AGAIN) ? `Keep would have saved ${number(lost)} points` : nearest(tally, best), isBest, how };
  }
}
