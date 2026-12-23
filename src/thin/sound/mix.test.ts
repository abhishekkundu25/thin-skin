import { afterEach, expect, it, vi } from "vitest";
import { makeBank } from "./bank";
import { Mixer } from "./mix";
import type { Command } from "./player";

const bank = makeBank(3);

function mixer() {
  const sent: Command[] = [];
  class Node {
    gain = { cancelScheduledValues() {}, setTargetAtTime() {} };
    port = { postMessage(batch: Command[]) { sent.push(...structuredClone(batch)); } };
    connect(node: Node) { return node; }
    start() {}
  }
  for (const name of ["Gain", "ChannelSplitter", "ChannelMerger", "WaveShaper", "BiquadFilter", "Delay",
    "StereoPanner", "AudioWorklet", "AudioBufferSource"]) vi.stubGlobal(name + "Node", Node);
  const ctx = { createBuffer: () => ({ copyToChannel() {} }) } as unknown as BaseAudioContext;
  return { mix: new Mixer(ctx, bank, 3, true), sent };
}

afterEach(() => vi.unstubAllGlobals());

it("keeps 36 voices, reserving a place for the next shave by stealing the oldest low priority note", () => {
  const { mix, sent } = mixer();
  for (let i = 0; i < 36; i++) mix.play("felt", 0, 1, 1, 0, 2, "music");
  mix.play("drip", 0, 1, 1, 0, 0);
  mix.play("shear", 0, 1, 1, 0, 5);
  mix.flush();
  expect(sent).toHaveLength(36);
  expect(sent[0]).toMatchObject({ id: 1, bus: 0 });
  expect(sent.at(-1)).toMatchObject({ name: "shear", bus: 1 });
  mix.play("snap", mix.frame(0.01), 1, 1, 0, 6);
  mix.flush();
  expect(sent[36]).toEqual({ id: 1, stop: 0.01 });
});

it("freezes playing and pending voices on their own clock, including a second pause", () => {
  const { mix, sent } = mixer();
  mix.play("felt", 0, 1, 1.5, 0, 4, "music");
  mix.play("pearl", 1, 1, 1, 0, 2, "count");
  mix.flush();
  mix.pause(0.25);
  mix.resume(2);
  mix.pause(2.25);
  mix.resume(4);
  expect(mix.frame(4)).toBeCloseTo(0.5);
  expect(sent.at(-2)).toMatchObject({ at: 4, name: "felt", pos: 24000 });
  expect(sent.at(-1)).toMatchObject({ at: 4.5, name: "pearl", pos: 0 });
  mix.cancel("count", 0.5);
  mix.flush();
  expect(sent.at(-1)).toEqual({ id: 5, stop: 4 });
});
