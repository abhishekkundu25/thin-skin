import { expect, it } from "vitest";
import { JellyBench } from "../bench/bench";
import { RealTable } from "./table";

it("foresees where the honey will be, as people feel how something swings and turns", () => {
  const table = new RealTable(new JellyBench({ addBody() {}, updateBody() {}, removeBody() {}, setLiquids() {} })), wait = (frames: number) => Array.from({ length: frames }, () => table.step(1 / 60));
  table.do({ kind: "hang", order: { id: 1, mould: "duck", flavour: "lime", liquid: "honey", size: 2.5, turn: 0.2, lean: 0.4, swing: 0.6, beat: 0.35 } });
  wait(90);
  for (let i = 0; i < 6; i++) {
    const foreseen = table.look(0.5)!.honey;
    wait(30);
    // In metres. A tenth of one is a millimetre of skin.
    expect(Math.max(...table.look()!.honey.map((at, k) => Math.abs(at - foreseen[k]!)))).toBeLessThan(0.05);
  }
});
