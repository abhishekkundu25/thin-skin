/** Lets players made of code play many runs on a few threads, for tuning and for tests. */
import { availableParallelism } from "node:os";
import { parentPort, Worker, workerData } from "node:worker_threads";
import { createPlayer, createScribbler, type Hand, type Nerve } from "./players.ts";
import { random } from "./random.ts";
import type { Keep } from "./records.ts";
import { PICTURES, playRun, type Picture, type Report } from "./runs.ts";
import type { Tuning } from "./tuning.ts";

export interface Job {
  readonly hand: Hand;
  readonly nerve: Nerve | "scribbles";
  readonly picture: Picture;
  readonly tuning?: Tuning;
  /** As somebody who has never played. */
  readonly first?: boolean;
  /** Seconds after which a run is broken off. */
  readonly longest?: number;
}
type Part = Job & { readonly seeds: readonly number[] };

const play = ({ hand, nerve, picture, tuning, first, longest, seeds }: Part): Report[] =>
  seeds.map((seed) => {
    const dice = random(seed, 7), player = nerve === "scribbles" ? createScribbler(dice) : createPlayer(hand, nerve, PICTURES[picture].pixels, dice);
    return playRun(player, seed, picture, { ...(tuning && { tuning }), ...(longest && { longest }), ...(first && { keep: { read: () => null, write() {} } }) });
  });

/** The same people run after run, each with a memory of their own. */
export interface Evenings extends Omit<Job, "first" | "longest"> {
  readonly runs: number;
}
const playOn = ({ hand, nerve, picture, tuning, runs, seeds }: Evenings & { readonly seeds: readonly number[] }): Report[][] =>
  seeds.map((person) => {
    let kept: string | null = null;
    const keep: Keep = { read: () => kept, write: (text) => void (kept = text) };
    return Array.from({ length: runs }, (_, run) => {
      const seed = 1000 * person + run;
      return playRun(createPlayer(hand, nerve as Nerve, PICTURES[picture].pixels, random(seed, 7)), seed, picture, { keep, ...(tuning && { tuning }) });
    });
  });

const PART = 20, THREADS = Math.min(4, availableParallelism());

/** Does each piece of work on one of a few threads, and returns what came of them in the same order. */
async function spread<T>(parts: readonly object[]): Promise<T[]> {
  const done: T[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: THREADS }, async () => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { plays: true } });
      for (let i = next++; i < parts.length; i = next++) {
        done[i] = await new Promise<T>((resolve, reject) => {
          worker.once("message", (answer) => (worker.off("error", reject), resolve(answer)));
          worker.once("error", reject);
          worker.postMessage(parts[i]);
        });
      }
      await worker.terminate();
    }),
  );
  return done;
}

/** The reports of so many runs for each job. The same job gives the same ones again. */
export async function many(jobs: readonly Job[], runs: number): Promise<Report[][]> {
  const parts = jobs.flatMap((job, of) => Array.from({ length: Math.ceil(runs / PART) }, (_, i) => ({ of, ...job, seeds: Array.from({ length: Math.min(PART, runs - i * PART) }, (_, k) => 1000 + i * PART + k) })));
  const done = await spread<Report[]>(parts);
  return jobs.map((_, of) => done.filter((_, i) => parts[i]!.of === of).flat());
}

/** The reports of so many people, of each one after the other. */
export const evenings = async (job: Evenings, people: number): Promise<Report[][]> => (await spread<Report[][]>(Array.from({ length: people }, (_, person) => ({ ...job, seeds: [person + 1] })))).flat();

export const sorted = (list: readonly number[]) => [...list].sort((a, b) => a - b);
export const at = (list: readonly number[], share: number): number => sorted(list)[Math.min(list.length - 1, Math.floor(share * list.length))] ?? NaN;
export const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

if (workerData?.plays) parentPort!.on("message", (part: Part | (Evenings & { seeds: number[] })) => parentPort!.postMessage("runs" in part ? playOn(part) : play(part)));
