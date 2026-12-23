/**
 * Plays runs with players made of code: `node src/thin/rules/tune.ts [runs] [phone|computer]`. Prints what a designer wants
 * to know: how long runs are, what nerve is worth, and whether any trick beats honest play.
 */
import { at, many, mean } from "./crowd.ts";
import { HANDS, NERVES, type Nerve, type Skill } from "./players.ts";
import type { Picture, Report } from "./runs.ts";

const three = (list: readonly number[], digits = 0) => [0.1, 0.5, 0.9].map((share) => at(list, share).toFixed(digits)).join(" / ");

export function describe(name: string, reports: readonly Report[]): string {
  const jellies = reports.flatMap(({ jellies }) => jellies), deep = reports.map(({ deep }) => deep), part = (some: readonly unknown[], all: readonly unknown[]) => `${((100 * some.length) / Math.max(1, all.length)).toFixed(0)}%`;
  return [
    name.padEnd(20), `s ${three(reports.map(({ lasts }) => lasts)).padEnd(15)}`, `score ${three(reports.map(({ score }) => score)).padEnd(21)}`, `mean ${mean(reports.map(({ score }) => score)).toFixed(0).padStart(6)}`,
    `kept ${three(reports.map(({ kept }) => kept)).padEnd(12)}`, `cuts/jelly ${mean(jellies.map(({ cuts }) => cuts)).toFixed(1)}`, `skin ${three(reports.flatMap(({ skins }) => skins), 1).padEnd(15)}`,
    `wasted ${((100 * mean(reports.map(({ wasted }) => wasted))) / mean(reports.map(({ cuts }) => cuts))).toFixed(0)}%`, `deep ${three(deep, 2)}`, `<1.5 ${part(deep.filter((mm) => mm < 1.5), deep)}`,
    `peeled ${part(jellies.filter(({ peeled }) => peeled), jellies)}, in ${part(reports.filter(({ jellies }) => jellies.some(({ peeled }) => peeled)), reports)} of runs`, `lost ${at(reports.map(({ lost }) => lost), 0.5)}`, `one kept before the first burst ${part(reports.filter(({ cleanStart }) => cleanStart), reports)}`, reports.some(({ over }) => !over) ? `NO END ${reports.filter(({ over }) => !over).length}` : "",
  ].join("  ");
}

if (process.argv[1] === import.meta.filename) {
  const [count = "200", picture = "phone"] = process.argv.slice(2) as [string?, Picture?], hands = HANDS[picture === "phone" ? "thumb" : "mouse"];
  const jobs = (Object.keys(hands) as Skill[]).flatMap((skill) => Object.entries(NERVES).map(([nerve, how]) => ({ name: `${skill} ${nerve}`, hand: hands[skill], nerve: how as Nerve, picture })));
  const began = Date.now(), all = await many([...jobs, { hand: hands.average, nerve: "scribbles", picture }], Number(count));
  [...jobs.map(({ name }) => name), "scribbler"].forEach((name, i) => console.log(describe(name, all[i]!)));
  console.log(`${((Date.now() - began) / 1000).toFixed(0)} s`);
}
