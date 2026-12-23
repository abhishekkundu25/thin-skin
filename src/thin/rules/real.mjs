// Usage: node src/thin/rules/real.mjs [runs] [phone|computer] [--who beginner,average,good] [--cuts 1,4,99] [--ring 0.75] [--first] [--json file]
// Plays runs with players made of code on the bench with real jelly, on three threads, and prints what came of them. A second
// of play takes about a tenth of a second, so ten runs of one player need about half a minute.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Worker } from "node:worker_threads";
import { build } from "vite";
import { describe } from "./tune.ts";

const args = process.argv.slice(2), option = (name, other) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : other), flag = (name) => args.includes(name) && args.splice(args.indexOf(name), 1).length > 0;
const who = option("--who", "average").split(","), cuts = option("--cuts", "4").split(",").map(Number), json = option("--json", null), ring = Number(option("--ring", 0)) || undefined, first = flag("--first"), [count = "10", picture = "phone"] = args;
const root = resolve(import.meta.dirname, "../../.."), outDir = join(root, ".builds/rules/real");
await build({ root, configFile: false, logLevel: "error", build: { ssr: "src/thin/rules/real.ts", outDir, emptyOutDir: true, target: "es2023" } });

const kinds = who.flatMap((skill) => cuts.map((cuts) => ({ skill, cuts, ring, picture, first }))), jobs = kinds.flatMap((kind) => Array.from({ length: Number(count) }, (_, i) => ({ ...kind, seed: 1000 + i }))), done = [], began = Date.now();
let next = 0;
await Promise.all(Array.from({ length: 3 }, async () => {
  const worker = new Worker(join(outDir, "real.js"));
  worker.setMaxListeners(0);
  for (let i = next++; i < jobs.length; i = next++) {
    worker.postMessage(jobs[i]);
    done[i] = await new Promise((resolve, reject) => (worker.once("message", resolve), worker.once("error", reject)));
  }
  await worker.terminate();
}));
const reports = kinds.map((_, k) => done.slice(k * count, (k + 1) * count));
kinds.forEach(({ skill, cuts }, k) => console.log(describe(`${skill}, ${cuts} cuts${ring ? `, ring ${ring}` : ""}`, reports[k])));
// Several goes end up in one file, for curves.mjs.
if (json) writeFileSync(json, JSON.stringify([...(existsSync(json) ? JSON.parse(readFileSync(json, "utf8")) : []), ...kinds.map((kind, k) => ({ ...kind, scores: reports[k].map(({ score }) => score), seconds: reports[k].map(({ lasts }) => lasts) }))]));
console.log(`${((Date.now() - began) / 1000).toFixed(0)} s for ${done.reduce((sum, { lasts }) => sum + lasts, 0).toFixed(0)} s of play`);
