// Usage: node scripts/icons.mjs [--port 5421]
// Lets the game draw its own icons, which go into public/: a cube of clear jelly with honey in it, shaved thin at one side.
// Run it again when the look of the jelly has changed.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createServer } from "vite";
import { chromium } from "./silent.mjs";

const root = resolve(import.meta.dirname, ".."), at = process.argv.indexOf("--port"), port = at < 0 ? 5421 : Number(process.argv[at + 1]);
const server = await createServer({ root, server: { port, strictPort: true, hmr: false, watch: null }, logLevel: "silent" });
await server.listen();
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const SIDE = 512;
try {
  const page = await browser.newPage({ viewport: { width: SIDE, height: SIDE }, deviceScaleFactor: 2 });
  page.on("pageerror", (error) => console.log("error:", error.stack));
  await page.goto(`http://localhost:${port}/?driven`);
  await page.waitForFunction(() => performance.getEntriesByName("ready").length > 0, null, { timeout: 60000 });
  await page.waitForTimeout(500);
  await page.addStyleTag({ content: "#ui, #loading { display: none !important }" });
  /** One picture of the jelly at a size, cut or whole. */
  const draw = async (size, isCut) => {
    await page.evaluate(async ([size, isCut]) => {
      const { stand, bench, picture } = window, FRAME = 1 / 60;
      const go = async (frames, before = () => {}) => {
        for (let i = 0; i < frames; i++) {
          await new Promise((done) => requestAnimationFrame(done));
          before(i);
          picture.hear(stand.step(FRAME), FRAME);
          stand.draw(FRAME);
        }
      };
      bench.do({ kind: "hang", order: { id: 900, mould: "cube", flavour: "glass", liquid: "honey", size, turn: 0, lean: 0, swing: 0, beat: 1 } });
      await go(70);
      // Off with the upper right corner, just above the honey.
      const far = (size > 3 ? 0.578 : 0.565) * size, way = (t) => ({ x: far * 0.72 - t * 0.69, y: far * 0.69 + t * 0.72 });
      if (isCut) await go(12, (i) => i < 9 && stand.stroke(i === 0 ? "start" : i === 8 ? "end" : "move", way(-4 + i)));
      await go(isCut ? 26 : 1);
    }, [size, isCut]);
    return page.screenshot({ type: "png" });
  };
  /** Drawn at twice the size of the largest, so that its edges are smooth. */
  const shrink = (data, pixels) => page.evaluate(async ([data, pixels]) => {
    const image = new Image(), canvas = Object.assign(document.createElement("canvas"), { width: pixels, height: pixels }), c = canvas.getContext("2d");
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    c.imageSmoothingQuality = "high";
    c.drawImage(image, 0, 0, pixels, pixels);
    return canvas.toDataURL("image/png").split(",")[1];
  }, [data.toString("base64"), pixels]);
  const large = await draw(3.4, true);
  for (const [name, pixels] of [["icon-512", 512], ["icon-192", 192], ["icon-180", 180], ["icon-48", 48]]) writeFileSync(resolve(root, "public", `${name}.png`), Buffer.from(await shrink(large, pixels), "base64"));
  // One that others cut to a circle has to keep more dark around it.
  writeFileSync(resolve(root, "public/icon-round.png"), Buffer.from(await shrink(await draw(2.7, true), 512), "base64"));
} finally {
  await browser.close();
  await server.close();
}
