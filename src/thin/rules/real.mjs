// Usage: node src/thin/rules/real.mjs [runs] [phone|computer] [--who beginner,average,good] [--cuts 4] [--first]
// Plays runs with players made of code on the bench with real jelly, on three threads, and prints what came of them. A second
// of play takes about a tenth of a second, so ten runs of one player need about half a minute.
import { join, resolve } from "node:path";
import { Worker } from "node:worker_threads";
import { build } from "vite";
import { describe } from "./tune.ts";

const args = process.argv.slice(2), option = (name, other) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : other), flag = (name) => args.includes(name) && args.splice(args.indexOf(name), 1).length > 0;
const who = option("--who", "average").split(","), cuts = Number(option("--cuts", 4)), first = flag("--first"), [count = "10", picture = "phone"] = args;
const root = resolve(import.meta.dirname, "../../.."), outDir = join(root, ".builds/rules/real");
await build({ root, configFile: false, logLevel: "error", build: { ssr: "src/thin/rules/real.ts", outDir, emptyOutDir: true, target: "es2023" } });

const jobs = who.flatMap((skill) => Array.from({ length: Number(count) }, (_, i) => ({ skill, cuts, picture, first, seed: 1000 + i }))), done = [], began = Date.now();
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
for (const skill of who) console.log(describe(`${skill}, ${cuts} cuts`, done.filter((_, i) => jobs[i].skill === skill)));
console.log(`${((Date.now() - began) / 1000).toFixed(0)} s for ${done.reduce((sum, { lasts }) => sum + lasts, 0).toFixed(0)} s of play`);
