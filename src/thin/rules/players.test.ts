import { describe, expect, it } from "vitest";
import type { GameEvent } from "../contract.ts";
import { createFlatBench } from "./flat.ts";
import { createPlayer, HANDS, NERVES, type Nerve, type Skill } from "./players.ts";
import { random } from "./random.ts";
import { createRules, gripOf } from "./rules.ts";
import { PICTURES, playRun, used, type Picture } from "./runs.ts";
import { TUNING, type Tuning } from "./tuning.ts";

const FRAME = 1 / 60;
const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const handOf = (picture: Picture, skill: Skill) => HANDS[picture === "phone" ? "thumb" : "mouse"][skill];

/** What part of beginners keep a jelly on which they have first made so many cuts that were too thick. */
function winners(picture: Picture, tuning: Tuning, scratches: number, tries = 30): number {
  const { half, pixels, isFinger } = PICTURES[picture], hand = handOf(picture, "beginner");
  let won = 0;
  for (let seed = 0; seed < tries; seed++) {
    const bench = createFlatBench(half), rules = createRules(used, tuning), dice = random(seed, 3);
    const afraid = createPlayer(hand, { ...NERVES.fearful, inside: 1.8 }, pixels, dice), patient = createPlayer(hand, NERVES.patient, pixels, dice);
    let heard: readonly GameEvent[] = [], thick = 0, time = 0, isOver = false;
    rules.start(seed, half, gripOf(pixels, isFinger));
    while (!isOver && time < 300) {
      const { commands, events } = rules.step(FRAME, heard);
      for (const command of commands) bench.do(command);
      for (const event of events) if (event.kind === "pot" && !event.gain) thick++;
      const player = thick < scratches ? afraid : patient;
      afraid.hear(events);
      patient.hear(events);
      if (player.play(bench, FRAME)) rules.keep();
      heard = bench.step(FRAME);
      time += FRAME;
      isOver = heard.some(({ kind }) => kind === "burst") || rules.tally.kept > 0;
    }
    won += rules.tally.kept;
  }
  return won / tries;
}

describe("a jelly can always be won by a beginner", () => {
  /** A run that is as hot as it gets from its first jelly on. */
  const hot: Tuning = { ...TUNING, line: { ...TUNING.line, first: TUNING.line.last, hot: TUNING.line.last } };
  for (const picture of ["phone", "computer"] as const) {
    it(`on a ${picture}, also after many cuts that were too thick`, () => {
      expect(winners(picture, TUNING, 0)).toBeGreaterThan(0.9);
      expect(winners(picture, TUNING, 8)).toBeGreaterThan(0.85);
    });
    it(`on a ${picture}, also where lines are as near as they ever get`, () => {
      expect(winners(picture, hot, 3)).toBeGreaterThan(0.5);
    });
  }
});

describe("the best nerve is in the middle", () => {
  // Who creeps would play for a quarter of an hour. Three minutes are enough to see what it brings.
  const points = (nerve: Nerve, skill: Skill) =>
    mean(Array.from({ length: 16 }, (_, i) => playRun(createPlayer(handOf("phone", skill), nerve, PICTURES.phone.pixels, random(i, 7)), 1000 + i, "phone", { longest: 180 }).score));

  it("and no trick beats it", () => {
    const daring = points(NERVES.daring, "average");
    for (const [name, part] of [["early", 0.6], ["never", 0.7], ["fearful", 0.6], ["creeping", 0.5], ["smallest", 1]] as const) expect(points(NERVES[name], "average"), name).toBeLessThan(part * daring);
  }, 30_000);

  it("and a steadier hand always makes visibly more", () => {
    const [beginner, average, good] = (["beginner", "average", "good"] as const).map((skill) => points(NERVES.daring, skill)) as [number, number, number];
    expect(average).toBeGreaterThan(1.6 * beginner);
    expect(good).toBeGreaterThan(1.4 * average);
  }, 30_000);
});
