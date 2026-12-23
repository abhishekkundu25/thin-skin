import type { LiquidId } from "../contract.ts";

/** What stays after a run. The page gives a place to keep it, such as the storage of the browser. */
export interface Keep {
  read(): string | null;
  write(text: string): void;
}

export interface Best {
  readonly score: number;
  /** The thinnest skin of a jelly that was kept, in millimetres. Null before there is one. */
  readonly skin: number | null;
  /** The largest pot that was kept. */
  readonly pot: number;
}

/** What a run was. */
export interface Tally extends Best {
  readonly cuts: number;
  readonly kept: number;
  /** The pot that was lost at its end, and by how many millimetres. */
  readonly lost: number;
  readonly deep: number;
  /** How much farther out the last cut would have been a good one, and what it would have paid then. */
  readonly farther: number;
  readonly pays: number;
  /** How far the ring was closed at its end, how many jellies were left to keep until the next gift, and what is in that. */
  readonly ring: number;
  readonly toGift: number;
  readonly gift: LiquidId;
}

export interface Records {
  /** Runs that were played to the end. */
  readonly runs: number;
  readonly best: Best;
  add(tally: Tally): void;
}

const count = (value: unknown): number => (typeof value === "number" && value > 0 && Number.isFinite(value) ? value : 0);

export function createRecords(keep?: Keep): Records {
  let runs = 0, best: Best = { score: 0, skin: null, pot: 0 };
  try {
    // Nobody can trust what a storage gives back, so anything odd in it counts as nothing.
    const found = JSON.parse(keep?.read() ?? "{}") as Partial<Record<"runs" | "score" | "skin" | "pot", unknown>> | null;
    runs = count(found?.runs);
    best = { score: count(found?.score), skin: count(found?.skin) || null, pot: count(found?.pot) };
  } catch {
    // As if nobody had played.
  }
  return {
    get runs() {
      return runs;
    },
    get best() {
      return best;
    },
    add({ score, skin, pot }) {
      runs++;
      best = { score: Math.max(best.score, score), skin: skin === null ? best.skin : Math.min(best.skin ?? Infinity, skin), pot: Math.max(best.pot, pot) };
      keep?.write(JSON.stringify({ runs, ...best }));
    },
  };
}
