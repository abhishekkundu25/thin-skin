// Usage: node scripts/bench-sight.mjs [--port 5411] [--size 1280x800] [--ratio 2] [--moulds cube,dome] [--bent] [--shot file.png]
// Measures how far the honey as one sees it is from where a cut begins to touch it, on the bench as it is played: while the
// jelly turns, leans, swings and wobbles, whole and after cuts. A build of its own paints just the pixels that the shader takes
// for honey. For 60 directions of a swipe the outline of these is compared with the line at which a cut turns from a shave
// into a burst. Millimetres of the game. Above 0 the honey looks larger than it is.
// --bent does the same with the jelly of Jelly Slice, which bends the honey along with everything else.
import { createReadStream, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { build } from "vite";
import { chromium } from "./silent.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const flag = (name) => args.includes(name);
const port = +option("--port", 5411), ratio = +option("--ratio", 2), [width, height] = option("--size", "1280x800").split("x").map(Number), shot = option("--shot", null), only = option("--moulds", null), isBent = flag("--bent");
const root = resolve(import.meta.dirname, ".."), folder = join(root, ".builds/bench/sight");

/** Replaces what must be there, or the measurement would be of something else. */
const swap = (text, from, to) => {
  if (!(from instanceof RegExp ? from.test(text) : text.includes(from))) throw new Error(`the shader has changed: ${from}`);
  return text.replaceAll(from instanceof RegExp ? new RegExp(from.source, "g") : from, to);
};
const MASK = "float gMask = 0.0;\n";
const paint = {
  // Honey that one sees through another part of the jelly is in the second layer.
  "lamp/jelly.frag.glsl": (text) => [
    [/(Honey honey = meet\([^;]*;)/, "$1 gMask = honey.met ? 1.0 : 0.0;"],
    ["outColor = developed(textureLod(uScene, vUv, 0.0).rgb);", "outColor = vec4(0.0, 0.0, 0.0, 1.0);"],
    ["outColor = vec4(min(light, vec3(12.0)), 1.0);", "outColor = vec4(vec3(gMask), 1.0);"],
    ["outColor = developed(light);", "vec4 rear = textureLod(uScene, vUv, 0.0); outColor = vec4(vec3(max(gMask, rear.a > 0.5 ? rear.r : 0.0)), 1.0);"],
  ].reduce((text, [from, to]) => swap(text, from, to), MASK + text),
  "lamp/copy.frag.glsl": (text) => swap(text, "outColor = developed(textureLod(uScene, vUv, 0.0).rgb);", "outColor = vec4(0.0, 0.0, 0.0, 1.0);"),
  "lamp/develop.frag.glsl": (text) => swap(text, /outColor = vec4\(c [^;]*;/, "outColor = vec4(textureLod(uSource, vUv, 0.0).rgb, 1.0);"),
  "air/jelly.frag.glsl": (text) => swap(swap(swap(MASK + text, "if (core >= 0) pocket = meetCore(frontRest.xyz, endRest, hit.way);", "if (core >= 0) pocket = meetCore(frontRest.xyz, endRest, hit.way); gMask = pocket.met ? 1.0 : 0.0;"), "outColor = developed(textureLod(uScene, vUv, 0.0).rgb);", "outColor = vec4(0.0, 0.0, 0.0, 1.0);"), "outColor = developed(light);", "outColor = vec4(vec3(gMask), 1.0);"),
  "air/develop.frag.glsl": (text) => swap(text, /outColor = vec4\(c [^;]*;/, "outColor = vec4(textureLod(uSource, vUv, 0.0).rgb, 1.0);"),
};
const masks = {
  name: "masks", enforce: "pre",
  load(id) {
    const name = Object.keys(paint).find((name) => id.endsWith(`${name}?raw`));
    return name ? `export default ${JSON.stringify(paint[name](readFileSync(id.slice(0, -4), "utf8")))}` : null;
  },
  transform(code, id) {
    return isBent && id.endsWith("bench/page.ts") ? swap(code, /createStage\(canvas, EYE, isPlain\)/, "createSky(canvas, EYE, 36, isPlain)").replace("../../render/stage", "../../render/sky").replace(/import \{ createStage(, type Stage)? \}/, "import { createSky }") : null;
  },
};
await build({ root, configFile: false, base: "./", worker: { format: "es" }, logLevel: "error", plugins: [masks], build: { target: "es2023", outDir: folder, emptyOutDir: true, minify: false, rolldownOptions: { input: join(root, "bench.html") } } });
const types = { ".html": "text/html", ".js": "text/javascript" };
const server = createServer((request, response) => {
  const path = join(folder, new URL(request.url, "http://localhost").pathname);
  if (!path.startsWith(folder) || !existsSync(path)) return response.writeHead(404).end();
  response.writeHead(200, { "Content-Type": types[extname(path)] ?? "application/octet-stream" });
  createReadStream(path).pipe(response);
});
await new Promise((done) => server.listen(port, done));
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });

/** Runs in the page: one jelly from its coming to its third cut, looked at again and again. */
function look({ mould, directions, every }) {
  const { bench, page, stage } = window, MM = 10, EYE = 18, canvas = document.querySelector("#scene"), wide = canvas.width, high = canvas.height;
  const board = new OffscreenCanvas(wide, high).getContext("2d", { willReadFrequently: true }), scale = wide / (2 * bench.half.x), ways = Array.from({ length: directions }, (_, k) => [Math.cos((2 * Math.PI * k) / directions), Math.sin((2 * Math.PI * k) / directions)]);
  stage.setQuality(0);
  bench.do({ kind: "clear" });
  bench.do({ kind: "hang", order: { id: 3, mould, flavour: "lime", liquid: "honey", size: 2.4, turn: 0.2, lean: 0.25, swing: 0.4, beat: 0.4 } });
  const found = [];
  let cuts = 0;
  /** How far the honey reaches in each direction, as a cut finds it. The points are so many that the nearest one tells it. */
  const reach = () => {
    const { jelly } = bench, { honey, lodging, piece: { state: { position } } } = jelly, p = [0, 0, 0], far = ways.map(() => -Infinity);
    for (let v = 0; v < honey.points.length; v += 3) {
      lodging.place(position, honey.points[v], honey.points[v + 1], honey.points[v + 2], p);
      const near = EYE / (EYE - p[2]);
      ways.forEach(([x, y], k) => (far[k] = Math.max(far[k], (x * p[0] + y * p[1]) * near)));
    }
    return far;
  };
  const seen = () => {
    board.drawImage(canvas, 0, 0);
    const { data } = board.getImageData(0, 0, wide, high), far = ways.map(() => -Infinity);
    for (let j = 0, i = 0; j < high; j++)
      for (let u = 0; u < wide; u++, i += 4) {
        if (data[i] < 128) continue;
        // Only the rim of it can be farthest. Single pixels at the edge of the jelly are not the honey.
        const near = (data[i - 4] > 127) + (data[i + 4] > 127) + (data[i - 4 * wide] > 127) + (data[i + 4 * wide] > 127);
        if (near === 4 || near < 2) continue;
        const x = (u + 0.5) / scale - bench.half.x, y = bench.half.y - (j + 0.5) / scale;
        ways.forEach(([a, b], k) => (far[k] = Math.max(far[k], a * x + b * y)));
      }
    return far;
  };
  for (let frame = 0; frame < 420; frame++) {
    if (frame > 60 && frame % 100 === 0 && bench.jelly) {
      // A thin cut, wherever that is by now.
      const k = Math.floor((cuts * directions) / 2.7) % directions, [x, y] = ways[k], off = reach()[k] + 0.06 + 0.05 * cuts, long = 4.3;
      page.stroke("start", { x: off * x - long * y, y: off * y + long * x });
      page.stroke("move", { x: off * x, y: off * y });
      page.stroke("end", { x: off * x + long * y, y: off * y - long * x });
      cuts++;
    }
    const events = page.step(1 / 60);
    page.draw(1 / 60);
    if (events.some(({ kind }) => kind === "burst")) return { found, error: "burst" };
    if (frame < 30 || frame % every) continue;
    const a = seen(), b = reach(), wobble = bench.flight.wobbleOf(bench.jelly.piece.state);
    a.forEach((far, k) => found.push([cuts, wobble, (far - b[k]) * MM]));
  }
  return { found };
}

try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: ratio });
  page.on("pageerror", (error) => console.log("error:", error.stack));
  page.on("console", (message) => message.type() === "error" && console.log(message.text().slice(0, 1500)));
  await page.goto(`http://localhost:${port}/bench.html`);
  await page.waitForFunction(() => window.page, null, { timeout: 60000 });
  await page.evaluate(() => window.page.ready);
  const rows = {}, all = [];
  for (const mould of only ? only.split(",") : ["dome", "cube", "pudding", "egg", "heart", "star", "wheel", "wedge", "ring", "bear", "bunny", "duck", "octopus"]) {
    const { found, error } = await page.evaluate(look, { mould, directions: 60, every: 7 });
    if (error) console.log(mould, error);
    if (shot && mould === "dome") writeFileSync(shot, await page.screenshot());
    const tell = (list) => {
      const size = list.map(([, , off]) => Math.abs(off)).sort((a, b) => a - b), offs = list.map(([, , off]) => off);
      return size.length ? `${(offs.reduce((a, b) => a + b, 0) / offs.length).toFixed(3)} | ${size[Math.floor(0.95 * size.length)].toFixed(3)} | ${Math.min(...offs).toFixed(2)} to ${Math.max(...offs).toFixed(2)}` : "";
    };
    rows[mould] = { "whole: mean | 95% | from to": tell(found.filter(([cuts]) => cuts === 0)), "cut": tell(found.filter(([cuts]) => cuts > 0)), "cut, and still moving": tell(found.filter(([cuts, wobble]) => cuts > 0 && wobble > 0.25)) };
    all.push(...found);
  }
  console.table(rows);
  const size = all.map(([, , off]) => Math.abs(off)).sort((a, b) => a - b);
  console.log(`${all.length} lines: 50% within ${size[Math.floor(size.length / 2)].toFixed(3)} mm, 95% ${size[Math.floor(0.95 * size.length)].toFixed(3)}, 99% ${size[Math.floor(0.99 * size.length)].toFixed(3)}, worst ${size.at(-1).toFixed(3)}. A pixel of the canvas is ${((10 * 2 * 4.488) / (height * ratio)).toFixed(3)} mm.`);
} finally {
  await browser.close();
  server.close();
}
