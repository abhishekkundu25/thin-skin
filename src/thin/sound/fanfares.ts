import type { MouldId } from "../../core/types";
import type { Output } from "./mix";
import { pitch } from "./song";

// Each mould stamps a short figure on the keep chord.
const turns: Partial<Record<MouldId, [number, number, number]>> = {
  dome: [0, 7, 4], cube: [4, 4, 12], pudding: [7, 4, 7], heart: [9, 9, 4],
  bear: [-5, 0, 4], duck: [7, 9, 4], star: [4, 12, 16], egg: [0, 4, 0],
  bunny: [9, 12, 7], octopus: [0, 9, 7], wheel: [7, 12, 7], ring: [12, 4, 12], wedge: [12, 9, 4],
};

export function stamp(out: Output, at: number, mould: MouldId) {
  const notes = turns[mould] ?? [0, 4, 7];
  out.play("pearl", at, 0.137, pitch(notes[0]), -0.28, 3, "ring");
  out.play("pearl", at + 0.097, 0.155, pitch(notes[1]), 0.28, 3, "ring");
  out.play("crystal", at + 0.236, 0.147, pitch(notes[2]), 0, 3, "ring");
}

export function today(out: Output, at: number) {
  // An open fifth wakes up under two pairs of bells.
  out.play("rub", at, 0.124, pitch(7), 0, 2, "chord");
  for (const [i, n] of [-5, 0, 7, 2].entries()) {
    out.play("rim", at + [0, 0.15, 0.47, 0.62][i], 0.147 - 0.013 * i, pitch(n), -0.42 + 0.28 * i, 3, "chord");
  }
}

export function feast(out: Output, at: number, finale: boolean) {
  // A quick turn at the keep. Spread it out when the score rolls up at the end.
  const beat = finale ? 0.27 : 0.095;
  if (finale) {
    out.play("land", at, 0.35, 1, 0, 4, "chord");
    for (const [i, n] of [-5, 0, 4, 7].entries()) {
      out.play("felt", at + i * 0.059, 0.187, pitch(n), 0.42 - 0.28 * i, 3, "chord");
    }
  }
  for (const [i, n] of [9, 7, 4, 12].entries()) {
    out.play("crystal", at + beat * i, finale ? 0.178 : 0.128, pitch(n), -0.45 + 0.3 * i, 3, "chord");
  }
  out.play("gold", at + 2 * beat, 0.139, 1, -0.76, 2, "chord");
  out.play("gold", at + 3 * beat, 0.121, 1.002, 0.76, 2, "chord");
}
