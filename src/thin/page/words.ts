/** What the page says, without a page. */
import type { Best, Tally } from "../rules/records.ts";

/** Tenths of a millimetre, and hundredths where it gets exciting. Nothing that is there is told as nothing. */
export const inMillimetres = (skin: number): string => (skin < 0.995 ? Math.max(0.01, skin).toFixed(2) : skin.toFixed(1));

export const number = (value: number): string => Math.round(value).toLocaleString("en").replaceAll(",", "\u2009");

/** The part of the record from which one wants to know how much was missing. */
const CLOSE = 0.5;

/** How far a run was from the best one, which it had to beat. */
export function verdict({ score, lost }: Pick<Tally, "score" | "lost">, { score: best }: Pick<Best, "score">): { readonly text: string; readonly isBest: boolean } {
  if (score > best) return { text: best ? "New best" : "", isBest: best > 0 };
  if (score + lost > best) return { text: "A new best was in the pot", isBest: false };
  if (score === best) return { text: best ? "Exactly your best" : "", isBest: false };
  return { text: score >= CLOSE * best ? `${number(best - score)} short of your best` : `Best ${number(best)}`, isBest: false };
}

/** What there is to win or to lose now: records that fall if the jelly at hand is kept. Null if there are none. */
export function stakes({ score, pot, skin }: { readonly score: number; readonly pot: number; readonly skin: number }, best: Best): string | null {
  if (best.score && score <= best.score && score + pot > best.score) return "a new best if you keep it";
  return best.skin !== null && skin < best.skin ? "your thinnest if you keep it" : null;
}

/** What went wrong, and what it cost. */
export const fate = ({ deep, lost }: Pick<Tally, "deep" | "lost">): readonly string[] => [`${inMillimetres(deep)} mm too deep`, ...(lost ? [`${number(lost)} spilled`] : [])];
