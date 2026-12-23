// Usage: node scripts/picture.mjs <play.mjs> [--size 1280x800] [--ratio 2] [--out .builds/shots] [--port 5430] [--browser chrome|webkit] [--bench] [--plain]
// Opens the picture alone (picture.html) in a headless browser and hands it to a script, which poses jelly and takes pictures.
// The script exports a function of { page, shoot, sheet, film }. With --bench it is the real bench, with --plain the simple jelly. See docs/picture.md.
import { createReadStream, existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium, webkit } from "./silent.mjs";
import { build } from "vite";

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const [width, height] = option("--size", "1280x800").split("x").map(Number), ratio = Number(option("--ratio", 2)), out = resolve(option("--out", ".builds/shots"));
const port = Number(option("--port", 5430)), kind = option("--browser", "chrome"), entry = "picture.html", asked = ["bench", "plain"].filter((name) => args.includes(`--${name}`)).join("&");
const root = resolve(import.meta.dirname, ".."), folder = join(root, ".builds/picture/site");
const { default: play } = await import(resolve(args[0]));

// A build of its own, since a dev server reloads the page whenever somebody saves.
await build({ root, configFile: false, base: "./", worker: { format: "es" }, logLevel: "error", build: { target: "es2023", outDir: folder, emptyOutDir: true, minify: false, rolldownOptions: { input: join(root, entry) } } });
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
    const text = message.text().slice(0, 3000);
    if (["error", "warning"].includes(message.type()) && !said.has(text)) said.add(text), console.log(text);
  });
  await page.goto(`http://localhost:${port}/${entry}?${asked}`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.ready);
  mkdirSync(out, { recursive: true });
  /** Several pictures side by side in one file. Each is { label, data } with what `shoot(null)` gives. */
  const sheet = async (name, shots, { columns = 3, wide = 640 } = {}) => {
    const board = await browser.newPage({ viewport: { width: columns * wide, height: 100 } });
    await board.setContent(`<style>body{margin:0;background:#000;display:grid;grid-template-columns:repeat(${columns},${wide}px)}figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:8px;top:6px;font:15px system-ui;color:#fff;text-shadow:0 0 4px #000}</style>${shots.map(({ label, data }) => `<figure><img src="data:image/png;base64,${data.toString("base64")}"><figcaption>${label}</figcaption></figure>`).join("")}`);
    await board.waitForFunction(() => [...document.images].every((image) => image.complete));
    await board.screenshot({ path: join(out, `${name}.png`), fullPage: true });
    await board.close();
  };
  /**
   * Plays frames on the real bench. `at` returns what is done before each: { commands, strokes, told, dt }, where `told` is what
   * the rules would say. Pictures of the frames in `shots` go into one sheet. Returns all events.
   */
  const film = async (name, frames, at, shots, { clip, ...options } = {}) => {
    const events = [], taken = [];
    for (let frame = 0; frame < frames; frame++) {
      events.push(...(await page.evaluate(([{ commands = [], strokes = [], told = [], dt = 1 / 60 }]) => new Promise((done) => requestAnimationFrame(() => {
        for (const command of commands) window.bench.do(command);
        for (const [phase, spot] of strokes) window.page.stroke(phase, spot);
        const events = window.frame(dt, told);
        setTimeout(() => done([...events]), 4);
      })), [(await at(frame, events)) ?? {}])).map((event) => ({ frame, ...event })));
      if (shots.includes(frame)) taken.push({ label: String(frame), data: await page.screenshot({ scale: "css", ...(clip && { clip }) }) });
    }
    if (taken.length) await sheet(name, taken, options);
    return events;
  };
  await play({ page, width, height, ratio, out, sheet, film, shoot: (name, options = {}) => page.screenshot({ ...(name && { path: join(out, `${name}.png`) }), ...options }) });
} finally {
  await browser.close();
  server.close();
}
