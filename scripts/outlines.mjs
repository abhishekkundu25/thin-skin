// Usage: node scripts/outlines.mjs
// Makes the small outlines of the shelf from the moulds themselves, and writes them to src/thin/page/outlines.ts. Run it again
// when a mould has changed.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { CORES, coreField } from "../src/geometry/core.ts";
import { MOULD_FIELDS } from "../src/geometry/fields.ts";

/** From where one knows each shape best: how far it is turned around the vertical, and how far its top is tipped towards the eye. */
const VIEWS = {
  dome: [0, 0.32], cube: [0.62, 0.5], pudding: [0.1, 0.3], heart: [0, 1.4], bear: [0, 0.08], duck: [0.76, 0.1], star: [0, 1.4], egg: [0, 0.1], bunny: [0.5, 0.12],
  octopus: [0.2, 0.25], wheel: [0, 0.6], ring: [0.1, 0.5], wedge: [0.5, 0.75],
};
/** Each is drawn into a box of so many units, seen as so many cells, and looked for along the line of sight in such steps. */
const BOX = 40, CELLS = 72, REACH = 1.75, STEP = 0.03;
/** Points may be left out if the line is off by no more than so many units then, and corners are round for so many. */
const OFF = 0.32, ROUND = 1.6;

/** How near a line of sight comes to a body, below 0 where it meets it. */
const sight = (field, [turn, tip], middle) => (u, v) => {
  let least = Infinity;
  for (let w = -REACH; w <= REACH; w += STEP) {
    const y = v * Math.cos(tip) + w * Math.sin(tip), z = w * Math.cos(tip) - v * Math.sin(tip);
    least = Math.min(least, field(u * Math.cos(turn) - z * Math.sin(turn), y + middle, u * Math.sin(turn) + z * Math.cos(turn)));
  }
  return least;
};

/** The largest line around where a function is below 0. */
function around(value) {
  const at = (i) => -REACH + (2 * REACH * i) / CELLS, grid = Array.from({ length: CELLS + 1 }, (_, j) => Array.from({ length: CELLS + 1 }, (_, i) => value(at(i), at(j)))), next = new Map();
  const key = (i, j, isUp) => `${i},${j},${isUp}`, cross = (a, b) => a / (a - b), places = new Map();
  const edge = (i, j, isUp) => {
    const a = grid[j][i], b = isUp ? grid[j + 1][i] : grid[j][i + 1], t = cross(a, b), name = key(i, j, isUp);
    places.set(name, isUp ? [at(i), at(j + t)] : [at(i + t), at(j)]);
    return name;
  };
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    const inside = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => grid[y][x] < 0), sides = [() => edge(i, j, false), () => edge(i + 1, j, true), () => edge(i, j + 1, false), () => edge(i, j, true)];
    // Around each cell the line comes in where it goes from outside to inside, and leaves at the next change.
    for (let k = 0; k < 4; k++) if (!inside[k] && inside[(k + 1) % 4]) {
      let out = (k + 1) % 4;
      while (inside[(out + 1) % 4]) out = (out + 1) % 4;
      next.set(sides[out](), sides[k]());
    }
  }
  let best = [], most = 0;
  while (next.size) {
    const [first] = next.keys(), line = [];
    for (let name = first; next.has(name); ) {
      const to = next.get(name);
      next.delete(name);
      line.push(places.get(name));
      name = to;
    }
    const area = Math.abs(line.reduce((sum, [x, y], i) => sum + x * line[(i + 1) % line.length][1] - line[(i + 1) % line.length][0] * y, 0));
    if (area > most) [best, most] = [line, area];
  }
  return best;
}

/** Leaves out points that lie nearly on the way between others. */
function fewer(line, off) {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line.at(-1)], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, far = line.map(([x, y]) => Math.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / long), at = far.indexOf(Math.max(...far));
  return far[at] < off ? [a, b] : [...fewer(line.slice(0, at + 1), off).slice(0, -1), ...fewer(line.slice(at), off)];
}

/** A closed curve that goes through the middle of each side and bends at the corners. On a long side it bends only near its ends. */
function curve(corners) {
  const points = corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (t) => [a[0] + ((b[0] - a[0]) * t) / long, a[1] + ((b[1] - a[1]) * t) / long];
    return long > 4 * ROUND ? [a, at(2 * ROUND), at(long - 2 * ROUND)] : [a];
  });
  // From one place to the next, in tenths, so that nothing adds up.
  const tenth = (a) => Math.round(10 * a), half = (a, b) => [tenth((a[0] + b[0]) / 2), tenth((a[1] + b[1]) / 2)], write = (list) => list.map((a) => a / 10).join(" ").replace(/\b0\./g, ".").replaceAll(" -", "-");
  let now = half(points.at(-1), points[0]);
  const begin = `M${write(now)}`;
  return `${begin}q${points.map((p, i) => {
    const bend = p.map(tenth), to = half(p, points[(i + 1) % points.length]), step = write([bend[0] - now[0], bend[1] - now[1], to[0] - now[0], to[1] - now[1]]);
    now = to;
    return step;
  }).join(" ").replaceAll(" -", "-")}z`;
}

const lines = Object.entries(VIEWS).map(([mould, view]) => {
  const { field, low, high } = MOULD_FIELDS[mould], middle = (low[1] + high[1]) / 2, jelly = around(sight(field, view, middle)), honey = around(sight(coreField(CORES[mould]), view, middle));
  const xs = jelly.map(([x]) => x), ys = jelly.map(([, y]) => y), [left, right, foot, top] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], size = (BOX - 3) / Math.max(right - left, top - foot);
  // The page counts downwards.
  const put = (line) => {
    const placed = line.map(([x, y]) => [BOX / 2 + size * (x - (left + right) / 2), BOX / 2 - size * (y - (foot + top) / 2)]), half = Math.floor(placed.length / 2);
    return curve([...fewer(placed.slice(0, half + 1), OFF).slice(0, -1), ...fewer([...placed.slice(half), placed[0]], OFF).slice(0, -1)]);
  };
  return `  ${mould}: ["${put(jelly)}", "${put(honey)}"],`;
});
writeFileSync(resolve(import.meta.dirname, "../src/thin/page/outlines.ts"), `import type { MouldId } from "../../core/types.ts";

/** Each shape as one knows it best, and the honey in it, in a box of ${BOX} by ${BOX}. Made by scripts/outlines.mjs from the moulds. */
export const OUTLINES: Partial<Record<MouldId, readonly [jelly: string, honey: string]>> = {
${lines.join("\n")}
};
`);
