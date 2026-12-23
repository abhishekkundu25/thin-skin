/**
 * Everything that the page says about a cut or a run, without a page. Each text says what to do next, or how much was missing,
 * and none only judges. See docs/page.md for the list of all of them.
 */
import type { MouldId } from "../../core/types.ts";
import { SHAPES } from "../rules/levels.ts";
import type { Best, News, Records, Tally } from "../rules/records.ts";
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

/** What to do when a stroke through the jelly has cut nothing. Who knows the game has taken it back on purpose if it was not through. */
export const missed = (why: "slow" | "short", isNew: boolean): string => (why === "slow" ? "Swipe faster" : isNew ? "Swipe right through" : "");

/** The number at a thin place: what stands above it, how many millimetres it says, and what stands below. */
export interface Say {
  readonly above: string;
  readonly millimetres: number;
  readonly below: string;
  /** Whether it is about the ring around the pot. */
  readonly isRing?: boolean;
}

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

/** What hangs there while a run is on: its points, the pot and the thinnest skin of the jelly at hand, and what it had to beat. */
export interface Stakes {
  readonly score: number;
  readonly pot: number;
  readonly skin: number;
  readonly mould: MouldId;
  /** The thinnest of all that was kept in this run, which counts as well. */
  readonly thinnest: number;
  /** The best of the day, or null if it is not the run of a day. */
  readonly today: number | null;
}

/** Whether keeping it lifts the points over something that was not beaten yet. */
const passes = ({ score, pot }: Stakes, best: number | null): boolean => !!best && score <= best && score + pot > best;

/** What there is to win or to lose now: records that fall if the jelly at hand is kept. Null if there are none. */
export function stakes(now: Stakes, { best, shapes }: Pick<Records, "best" | "shapes">): string | null {
  const { skin, mould, thinnest, today } = now;
  if (passes(now, best.score)) return "a new best if you keep it";
  if (passes(now, today)) return "your best today if you keep it";
  if (best.skin !== null && skin < Math.min(best.skin, thinnest)) return "your thinnest if you keep it";
  return skin < (shapes[mould]?.skin ?? 0) ? `your thinnest ${nameOf(mould)} if you keep it` : null;
}

/** What stands below the word when a jelly is peeled. `first` is its shape, if that was never peeled before. */
export const peeling = (first: MouldId | null): string => (first ? `Your first ${nameOf(first)}, and ×${TUNING.prize}` : `Thin all around pays ×${TUNING.prize}`);

/** What is new about a shape, in the moment in which it was kept. */
export function newsOf({ mould, what, value }: News): string {
  const name = nameOf(mould);
  if (what === "first") return `the ${name} is on your shelf`;
  if (what === "peeled") return `your first peeled ${name}`;
  return what === "skin" ? `your thinnest ${name}, ${inMillimetres(value)} mm` : `your best ${name}, ${number(value)}`;
}

/** The best of what was new in a run, when that is over. Null if there was nothing. */
function newsAfter({ news }: Tally, shapes: Records["shapes"]): string | null {
  const known = Object.values(shapes), first = news.filter(({ what }) => what === "first"), best = (["peeled", "first", "skin", "pot"] as const).flatMap((what) => news.filter((one) => one.what === what))[0];
  if (!best) return null;
  const text = best.what === "first" && first.length > 1 ? `${first.length} new shapes on your shelf` : newsOf(best);
  const all = best.what === "first" ? known.length : best.what === "peeled" ? known.filter(({ peeled }) => peeled).length : 0;
  return `${text[0]!.toUpperCase()}${text.slice(1)}${all ? `, ${all} of ${SHAPES.length}` : ""}`;
}

/** What one reads after a run. */
export interface Ending {
  /** What was reached, or else the nearest thing to go for. */
  readonly goal: string;
  readonly isReached: boolean;
  /** How to cut better than the last time, and what that is good for. */
  readonly how: readonly [string, string];
}

/** The nearest thing to go for, however far away the best run was. */
function nearest({ lost, ring, toGift, gift }: Tally): string {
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

  /** `runs` is how many were played to the end so far, and `hasPeeled` whether any jelly was ever peeled. */
  constructor(private readonly runs: () => number, private readonly hasPeeled: () => boolean = () => false) {}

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
    if (ring >= HALF && ring < 1 && this.rings < TOLD && !this.hasPeeled()) {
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

  /** What to do as long as nothing can be kept. On the first jelly that somebody ever sees there is no line, and any slice will do. */
  order(isFirst: boolean): string {
    return isFirst ? "Cut off a slice" : this.isStuck ? "Cut inside the dashed line" : "Cut inside the line";
  }

  /**
   * After a run, which had to beat the best one before it. `shapes` are those that were kept by now, and `today` is the best of
   * the day before it, or null if it was not the run of a day.
   */
  end(tally: Tally, { score: best }: Pick<Best, "score">, shapes: Records["shapes"], today: number | null = null): Ending {
    const { score, lost, deep, farther, pays } = tally, away = (skin: number) => `${inMillimetres(skin)} mm farther ${this.isNew ? "from the honey" : "out"}`;
    this.thick = 0;
    this.spilled = lost > score ? this.spilled + 1 : 0;
    // What a good hand could have done there. Where it went far too deep, that is no use to anybody.
    const how = deep < MISS ? ([away(farther), `pays ${number(pays)}`] as const) : ([away(deep), "next time"] as const);
    const next = (goal: string): Ending => ({ goal, isReached: false, how }), keep = `Keep would have saved ${number(lost)} points`;
    if (best && score > best) return { goal: `New best, ${number(score - best)} above the old one`, isReached: true, how };
    if (best && score + lost > best) return next("Keep would have made it a new best");
    if (today) {
      if (score > today) return { goal: `Your best today, ${number(score - today)} above the last`, isReached: true, how };
      if (score + lost > today) return next("Keep would have made it your best today");
      if (score >= CLOSE * today) return next(`${number(today - score)} short of your best today`);
    } else if (today === 0 && score) return next("Send it: a friend gets the same jellies");
    if (best && score >= CLOSE * best) return next(score === best ? "1 point short of a new best" : `${number(best - score)} short of your best`);
    if (this.spilled >= AGAIN) return next(keep);
    const news = newsAfter(tally, shapes);
    if (news) return { goal: news, isReached: true, how };
    return next(lost && this.isNew ? keep : nearest(tally));
  }
}
