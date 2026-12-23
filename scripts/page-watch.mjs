// Usage: node scripts/page-watch.mjs [--size 390x844] [--touch] [--who average] [--cuts 5] [--seconds 60] [--runs 9] [--day] [--seed 5] [--port 5424]
// Lets a player made of code play the real page in real time, and looks ten times a second at what can be read: never more than
// two sentences at once, none of them on another, on the button or on the honey. Prints what it found, and takes a picture of
// each new fault. `--runs` is how many runs somebody has played before: 0 is somebody new. See docs/page.md.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createServer } from "vite";
import { chromium } from "./silent.mjs";

const args = process.argv.slice(2), option = (name, other) => (args.includes(name) ? args[args.indexOf(name) + 1] : other), flag = (name) => args.includes(name);
const [width, height] = option("--size", "390x844").split("x").map(Number), touch = flag("--touch"), who = option("--who", "average"), cuts = +option("--cuts", 5), seconds = +option("--seconds", 60), runs = +option("--runs", 9), seed = +option("--seed", 5), port = +option("--port", 5424);
const root = resolve(import.meta.dirname, ".."), out = resolve(root, ".builds/watch");
mkdirSync(out, { recursive: true });

/** Runs in the page: plays, looks, and leaves what it found in `window.found`. */
async function watch({ touch, who, cuts, seconds, seed }) {
  const [{ RealTable }, { createPlayer, HANDS, NERVES }, { random }] = await Promise.all(["table", "players", "random"].map((name) => import(`/src/thin/rules/${name}.ts`)));
  const { bench, rules, flow } = window, ui = document.querySelector("#ui"), $ = (name) => ui.querySelector(name), found = (window.found = { looks: 0, sentences: {}, faults: {}, news: [], cuts: 0, done: false });
  const table = new RealTable(bench), metre = innerHeight / (2 * bench.half.y), player = createPlayer(HANDS[touch ? "thumb" : "mouse"][who], { ...NERVES.reader, cuts }, metre, random(seed, 7));
  // The table hears what the page tells the bench, and the player what the rules say.
  const [tell, step] = [bench.do.bind(bench), rules.step.bind(rules)], told = [];
  bench.do = (command) => (table.obeyed(command), tell(command));
  rules.step = (dt, happened) => {
    const answer = step(dt, happened);
    table.happened(happened);
    told.push(...answer.events);
    return answer;
  };
  rules.start(Math.floor(1e9 * Math.random()), bench.half, touch ? 2.7 : 1);

  const shown = (element) => {
    let much = 1;
    for (let one = element; one && one !== ui; one = one.parentElement) {
      const { visibility, display, opacity } = getComputedStyle(one);
      if (visibility === "hidden" || display === "none") return 0;
      much *= +opacity;
    }
    return much;
  };
  const written = (element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect();
  };
  /** The part of a canvas on which there is something. */
  const inked = (canvas) => {
    const { width, height } = canvas, { data } = canvas.getContext("2d").getImageData(0, 0, width, height), box = canvas.getBoundingClientRect();
    let [left, right, top, bottom] = [width, 0, height, 0];
    for (let y = 0; y < height; y += 3) for (let x = 0; x < width; x += 3) if (data[4 * (y * width + x) + 3] > 60) [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
    return right ? { left: box.left + (left / width) * box.width, right: box.left + (right / width) * box.width, top: box.top + (top / height) * box.height, bottom: box.top + (bottom / height) * box.height } : null;
  };
  const isOn = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3;
  /** No line can be drawn between the box and the honey. */
  const isOnHoney = ({ left, right, top, bottom }) => Array.from({ length: 32 }, (_, k) => (k * Math.PI) / 16).every((angle) => {
    const x = Math.cos(angle), y = Math.sin(angle), far = bench.reach({ x, y });
    return far && Math.min(...[[left, top], [right, top], [left, bottom], [right, bottom]].map(([u, v]) => x * (u - innerWidth / 2) + y * (innerHeight / 2 - v))) < metre * far.honey - 3;
  });
  const LINES = { goal: ".goal", hint: ".hint b", nearest: ".judged", how: ".better", word: ".word p", line: ".hud .best", button: ".pot .told" };

  function look() {
    const sentences = {}, isPlay = flow.scene === "play", tag = $(".tag"), number = tag.said && shown(tag) > 0.3 ? inked(tag) : null;
    for (const [name, where] of Object.entries(LINES)) {
      const element = $(where), text = element?.textContent.trim();
      // The best score is a number with its name.
      if (text && shown(element) > 0.3 && !(name === "line" && /^best( today)? [\d\s]+$|^new best$/.test(text))) sentences[name] = { text, box: written(element) };
    }
    if (number && tag.said.length) sentences.number = { text: tag.said.join(" / "), box: number };
    const count = Object.keys(sentences).length, fault = (what) => (found.faults[what] ? found.faults[what]++ : ((found.faults[what] = 1), found.news.push(what)));
    found.looks++;
    found.sentences[count] = (found.sentences[count] ?? 0) + 1;
    if (count > 2) fault(Object.values(sentences).map(({ text }) => text).join(" | ").replace(/\d+/g, "N"));
    const gain = $(".gain"), isLanding = gain.getAnimations().some(({ currentTime }) => currentTime > 320);
    const things = { ...Object.fromEntries(Object.entries(sentences).map(([name, { box }]) => [name, box])), number, "+N": isPlay && shown(gain) > 0.5 && !isLanding ? inked(gain) : null, pot: isPlay ? $(".pot").getBoundingClientRect() : null, times: isPlay && shown($(".times")) > 0.5 ? written($(".times")) : null };
    const names = Object.keys(things).filter((name) => things[name] && name !== "button");
    names.forEach((a, i) => names.slice(i + 1).forEach((b) => `${a}/${b}` !== "pot/times" && isOn(things[a], things[b]) && fault(`${a} on ${b}`)));
    if (flow.scene !== "burst") for (const name of names) if (isOnHoney(things[name])) fault(`${name} on the honey`);
  }

  const began = performance.now();
  let last = began, over = 0, frames = 0;
  requestAnimationFrame(function frame(now) {
    if (now - began > 1000 * seconds) return void (found.done = true);
    requestAnimationFrame(frame);
    const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000));
    last = now;
    for (const event of told) found.cuts += event.kind === "pot" ? 1 : 0;
    player.hear(told.splice(0));
    // After a burst one reads, and then touches the picture.
    over = flow.scene === "burst" ? over + dt : 0;
    if (over > 2.2) flow.touch();
    else if (over === 0 && player.play(table, dt)) $(".pot").click();
    flow.step(dt);
    window.advance(dt);
    window.page.frame(dt);
    if (frames++ % 6 === 0) look();
  });
}

