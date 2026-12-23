import { expect, it } from "vitest";
import { makeBank, rate } from "./bank";

const bank = makeBank(1234567);

it("makes finite normalized voices that start and finish in silence", () => {
  for (const [name, versions] of Object.entries(bank)) {
    for (const samples of versions) {
      const peak = samples.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
      expect(peak, name).toBeCloseTo(1, 5);
      if (name === "air") continue;
      expect(samples[0], name).toBeCloseTo(0, 4);
      expect(samples.at(-1), name).toBeCloseTo(0, 4);
    }
  }
});

it("starts both kinds of cut within three milliseconds", () => {
  for (const a of [...bank.shear, ...bank.snap]) {
    const energy = a.slice(0, rate * 0.003).reduce((sum, x) => sum + x * x, 0);
    expect(Math.sqrt(energy / (rate * 0.003))).toBeGreaterThan(0.06);
  }
});

it("makes different strands with repeatable attacks", () => {
  const heads = (a: Float32Array[]) => a.map(s => Array.from(s.slice(0, 96)));
  expect(heads(bank.shear)).toEqual(heads(makeBank(1234567).shear));
  expect(new Set(bank.shear.map(s => s[48])).size).toBe(bank.shear.length);
});
