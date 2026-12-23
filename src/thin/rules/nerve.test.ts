import { expect, it } from "vitest";
import { many, mean, type Job } from "./crowd.ts";
import { HANDS, NERVES, type Nerve, type Skill } from "./players.ts";
import type { Picture, Report } from "./runs.ts";

/** Who creeps would play for a quarter of an hour. Three minutes are enough to see what it brings. */
const job = (nerve: Nerve, picture: Picture, skill: Skill): Job => ({ hand: HANDS[picture === "phone" ? "thumb" : "mouse"][skill], nerve, picture, longest: 180 });
const points = (reports: readonly Report[]) => mean(reports.map(({ score }) => score));

// Scores differ so much from run to run that these need many of them. `node src/thin/rules/tune.ts` knows it better still.
it("no trick beats honest daring", async () => {
  const [daring, never] = (await many([job(NERVES.daring, "phone", "average"), job(NERVES.never, "phone", "average")], 160)).map(points) as [number, number], tricks = [["early", 0.6], ["fearful", 0.6], ["creeping", 0.5], ["smallest", 1]] as const;
  expect(never).toBeLessThan(0.9 * daring);
  (await many(tricks.map(([name]) => job(NERVES[name], "phone", "average")), 30)).forEach((reports, i) => expect(points(reports), tricks[i]![0]).toBeLessThan(tricks[i]![1] * daring));
}, 60_000);

it("the steadiest hand could peel jelly after jelly, and does not get more for that than for keeping in time", async () => {
  const [reader, never] = (await many([NERVES.reader, NERVES.never].map((nerve) => job(nerve, "computer", "good")), 500)).map(points) as [number, number];
  expect(never).toBeLessThan(0.95 * reader);
  for (const reports of await many([NERVES.early, NERVES.fearful].map((nerve) => job(nerve, "computer", "good")), 20)) expect(points(reports)).toBeLessThan(0.4 * reader);
}, 60_000);

it("who looks at the ring does about as well as who only counts, and peels far more", async () => {
  for (const picture of ["phone", "computer"] as const) {
    const [counts, looks] = (await many([{ ...NERVES.reader, ring: 1 }, NERVES.reader].map((nerve) => job(nerve, picture, "good")), 100)) as [Report[], Report[]], peels = (list: readonly Report[]) => list.filter(({ jellies }) => jellies.some(({ peeled }) => peeled)).length;
    expect(points(looks), picture).toBeGreaterThan(0.8 * points(counts));
    expect(peels(looks), picture).toBeGreaterThan(1.4 * peels(counts));
    expect(peels(looks), picture).toBeGreaterThan(50);
  }
}, 60_000);

it("a steadier hand always makes visibly more", async () => {
  const [beginner, average, good] = (await many((["beginner", "average", "good"] as const).map((skill) => job(NERVES.daring, "phone", skill)), 80)).map(points) as [number, number, number];
  expect(average).toBeGreaterThan(1.6 * beginner);
  expect(good).toBeGreaterThan(1.4 * average);
}, 60_000);
