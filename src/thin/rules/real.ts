/** Plays runs with players made of code on the bench with real jelly, for `node src/thin/rules/real.mjs`. */
import { parentPort } from "node:worker_threads";
import { JellyBench, type Scene } from "../bench";
import type { Spot } from "../contract";
import { createPlayer, HANDS, NERVES, type Nerve, type Skill } from "./players";
import { random } from "./random";
import { PICTURES, playRun, used, type Picture, type Report } from "./runs";
import { RealTable } from "./table";

const nobody: Scene = { addBody() {}, updateBody() {}, removeBody() {}, setLiquids() {} };

/** A bench of its own for each run. */
function tableOf(half: Spot): RealTable {
  const bench = new JellyBench(nobody);
  bench.resize(half);
  return new RealTable(bench);
}

export interface RealJob {
  readonly skill: Skill;
  readonly cuts: number;
  /** Goes on after that when the ring is closed so far. */
  readonly ring?: number;
  readonly picture: Picture;
  readonly seed: number;
  readonly first: boolean;
}

parentPort?.on("message", ({ skill, cuts, ring, picture, seed, first }: RealJob) => {
  const nerve: Nerve = { ...NERVES.daring, cuts, ...(ring && { ring }) }, { half, pixels, isFinger } = PICTURES[picture];
  const player = createPlayer(HANDS[isFinger ? "thumb" : "mouse"][skill], nerve, pixels, random(seed, 7));
  const report: Report = playRun(player, seed, picture, { bench: tableOf(half), longest: 400, keep: first ? { read: () => null, write() {} } : used });
  parentPort!.postMessage(report);
});
