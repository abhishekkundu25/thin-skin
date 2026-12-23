import type { MouldId } from "../../core/types.ts";
import type { LiquidId } from "../contract.ts";
import { SHAPES } from "./levels.ts";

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

/** The best that was done with one shape. */
export interface ShapeBest {
  readonly skin: number;
  readonly pot: number;
  /** Whether it was ever peeled. */
  readonly peeled: boolean;
}

/** Something that was done with a shape for the first time, or better than ever. `value` is how thin it was, or what it was worth. */
export interface News {
  readonly mould: MouldId;
  readonly what: "first" | "peeled" | "skin" | "pot";
  readonly value: number;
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
  readonly news: readonly News[];
}

export interface Records {
  /** Runs that were played to the end. */
  readonly runs: number;
  readonly best: Best;
  /** Each shape that was ever kept. */
  readonly shapes: Readonly<Partial<Record<MouldId, ShapeBest>>>;
  add(tally: Tally): void;
  /** A jelly was kept. Returns the best news about its shape, if there are any. */
  keep(mould: MouldId, now: ShapeBest): News | null;
}

const count = (value: unknown): number => (typeof value === "number" && value > 0 && Number.isFinite(value) ? value : 0);

export function createRecords(keep?: Keep): Records {
  let runs = 0, best: Best = { score: 0, skin: null, pot: 0 }, shapes: Records["shapes"] = {};
  try {
    // Nobody can trust what a storage gives back, so anything odd in it counts as nothing.
    const found = JSON.parse(keep?.read() ?? "{}") as (Partial<Record<"runs" | "score" | "skin" | "pot", unknown>> & { shapes?: Record<string, Partial<Record<keyof ShapeBest, unknown>> | null> }) | null;
    runs = count(found?.runs);
    best = { score: count(found?.score), skin: count(found?.skin) || null, pot: count(found?.pot) };
    shapes = Object.fromEntries(SHAPES.flatMap((mould) => {
      const one = found?.shapes?.[mould], skin = count(one?.skin);
      return skin ? [[mould, { skin, pot: count(one?.pot), peeled: one?.peeled === true }]] : [];
    }));
  } catch {
    // As if nobody had played.
  }
  const write = () => keep?.write(JSON.stringify({ runs, ...best, shapes }));
  return {
    get runs() {
      return runs;
    },
    get best() {
      return best;
    },
    get shapes() {
      return shapes;
    },
    add({ score, skin, pot }) {
      runs++;
      best = { score: Math.max(best.score, score), skin: skin === null ? best.skin : Math.min(best.skin ?? Infinity, skin), pot: Math.max(best.pot, pot) };
      write();
    },
    keep(mould, { skin, pot, peeled }) {
      const was = shapes[mould];
      shapes = { ...shapes, [mould]: { skin: Math.min(was?.skin ?? Infinity, skin), pot: Math.max(was?.pot ?? 0, pot), peeled: peeled || was?.peeled === true } };
      write();
      if (peeled && !was?.peeled) return { mould, what: "peeled", value: skin };
      if (!was) return { mould, what: "first", value: skin };
      if (skin < was.skin) return { mould, what: "skin", value: skin };
      return pot > was.pot ? { mould, what: "pot", value: pot } : null;
    },
  };
}
