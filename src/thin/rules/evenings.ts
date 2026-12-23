/**
 * Lets people made of code come back run after run, each with their own records: `node src/thin/rules/evenings.ts [people]
 * [phone|computer] [beginner|average|good]`. Prints how many of their first, tenth and twentieth runs end with something new,
 * and what they have seen by then.
 */
import { evenings, mean } from "./crowd.ts";
import { SHAPES } from "./levels.ts";
import { HANDS, NERVES, type Skill } from "./players.ts";
import type { Picture, Report } from "./runs.ts";
import { TUNING } from "./tuning.ts";

/** Whether a run has beaten the score, the skin or the pot of all before it. */
export const isRecord = (runs: readonly Report[], n: number): boolean => {
  const now = runs[n]!, before = runs.slice(0, n);
  return now.kept > 0 && before.every((one) => one.score < now.score) || now.skin !== null && before.every(({ skin }) => skin === null || skin > now.skin!) || now.pot > 0 && before.every(({ pot }) => pot < now.pot);
};

if (process.argv[1] === import.meta.filename) {
  const [count = "80", picture = "phone", skill = "average"] = process.argv.slice(2) as [string?, Picture?, Skill?], RUNS = 30, people = Number(count), SET = TUNING.set.length;
  const all = await evenings({ hand: HANDS[picture === "phone" ? "thumb" : "mouse"][skill], nerve: { ...NERVES.reader, cuts: skill === "beginner" ? 3 : 5 }, picture, runs: RUNS }, people), part = (is: (runs: Report[]) => boolean) => `${((100 * all.filter(is).length) / people).toFixed(0)}%`.padStart(9);
  const what = (runs: readonly Report[], n: number, kind: string) => runs[n]!.news.some((news) => news.what === kind), known = (runs: readonly Report[], n: number, kinds: readonly string[]) => new Set(runs.slice(0, n + 1).flatMap(({ news }) => news.filter((one) => kinds.includes(one.what)).map(({ mould }) => mould))).size;
  console.log(`${people} people, ${picture}, ${skill}: a run has ${mean(all.flat().map(({ number }) => number)).toFixed(1)} jellies and lasts ${mean(all.flat().map(({ lasts }) => lasts)).toFixed(0)} s, ${mean(all.flat().map(({ score }) => score)).toFixed(0)} points`);
  const reach = (jelly: number) => `${((100 * all.flat().filter(({ number }) => number >= jelly).length) / (people * RUNS)).toFixed(0)}%`;
  console.log(`of all runs meet a gift ${reach(SET)}, a jelly that swings ${reach(SET + 1)}, a second gift ${reach(2 * SET)}, a peel ${((100 * all.flat().filter(({ jellies }) => jellies.some(({ peeled }) => peeled)).length) / (people * RUNS)).toFixed(0)}%`);
  console.log("run   best, thinnest or largest pot   something new about a shape   either   first time kept   peeled   thinnest   largest   shapes kept, and peeled, by then");
  for (const run of [1, 2, 3, 5, 10, 15, 20, 30]) {
    const n = run - 1;
    console.log(`${String(run).padStart(3)} ${part((runs) => isRecord(runs, n)).padStart(20)} ${part((runs) => runs[n]!.news.length > 0).padStart(30)} ${part((runs) => isRecord(runs, n) || runs[n]!.news.length > 0).padStart(18)} ${(["first", "peeled", "skin", "pot"] as const).map((kind) => part((runs) => what(runs, n, kind))).join("  ")} ${mean(all.map((runs) => known(runs, n, ["first", "peeled"]))).toFixed(1).padStart(16)} ${mean(all.map((runs) => known(runs, n, ["peeled"]))).toFixed(1).padStart(6)} of ${SHAPES.length}`);
  }
}
