/**
 * Everything that the page says about a cut or a run, without a page. Each text says what to do next, or how much was missing,
 * and none only judges. See docs/page.md for the list of all of them.
 */
import type { Best, Tally } from "../rules/records.ts";
import { TUNING } from "../rules/tuning.ts";

/** Tenths of a millimetre, and hundredths where it gets exciting. Nothing that is there is told as nothing. */
export const inMillimetres = (skin: number): string => (skin < 0.995 ? Math.max(0.01, skin).toFixed(2) : skin.toFixed(1));

export const number = (value: number): string => Math.round(value).toLocaleString("en").replaceAll(",", "\u2009");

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
const CLOSE = 0.5;

/** What there is to win or to lose now: records that fall if the jelly at hand is kept. Null if there are none. */
export function stakes({ score, pot, skin }: { readonly score: number; readonly pot: number; readonly skin: number }, best: Best): string | null {
  if (best.score && score <= best.score && score + pot > best.score) return "a new best if you keep it";
  return best.skin !== null && skin < best.skin ? "your thinnest if you keep it" : null;
}

/** How far a run was from the best one, which it had to beat. */
export function verdict({ score, lost }: Pick<Tally, "score" | "lost">, { score: best }: Pick<Best, "score">): { readonly text: string; readonly isBest: boolean } {
  if (score > best) return { text: best ? "New best" : "", isBest: best > 0 };
  if (score + lost > best) return { text: "A new best was in the pot", isBest: false };
  if (score === best) return { text: best ? "Exactly your best" : "", isBest: false };
  return { text: score >= CLOSE * best ? `${number(best - score)} short of your best` : `Your best is ${number(best)}`, isBest: false };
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

  /** After a run: how to do it better, and what it cost. */
  end({ deep, lost, score }: Pick<Tally, "deep" | "lost" | "score">): readonly string[] {
    this.thick = 0;
    this.spilled = lost > score ? this.spilled + 1 : 0;
    const isLong = this.isNew || this.spilled >= AGAIN;
    return [
      this.isNew ? `Next time ${inMillimetres(deep)} mm farther from the honey` : `${inMillimetres(deep)} mm farther out next time`,
      ...(lost ? [isLong ? `Keep would have saved ${number(lost)} points` : `${number(lost)} points spilled`] : []),
    ];
  }
}
