// Usage: node scripts/bench.mjs <play.mjs> [--shots 30,60 | --shots 10-90/5] [--out .builds/bench] [--size 1280x800] [--ratio 2]
//        [--sheet name] [--port 5410] [--browser chrome|webkit] [--no-build]
// Plays a script of commands and strokes on the bench, frame by frame in a headless browser, takes pictures, and prints the
// events. See docs/bench.md.
import { createReadStream, existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { build } from "vite";
import { chromium, webkit } from "./silent.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const flag = (name) => args.includes(name) && args.splice(args.indexOf(name), 1).length > 0;
const [width, height] = option("--size", "1280x800").split("x").map(Number), ratio = +option("--ratio", 2), out = resolve(option("--out", ".builds/bench"));
const port = +option("--port", 5410), kind = option("--browser", "chrome"), sheet = option("--sheet", null), isBuilt = flag("--no-build");
/** Frames, given as 3,8 or as 10-90/5. */
const shots = new Set(option("--shots", "").split(",").filter(Boolean).flatMap((part) => {
  const [, from, to = from, step = 1] = /^(\d+)(?:-(\d+))?(?:\/(\d+))?$/.exec(part);
  return Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => +from + i * step);
}));
const { default: play } = await import(resolve(args[0]));

// A build of its own, since a dev server reloads the page whenever somebody saves.
const root = resolve(import.meta.dirname, ".."), folder = join(root, ".builds/bench/site");
if (!isBuilt) await build({ root, configFile: false, base: "./", worker: { format: "es" }, logLevel: "error", build: { target: "es2023", outDir: folder, emptyOutDir: true, minify: false, rolldownOptions: { input: join(root, "bench.html") } } });
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer((request, response) => {
  const path = join(folder, new URL(request.url, "http://localhost").pathname);
  if (!path.startsWith(folder) || !existsSync(path)) return response.writeHead(404).end();
  response.writeHead(200, { "Content-Type": types[extname(path)] ?? "application/octet-stream", "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" });
  createReadStream(path).pipe(response);
});
await new Promise((done) => server.listen(port, done));
const browser = kind === "webkit" ? await webkit.launch() : await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: ratio });
  page.on("pageerror", (error) => console.log("error:", error.stack));
  const said = new Set();
  page.on("console", (message) => {
    const text = message.text().slice(0, 1500);
    if (["error", "warning"].includes(message.type()) && !said.has(text)) said.add(text), console.log(text);
  });
  await page.goto(`http://localhost:${port}/bench.html`);
  await page.waitForFunction(() => window.page, null, { timeout: 60000 });
  await page.evaluate(() => window.page.ready);
  const { frames, at } = play(await page.evaluate(() => window.bench.half));
  mkdirSync(out, { recursive: true });
  const events = [], taken = [];
  for (let frame = 0; frame < frames; frame++) {
    const { run, ...now } = at(frame) ?? {};
    events.push(...(await page.evaluate(([{ commands = [], strokes = [], dt = 1 / 60 }, run]) => new Promise((done) => requestAnimationFrame(() => {
      const { page } = window;
      if (run) new Function("page", `(${run})(page)`)(page);
      for (const command of commands) page.bench.do(command);
      for (const [phase, spot] of strokes) page.stroke(phase, spot);
      const events = page.step(dt);
      page.draw(dt);
      setTimeout(() => done([...events]), 4);
    })), [now, run?.toString()])).map((event) => ({ frame, ...event })));
    if (!shots.has(frame)) continue;
    if (sheet) taken.push([frame, await page.screenshot({ type: "jpeg", quality: 90, scale: "css" })]);
    else await page.screenshot({ path: join(out, `${String(frame).padStart(4, "0")}.png`) });
  }
  if (taken.length) {
    // All of them in one picture.
    const wide = width > height ? 480 : 240, columns = width > height ? 4 : 8, board = await browser.newPage({ viewport: { width: columns * wide, height: 100 }, deviceScaleFactor: 1 });
    await board.setContent(`<style>body{margin:0;background:#000;display:grid;grid-template-columns:repeat(${columns},${wide}px)}figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:6px;top:4px;font:14px system-ui;color:#fff;text-shadow:0 0 4px #000}</style>${taken.map(([frame, data]) => `<figure><img src="data:image/jpeg;base64,${data.toString("base64")}"><figcaption>${frame}</figcaption></figure>`).join("")}`);
    await board.waitForFunction(() => [...document.images].every((image) => image.complete));
    await board.screenshot({ path: join(out, `${sheet}.png`), fullPage: true });
    console.log(join(out, `${sheet}.png`));
  }
  for (const event of events) if (event.kind !== "blade") console.log(JSON.stringify(event, (_, v) => (typeof v === "number" ? +v.toFixed(3) : v)));
} finally {
  await browser.close();
  server.close();
}
