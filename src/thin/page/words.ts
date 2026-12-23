/** What the page says, without a page. */
import type { Best, Tally } from "../rules/records.ts";

/** Tenths of a millimetre, and hundredths where it gets exciting. Nothing that is there is told as nothing. */
export const inMillimetres = (skin: number): string => (skin < 0.995 ? Math.max(0.01, skin).toFixed(2) : skin.toFixed(1));

export const number = (value: number): string => Math.round(value).toLocaleString("en").replaceAll(",", "\u2009");

/** The part of the record from which one wants to know how much was missing. */
const CLOSE = 0.5;

/** How far a run was from the best one. `before` are the records that it had to beat. */
export function verdict({ score }: Pick<Tally, "score">, { score: best }: Pick<Best, "score">): { readonly text: string; readonly isBest: boolean } {
  if (score > best) return { text: best ? "New best" : "", isBest: best > 0 };
  if (score === best) return { text: best ? "Exactly your best" : "", isBest: false };
  return { text: score >= CLOSE * best ? `${number(best - score)} short of your best` : `Best ${number(best)}`, isBest: false };
}

/** What went wrong, and what it cost. */
export const fate = ({ deep, lost }: Pick<Tally, "deep" | "lost">): readonly string[] => [`${inMillimetres(deep)} mm too deep`, ...(lost ? [`${number(lost)} spilled`] : [])];
