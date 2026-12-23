// Usage: node scripts/bench-load.mjs [--seconds 24] [--slow 1] [--size 1440x900] [--ratio 2] [--port 5412] [--profile [--heavy 6]] [--no-build]
// Plays the bench as a game would, in the built page and paced by the screen: jellies come, are shaved every half second, kept,
// and every third one bursts in slow motion. Tells what a frame costs, in milliseconds of script on the main thread. --slow 4
// slows the page and its workers four times. The last row is a piece of work that is always the same: a processor with little to
// do goes over to a slow clock, and only runs in which that row is alike can be compared.
import { createReadStream, existsSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { build } from "vite";
import { chromium } from "./silent.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const flag = (name) => args.includes(name);
const seconds = +option("--seconds", 24), slow = +option("--slow", 1), port = +option("--port", 5412), ratio = +option("--ratio", 2), heavy = +option("--heavy", 0), [width, height] = option("--size", "1440x900").split("x").map(Number);
const root = resolve(import.meta.dirname, ".."), folder = join(root, ".builds/bench/load");
if (!flag("--no-build")) await build({ root, configFile: false, base: "./", worker: { format: "es" }, logLevel: "error", build: { target: "es2023", outDir: folder, emptyOutDir: true, minify: false, rolldownOptions: { input: join(root, "bench.html") } } });
const types = { ".html": "text/html", ".js": "text/javascript" };
// With these two headers the clock is exact.
const headers = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };
const server = createServer((request, response) => {
  const path = join(folder, new URL(request.url, "http://localhost").pathname);
  if (!path.startsWith(folder) || !existsSync(path)) return response.writeHead(404).end();
  response.writeHead(200, { ...headers, "Content-Type": types[extname(path)] ?? "application/octet-stream" });
  createReadStream(path).pipe(response);
});
await new Promise((done) => server.listen(port, done));

/** Chrome slows only the page. So each worker waits after a piece of work for as long as a slower one would have needed. */
function slowWorkers(times) {
  const { Worker } = window;
  window.Worker = class extends Worker {
    constructor(url, options) {
      const code = `const early = []; let mine = null;
        const wait = (event) => { const start = performance.now(); mine(event); const end = performance.now() + ${times - 1} * (performance.now() - start); while (performance.now() < end); };
        self.addEventListener("message", (event) => (mine ? wait(event) : early.push(event)));
        Object.defineProperty(self, "onmessage", { set(to) { mine = to; for (const event of early.splice(0)) wait(event); }, get: () => mine });
        await import(${JSON.stringify(new URL(url, location.href).href)});`;
      super(URL.createObjectURL(new Blob([code], { type: "text/javascript" })), options);
    }
  };
}

