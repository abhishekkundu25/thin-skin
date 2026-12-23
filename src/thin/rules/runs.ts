/** Plays a run without a page, and writes down what came of it. */
import type { GameEvent, Spot } from "../contract.ts";
import { createFlatBench } from "./flat.ts";
import type { Player, Table } from "./players.ts";
import type { Keep, Tally } from "./records.ts";
import { createRules, gripOf } from "./rules.ts";
import type { Tuning } from "./tuning.ts";

/** Pictures as the bench has them, how many pixels a metre of it has there, and whether one cuts with a finger. */
export const PICTURES = {
  computer: { half: { x: 7.18, y: 4.49 }, pixels: 89, isFinger: false },
  phone: { half: { x: 4.05, y: 8.77 }, pixels: 48, isFinger: true },
} as const satisfies Record<string, { readonly half: Spot; readonly pixels: number; readonly isFinger: boolean }>;
export type Picture = keyof typeof PICTURES;

export interface Report extends Tally {
  /** From when the first jelly came to the burst. */
  readonly lasts: number;
  /** The jelly at which it ended, counted from 1. */
  readonly number: number;
  /** Skins of all cuts that counted, and how many did not. */
  readonly skins: readonly number[];
  readonly wasted: number;
  /** Of each jelly that was kept: cuts that counted, its pot, and whether it was peeled. */
  readonly jellies: readonly { readonly cuts: number; readonly pot: number; readonly peeled: boolean; readonly seconds: number }[];
  /** Whether one was kept before anything burst. */
  readonly cleanStart: boolean;
  readonly over: boolean;
}

const FRAME = 1 / 60;
/** The memory of somebody who has played before. */
export const used: Keep = { read: () => JSON.stringify({ runs: 40, score: 1e9, skin: 0.001, pot: 1e9, last: [] }), write() {} };

export function playRun(player: Player, seed: number, picture: Picture, { tuning, keep = used, longest = 1200, bench = createFlatBench(PICTURES[picture].half) }: { tuning?: Tuning; keep?: Keep; longest?: number; bench?: Table } = {}): Report {
  const { half, pixels, isFinger } = PICTURES[picture], rules = createRules(keep, tuning);
  rules.start(seed, half, gripOf(pixels, isFinger));
  let heard: readonly GameEvent[] = [], lasts = 0, over = false, number = 0, wasted = 0, cuts = 0, came = 0, bursts = 0, cleanStart = false;
  const skins: number[] = [], jellies: Report["jellies"][number][] = [];
  while (!over && lasts < longest) {
    const { commands, events } = rules.step(FRAME, heard);
    for (const command of commands) bench.do(command);
    for (const event of events) {
      if (event.kind === "goal") [number, cuts, came] = [event.number, 0, lasts];
      else if (event.kind === "pot") {
        if (event.gain) skins.push(event.skin), cuts++;
        else wasted++;
      } else if (event.kind === "kept") {
        jellies.push({ cuts, pot: event.gain, peeled: event.peeled, seconds: lasts - came });
        if (!bursts) cleanStart = true;
      } else if (event.kind === "run" && event.phase === "over") over = true;
    }
    player.hear(events);
    if (player.play(bench, FRAME)) rules.keep();
    heard = bench.step(FRAME);
    bursts += heard.filter(({ kind }) => kind === "burst").length;
    lasts += FRAME;
  }
  return { ...rules.tally, lasts, number, skins, wasted, jellies, cleanStart, over };
}
