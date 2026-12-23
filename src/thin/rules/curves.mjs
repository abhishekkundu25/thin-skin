// Usage: node src/thin/rules/curves.mjs <runs.json> [docs/rules-curves.png]
// Draws what nerve is worth: the points of a run against how many cuts one dares on each jelly before one keeps it. The lines
// are 400 runs for each point on the flat bench, which takes a minute, and the rings those with real jelly that real.mjs has
// written with --json.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "../../../scripts/silent.mjs";
import { at, many, mean } from "./crowd.ts";
import { HANDS, NERVES } from "./players.ts";

const [file, out = "docs/rules-curves.png"] = process.argv.slice(2), real = JSON.parse(readFileSync(file, "utf8"));
const hands = [["good", "#ffcf78", "a good hand"], ["average", "#ff9d3c", "an average one"], ["beginner", "#ff6a4d", "a beginner"]], counts = [...new Set(real.map(({ cuts }) => cuts))].sort((a, b) => a - b);
const kinds = hands.flatMap(([skill]) => counts.map((cuts) => ({ skill, cuts }))), played = await many(kinds.map(({ skill, cuts }) => ({ hand: HANDS.thumb[skill], nerve: { ...NERVES.daring, cuts }, picture: "phone" })), 400);
const flat = kinds.map((kind, i) => ({ ...kind, scores: played[i].map(({ score }) => score), seconds: played[i].map(({ lasts }) => lasts) }));
/** The runs of a hand that keeps after so many cuts. */
const of = (runs, skill, cuts) => runs.filter((run) => run.skill === skill && run.cuts === cuts);
const W = 1180, H = 560, left = 80, gap = 90, wide = (W - 2 * left - gap + 20) / 2, foot = 470, top = 90;
/** `names` is where the names of the lines stand: at which point, and whether above it or to its upper right, where a line that falls leaves room. */
const panel = (x0, title, unit, value, most, steps, names) => {
  const x = (i) => x0 + (wide * i) / (counts.length - 1), y = (v) => foot - ((foot - top) * v) / most;
  const grid = steps.map((v) => `<path d="M${x0} ${y(v)}H${x0 + wide}" stroke="#ffe2bc" stroke-opacity="${v ? 0.12 : 0.4}"/><text x="${x0 - 12}" y="${y(v) + 5}" text-anchor="end">${v.toLocaleString("en")}</text>`).join("");
  const lines = hands.map(([skill, colour, name]) => {
    const places = (runs) => counts.map((cuts, i) => [x(i), y(value(of(runs, skill, cuts)))]), points = places(flat), [x1, y1] = points[names.at[skill]];
    return `<path d="M${points.map((p) => p.map((a) => a.toFixed(1)).join(" ")).join("L")}" fill="none" stroke="${colour}" stroke-width="3.5" stroke-linejoin="round"/>${places(real).map(([a, b]) => `<circle cx="${a}" cy="${b}" r="5" fill="none" stroke="${colour}" stroke-width="2"/>`).join("")}<text x="${x1 + (names.aside ? 14 : 0)}" y="${y1 - (names.aside ? 8 : 14)}" text-anchor="${names.aside ? "start" : "middle"}" fill="${colour}" font-weight="600">${name}</text>`;
  }).join("");
  return `<text x="${x0}" y="48" font-size="21" font-weight="600" fill="#fff3df">${title}</text><text x="${x0}" y="70">${unit}</text>${grid}${counts.map((cuts, i) => `<text x="${x(i)}" y="${foot + 26}" text-anchor="middle">${cuts > 20 ? "never" : cuts}</text>`).join("")}<text x="${x0 + wide / 2}" y="${foot + 56}" text-anchor="middle">keeps a jelly after so many cuts that count</text>${lines}`;
};
const all = (pick) => (list) => pick(list.flatMap((run) => run.scores)), long = (list) => at(list.flatMap((run) => run.seconds), 0.5);
const highest = Math.ceil(Math.max(...kinds.flatMap(({ skill, cuts }) => [flat, real].map((runs) => all(mean)(of(runs, skill, cuts))))) / 2000) * 2000;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="ui-rounded, Avenir Next, system-ui" font-size="15" fill="#d9bd97"><rect width="${W}" height="${H}" fill="#160c06"/>${panel(left, "What nerve is worth", "points in a run, on average", all(mean), highest, Array.from({ length: highest / 2000 + 1 }, (_, i) => 2000 * i), { at: { good: 4, average: 3, beginner: 3 } })}${panel(left + wide + gap, "How long a run lasts", "seconds, the middle one of all runs", long, 180, [0, 30, 60, 90, 120, 150, 180], { at: { good: 4, average: 1, beginner: 1 }, aside: true })}</svg>`;
const browser = await chromium.launch({ channel: "chrome" }), page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
await page.setContent(`<body style="margin:0">${svg}`);
await page.screenshot({ path: resolve(out) });
await browser.close();