/** Runs in the page. */
function play(seconds) {
  const { bench, page } = window, moulds = ["dome", "cube", "pudding", "heart", "bear", "duck", "star", "egg", "bunny"], frames = [];
  let number = 0, cuts = 0, next = 0.5, state = "none", last = 0, stroke = null, began = 0;
  const swipe = (deep) => {
    const seen = bench.look(), angle = (number * 2.4 + cuts * 2.1) % 6.283, x = Math.cos(angle), y = Math.sin(angle);
    let far = -9;
    for (let i = 0; i < seen.honey.length; i += 2) far = Math.max(far, x * (seen.honey[i] + seen.x) + y * (seen.honey[i + 1] + seen.y));
    far += deep / 10;
    const long = 4.2, at = (t) => ({ x: far * x - long * y * (1 - 2 * t), y: far * y + long * x * (1 - 2 * t) });
    stroke = { at, frame: 0 };
    page.stroke("start", at(0));
  };
  /** So that the profile can be laid over the clock of the page. */
  function markOfTheLoad() {
    const start = performance.now();
    while (performance.now() < start + 3);
    return start;
  }
  const mark = markOfTheLoad();
  let sum = 0;
  /** Always the same, and short enough not to wake up a processor that has little to do. */
  const work = () => {
    const start = performance.now();
    for (let i = 0; i < 1e4; i++) sum = (sum * 48271 + i) % 2147483647;
    return performance.now() - start;
  };
  return new Promise((done) => {
    const tick = (now) => {
      began ||= now;
      const time = (now - began) / 1000, dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60, start = performance.now();
      let what = "";
      if (stroke) {
        stroke.frame++;
        for (const t of [stroke.frame - 0.5, stroke.frame]) page.stroke("move", stroke.at(Math.min(1, t / 14)));
        if (stroke.frame === 14) page.stroke("end", stroke.at(1)), (stroke = null);
      } else if (time > next) {
        if (state === "none" || state === "burst") {
          bench.do({ kind: "time", pace: 1, over: 0 });
          bench.do({ kind: "hang", order: { id: ++number, mould: moulds[number % moulds.length], flavour: ["sea", "rose", "mint"][number % 3], liquid: "honey", size: 2.4, turn: 0.12, lean: 0.2, swing: 0.3, beat: 0.3 } });
          [state, cuts, next, what] = ["hangs", 0, time + 0.6, "hang"];
        } else if (cuts < 4) (swipe(1 - 0.2 * cuts), cuts++, (next = time + 0.5));
        else if (number % 3 === 0) (swipe(-0.4), (next = time + 0.5), (cuts = 5), (state = "bursting"));
        else (bench.do({ kind: "take" }), (state = "none"), (next = time), (what = "take"));
        if (state === "bursting" && !bench.jelly) [state, next] = ["burst", time + 1.6];
      }
      const events = page.step(dt), stepped = performance.now();
      if (events.some(({ kind }) => kind === "burst")) bench.do({ kind: "time", pace: 0.22, over: 0.05 }), (state = "burst"), (next = time + 1.6);
      page.draw(dt, dt);
      const end = performance.now();
      for (const { kind } of events) if (kind === "shave" || kind === "burst") what = kind;
      const report = bench.liquids.latest?.report;
      frames.push({ start, script: end - start, step: stepped - start, draw: end - stepped, gap: now - last, what, solving: (report?.solving ?? 0) + (report?.drawing ?? 0), drops: report?.count ?? 0, lag: bench.liquids.lag * 1000, work: work() });
      last = now;
      if (time > seconds) done([mark, frames.slice(1)]);
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: ratio });
page.on("pageerror", (error) => console.log("error:", error.stack));
page.on("console", (message) => message.type() === "error" && console.log(message.text().slice(0, 1000)));
if (slow > 1) await page.addInitScript(slowWorkers, slow);
await page.goto(`http://localhost:${port}/bench.html`);
await page.waitForFunction(() => window.page, null, { timeout: 60000 });
console.log(`all was ready after ${await page.evaluate(async () => (await window.page.ready, Math.round(performance.now())))} ms`);
const session = await page.context().newCDPSession(page);
if (slow > 1) await session.send("Emulation.setCPUThrottlingRate", { rate: slow });
if (flag("--profile")) {
  await session.send("Profiler.enable");
  await session.send("Profiler.setSamplingInterval", { interval: 200 });
  await session.send("Profiler.start");
}
const [mark, frames] = await page.evaluate(play, seconds);
const profile = flag("--profile") ? (await session.send("Profiler.stop")).profile : null;
await browser.close();
server.close();

const quantile = (list, q) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))], mean = (list) => list.reduce((sum, a) => sum + a, 0) / Math.max(1, list.length);
const row = (list) => (list.length ? { frames: list.length, mean: +mean(list).toFixed(2), p95: +quantile(list, 0.95).toFixed(2), worst: +Math.max(...list).toFixed(2) } : {});
const of = (name, what) => frames.filter((frame) => what === undefined || frame.what === what).map((frame) => frame[name]), pouring = frames.filter(({ drops }) => drops > 50);
console.table({
  "script, all frames": row(of("script")), "of that the bench": row(of("step")), "of that drawing": row(of("draw")), "a jelly comes": row(of("script", "hang")), "a slice comes off": row(of("script", "shave")), "it bursts": row(of("script", "burst")),
  "honey pours, script": row(pouring.map(({ script }) => script)), "honey pours, on its thread": row(pouring.map(({ solving }) => solving)), "honey older than the jelly": row(pouring.map(({ lag }) => lag)), "from one frame to the next": row(of("gap")), "the same work each time": row(of("work")),
});
console.log(`slow ${slow}: ${frames.length} frames in ${seconds} s, ${of("script").filter((ms) => ms > 16.7).length} with more script than fits, ${of("gap").filter((ms) => ms > 25).length} that came late, most particles ${Math.max(...of("drops"))}`);
if (profile) {
  const { nodes, samples, timeDeltas } = profile, self = new Map(), total = new Map(), byId = new Map(nodes.map((node) => [node.id, node])), times = [];
  for (const node of nodes) for (const child of node.children ?? []) byId.get(child).parent = node;
  timeDeltas.reduce((clock, delta) => (times.push(clock + delta), clock + delta), 0);
  const off = times[samples.findIndex((id) => byId.get(id).callFrame.functionName === "markOfTheLoad")] / 1000 - mark, long = frames.filter(({ script }) => script > heavy);
  let f = 0;
  samples.forEach((id, i) => {
    const at = times[i] / 1000 - off;
    while (f < long.length && at > long[f].start + long[f].script) f++;
    if (f === long.length || at < long[f].start) return;
    const seen = new Set();
    for (let node = byId.get(id), first = true; node; node = node.parent, first = false) {
      const { functionName, lineNumber } = node.callFrame, name = `${functionName || "(anonymous)"}:${lineNumber + 1}`;
      if (first) self.set(name, (self.get(name) ?? 0) + timeDeltas[i]);
      if (!seen.has(name)) total.set(name, (total.get(name) ?? 0) + timeDeltas[i]);
      seen.add(name);
    }
  });
  for (const [title, map, count] of [["itself", self, 30], ["with what it calls", total, 45]]) console.log(`ms per frame of ${long.length}, ${title}\n${[...map].sort((a, b) => b[1] - a[1]).slice(0, count).map(([name, t]) => `  ${(t / 1000 / long.length).toFixed(3)} ${name}`).join("\n")}`);
}
process.exit(0);