const server = await createServer({ root, server: { port, strictPort: true, hmr: false, watch: null }, logLevel: "silent" });
await server.listen();
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch }), page = await context.newPage();
  page.on("pageerror", (error) => console.log("error:", error.stack));
  await context.addInitScript((runs) => {
    if (runs) localStorage.setItem("thin-skin.records", JSON.stringify({ runs, score: 5200, skin: 0.21, pot: 1900, shapes: { duck: { skin: 0.6, pot: 300, peeled: false }, bear: { skin: 0.9, pot: 500, peeled: true } } }));
    // The number at the thin place is drawn, so what is written there has to be overheard.
    const write = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...more) {
      if (this.canvas.className === "tag") text === "mm" ? (this.canvas.said = []) : text && this.canvas.said.push(text);
      return write.call(this, text, ...more);
    };
  }, runs);
  await page.goto(`http://localhost:${port}/?driven`);
  await page.waitForFunction(() => performance.getEntriesByName("ready").length > 0, null, { timeout: 60000 });
  if (flag("--day")) await page.evaluate(() => document.querySelector(".chip").click());
  await page.evaluate(watch, { touch, who, cuts, seconds, seed });
  let pictures = 0;
  while (!(await page.evaluate(() => window.found.done))) {
    const news = await page.evaluate(() => window.found.news.splice(0));
    if (news.length && pictures < 12) {
      const path = `${out}/${width}x${height}-${String(++pictures).padStart(2, "0")}.png`;
      await page.screenshot({ path });
      console.log(`  ${path}: ${news.join("; ")}`);
    }
    await page.waitForTimeout(60);
  }
  const { looks, sentences, faults, cuts: made } = await page.evaluate(() => window.found);
  console.log(`${width}x${height}, ${who}, ${runs} runs before: ${made} cuts in ${seconds} s. Sentences at once: ${Object.entries(sentences).map(([count, n]) => `${count} in ${((100 * n) / looks).toFixed(0)}%`).join(", ")}`);
  console.log(`  faults: ${Object.entries(faults).map(([what, n]) => `${what} (${n} of ${looks})`).join("; ") || "none"}`);
} finally {
  await browser.close();
  await server.close();
}
