/**
 * Plays runs with players made of code: `node src/thin/rules/tune.ts [runs] [phone|computer]`. Prints what a designer wants
 * to know: how long runs are, what nerve is worth, and whether any trick beats honest play.
 */
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { createPlayer, createScribbler, HANDS, NERVES, type Hand, type Nerve, type Skill } from "./players.ts";
import { random } from "./random.ts";
import { PICTURES, playRun, type Picture, type Report } from "./runs.ts";
import { TUNING, type Tuning } from "./tuning.ts";

export interface Job {
  readonly hand: Hand;
  readonly nerve: Nerve | "scribbles";
  readonly picture: Picture;
  readonly tuning?: Tuning;
  readonly first?: boolean;
  readonly seeds: readonly number[];
}

const play = ({ hand, nerve, picture, tuning, first, seeds }: Job): Report[] =>
  seeds.map((seed) => {
    const dice = random(seed, 7), player = nerve === "scribbles" ? createScribbler(dice) : createPlayer(hand, nerve, PICTURES[picture].pixels, dice);
    return playRun(player, seed, picture, { ...(tuning && { tuning }), ...(first && { keep: { read: () => null, write() {} } }) });
  });

/** On a few threads, because others work on the same machine. */
export async function many(jobs: readonly Omit<Job, "seeds">[], runs: number): Promise<Report[][]> {
  const PART = 25, parts = jobs.flatMap((job, of) => Array.from({ length: Math.ceil(runs / PART) }, (_, i) => ({ of, job: { ...job, seeds: Array.from({ length: PART }, (_, k) => 1000 + i * PART + k) } })));
  const done: Report[][] = jobs.map(() => []), threads = Math.min(4, availableParallelism());
  let next = 0;
  await Promise.all(
    Array.from({ length: threads }, async () => {
      const worker = new Worker(new URL(import.meta.url));
      for (let i = next++; i < parts.length; i = next++) {
        const { of, job } = parts[i]!;
        const reports = await new Promise<Report[]>((resolve, reject) => {
          worker.once("message", (answer) => (worker.off("error", reject), resolve(answer)));
          worker.once("error", reject);
          worker.postMessage(job);
        });
        done[of]!.push(...reports);
      }
      await worker.terminate();
    }),
  );
  return done;
}

export const sorted = (list: readonly number[]) => [...list].sort((a, b) => a - b);
export const at = (list: readonly number[], share: number): number => sorted(list)[Math.min(list.length - 1, Math.floor(share * list.length))] ?? NaN;
export const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const three = (list: readonly number[], digits = 0) => [0.1, 0.5, 0.9].map((share) => at(list, share).toFixed(digits)).join(" / ");

export function describe(name: string, reports: readonly Report[]): string {
  const jellies = reports.flatMap(({ jellies }) => jellies), deep = reports.map(({ deep }) => deep);
  return [
    name.padEnd(20), `s ${three(reports.map(({ lasts }) => lasts)).padEnd(15)}`, `score ${three(reports.map(({ score }) => score)).padEnd(21)}`, `mean ${mean(reports.map(({ score }) => score)).toFixed(0).padStart(6)}`,
    `kept ${three(reports.map(({ kept }) => kept)).padEnd(12)}`, `cuts/jelly ${mean(jellies.map(({ cuts }) => cuts)).toFixed(1)}`, `skin ${three(reports.flatMap(({ skins }) => skins), 1).padEnd(15)}`,
    `wasted ${((100 * mean(reports.map(({ wasted }) => wasted))) / mean(reports.map(({ cuts }) => cuts))).toFixed(0)}%`, `deep ${three(deep, 2)}`, `<1.5 ${((100 * deep.filter((mm) => mm < 1.5).length) / deep.length).toFixed(0)}%`,
    `peeled ${((100 * jellies.filter(({ peeled }) => peeled).length) / Math.max(1, jellies.length)).toFixed(1)}%`, `lost ${at(reports.map(({ lost }) => lost), 0.5)}`, `one kept before the first burst ${((100 * reports.filter(({ cleanStart }) => cleanStart).length) / reports.length).toFixed(0)}%`, reports.some(({ over }) => !over) ? `NO END ${reports.filter(({ over }) => !over).length}` : "",
  ].join("  ");
}

if (!isMainThread) parentPort!.on("message", (job: Job) => parentPort!.postMessage(play(job)));
else if (process.argv[1] === import.meta.filename) {
  const [count = "200", picture = "phone"] = process.argv.slice(2) as [string?, Picture?], runs = Number(count), hands = HANDS[picture === "phone" ? "thumb" : "mouse"];
  const jobs = (Object.keys(hands) as Skill[]).flatMap((skill) => Object.entries(NERVES).map(([nerve, how]) => ({ name: `${skill} ${nerve}`, hand: hands[skill], nerve: how as Nerve, picture, tuning: TUNING })));
  const began = Date.now(), all = await many([...jobs, { hand: hands.average, nerve: "scribbles", picture }], runs);
  [...jobs.map(({ name }) => name), "scribbler"].forEach((name, i) => console.log(describe(name, all[i]!)));
  console.log(`${((Date.now() - began) / 1000).toFixed(0)} s`);
}
