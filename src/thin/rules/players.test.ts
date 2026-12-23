import { describe, expect, it } from "vitest";
import type { GameEvent } from "../contract.ts";
import { createFlatBench } from "./flat.ts";
import { createPlayer, HANDS, NERVES, type Skill } from "./players.ts";
import { random } from "./random.ts";
import { createRules, gripOf } from "./rules.ts";
import { PICTURES, used, type Picture } from "./runs.ts";
import { TUNING, type Tuning } from "./tuning.ts";

const FRAME = 1 / 60;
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
