import { expect, it, vi } from "vitest";
import type { GameEvent } from "../contract";
import type { Output } from "./mix";
import { Score } from "./score";
import { note, pitch } from "./song";
import { burst, keep, script, shave, skins, start } from "./takes";

function rig() {
  const out = { play: vi.fn<Output["play"]>(), quiet: vi.fn(), duck: vi.fn(), cancel: vi.fn(), blade: vi.fn() };
  const score = new Score(out, 493);
  const frame = (time: number, ...events: GameEvent[]) => score.hear(events, time);
  return { out, frame, voices: out.play.mock.calls };
}

it("hits immediately, with an independent edge, weight and tuned note", () => {
  const { frame, voices } = rig();
  skins.forEach((mm, i) => frame(i, shave(mm, i * 4, i * 0.03)));
  const cuts = voices.filter(v => v[0] === "shear");
  expect(cuts.map(v => v[1])).toEqual(skins.map((_, i) => i));
  expect(cuts[0][3]).toBeLessThan(cuts.at(-1)![3]);
  const body = voices.filter(v => v[0] === "body");
  expect(body[0][3]).toBeGreaterThan(body.at(-1)![3]);
  expect(body[0][2]).toBeLessThan(body.at(-1)![2]);
  expect(skins.map(note)).toEqual([0, 2, 7, 9, 12, 14, 19, 23]);
  expect(voices.find(v => v[5] === 4 && v[0] === "crystal")![1]).toBe(1);
});

it("keeps the danger of the thinnest side after a thick cut and brings the heart closer with the pot", () => {
  function beat(skin: number, level: number) {
    const { frame, voices } = rig();
    frame(0, start, { ...shave(16), thinnest: skin }, { kind: "dare", level });
    for (let i = 1; i < 240; i++) frame(i / 60);
    return voices.filter(v => v[0] === "heart" && v[3] === 1);
  }
  expect(beat(16, 0)).toHaveLength(0);
  const near = beat(0.3, 0), closer = beat(0.3, 1);
  expect(near.length).toBeGreaterThan(0);
  expect(closer[0][2]).toBeGreaterThan(near[0][2]);
  expect(closer[1][1]).toBeLessThan(near[1][1]);
});

it("holds back the major third, then gives larger pots a wider chord and peeled a second ascent", () => {
  function resolve(gain: number, peeled = false) {
    const { frame, voices, out } = rig();
    frame(0, start, shave(1));
    frame(0.5, keep(gain, peeled));
    expect(out.cancel).toHaveBeenCalledWith("pulse", 0.5);
    expect(voices.some(v => v[1] < 0.5 && v[3] === pitch(4))).toBe(false);
    const chord = voices.filter(v => v[6] === "chord");
    expect(chord.some(v => v[3] === pitch(4))).toBe(true);
    return chord.length;
  }
  expect(resolve(35)).toBeLessThan(resolve(3100));
  expect(resolve(3100)).toBeLessThan(resolve(3100, true));
});

it("lets the burst breathe and starts again within half a second, even on an instant retry", () => {
  for (const retry of [true, false]) {
    const { frame, voices, out } = rig();
    frame(0, start, shave(1));
    voices.length = 0;
    frame(1, burst, { ...start, phase: "over" });
    frame(1.1, { kind: "splash", at: burst.at, liquid: "honey", strength: 1, time: 1.1 });
    if (retry) frame(1.2, start);
    for (let i = 13; i <= 60; i++) frame(1 + i / 60);
    expect(out.quiet).toHaveBeenCalledTimes(1);
    expect(voices.filter(v => v[0] === "snap")).toHaveLength(1);
    expect(voices.filter(v => v[0] === "drip")).toHaveLength(1);
    const first = voices.find(v => v[6] === "music")![1];
    expect(first).toBeGreaterThan(1.4);
    expect(first).toBeLessThan(1.5);
  }
});

it("does not catch up a stalled clock with a pile of missed beats", () => {
  const { frame, voices } = rig();
  frame(0, start, shave(0.3));
  voices.length = 0;
  frame(400);
  expect(voices.length).toBeLessThan(7);
  expect(voices.every(v => v[1] >= 400)).toBe(true);
});

it("renders the scripted minute with two landings and one fatal cut", () => {
  const { frame, voices } = rig();
  const run = script("run");
  expect(run).toHaveLength(3600);
  run.forEach((events, i) => frame(i / 60, ...events));
  expect(voices.filter(v => v[0] === "land")).toHaveLength(2);
  expect(voices.filter(v => v[0] === "snap")).toHaveLength(1);
});

it("keeps the first note and its danger when the shave itself starts the run", () => {
  const { frame, voices, out } = rig();
  frame(0, { ...start, phase: "ready" });
  out.cancel.mockClear();
  frame(1, shave(0.3), start, { kind: "dare", level: 0.1 });
  expect(out.cancel).not.toHaveBeenCalledWith("ring", 1);
  expect(voices.some(v => v[0] === "heart")).toBe(true);
  expect(voices.some(v => v[0] === "rub")).toBe(true);
});

it("brings two glass edges together and saves the last semitone for the full ring", () => {
  const { frame, voices } = rig();
  const pot = { kind: "pot", pot: 40, gain: 0, at: burst.at, can: true, word: null, times: 2, skin: 1 } as const;
  frame(0, start, pot);
  frame(1, { ...pot, ring: 0.16 });
  frame(2, { ...pot, ring: 0.54 });
  frame(3, { ...pot, ring: 0.91 });
  frame(4, { ...pot, ring: 0.93 });
  frame(5, { ...pot, ring: 1 }, keep(1500, true));
  const rim = voices.filter(v => v[0] === "rim");
  expect(rim.map(v => Math.floor(v[1]))).toEqual([1, 2, 2, 3, 3, 5]);
  expect(rim[1][3]).toBeGreaterThan(rim[0][3]);
  expect(rim[3][3]).toBeCloseTo(pitch(11));
  expect(rim[4][1] - rim[3][1]).toBeLessThan(rim[2][1] - rim[1][1]);
  expect(rim[5][3]).toBeCloseTo(pitch(12));
  expect(rim[5][4]).toBe(0);
});

it("leaves the ring open on a manual keep and starts low on the next jelly", () => {
  const { frame, voices } = rig();
  const pot = { kind: "pot", pot: 30, gain: 10, at: burst.at, can: true, word: null, times: 2, skin: 1 } as const;
  frame(0, start, { ...pot, ring: 0.98 });
  frame(1, keep(80));
  frame(2, { ...pot, ring: 0.22 });
  const rim = voices.filter(v => v[0] === "rim");
  expect(rim.every(v => v[3] < pitch(12))).toBe(true);
  expect(rim.at(-1)![3]).toBeLessThan(1);
});

it("gives a score record one flourish even when three records fall at once", () => {
  const { frame, voices } = rig();
  const record = { kind: "record", what: "score", value: 820, before: 800 } as const;
  frame(1, keep(820), record, { ...record, what: "pot" }, { ...record, what: "skin" });
  const gold = voices.filter(v => v[0] === "gold");
  expect(gold.map(v => Math.sign(v[4]))).toEqual([-1, 1]);
  expect(voices.some(v => v[6] === "ring")).toBe(false);
});

it("celebrates only a beaten best when the score comes up, and lets the player skip it", () => {
  for (const best of [0, 500, 700, 900]) {
    const { frame, voices, out } = rig();
    frame(0, { ...start, best });
    frame(1, burst, { ...start, phase: "over", best: Math.max(best, 700), score: 700 });
    const gold = voices.filter(v => v[0] === "gold");
    expect(gold).toHaveLength(best === 500 ? 2 : 0);
    expect(gold.every(v => v[1] >= 1.9 && v[6] === "chord")).toBe(true);
    frame(1.3, { ...start, phase: "ready" });
    expect(out.cancel).toHaveBeenCalledWith("chord", 1.3);
  }
});

it("counts a learner's spilled pot backwards after the silence, leaving a normal burst alone", () => {
  const lost = { kind: "lost", deep: 0.4, pot: 1369, score: 0, at: burst.at } as const;
  const { frame, voices } = rig();
  frame(0, burst, lost);
  const spill = voices.filter(v => v[6] === "count");
  expect(spill.map(v => v[0])).toEqual(["pearl", "pearl", "pearl", "pearl", "drip"]);
  expect(spill.map(v => v[3])).toEqual([1, -1, -3, -5].map(pitch).concat(0.76));
  expect(spill[0][1]).toBeGreaterThan(0.5);
  voices.length = 0;
  frame(2, start);
  frame(3, burst, { ...lost, pot: 0 });
  frame(5, start);
  frame(6, burst, lost, { ...start, phase: "over" });
  expect(voices.some(v => v[6] === "count")).toBe(false);
});

it("plays the daily opening once and lets the first cut speak over it", () => {
  const { frame, voices } = rig();
  frame(0, { ...start, phase: "ready" });
  expect(voices.some(v => v[6] === "chord")).toBe(false);
  frame(1, { ...start, phase: "ready", daily: true });
  frame(1.25, shave(2), { ...start, daily: true });
  const bells = voices.filter(v => v[0] === "rim");
  expect(bells.map(v => v[3])).toEqual([-5, 0, 7, 2].map(pitch));
  expect(voices.find(v => v[0] === "shear")?.[1]).toBe(1.25);
});

it("marks each shape with its own figure and leaves room for the peel", () => {
  const { frame, voices } = rig();
  frame(0, { ...keep(480), shapeRecord: "duck" });
  frame(2, { ...keep(810, true), shapeRecord: "heart" });
  const notes = voices.filter(v => v[6] === "ring");
  expect(notes.map(v => v[3])).toEqual([7, 9, 4, 9, 9, 4].map(pitch));
  expect(notes[3][1]).toBeGreaterThan(2.74);
});

it("lets the score take precedence even when the record for the shape arrives first", () => {
  const { frame, voices } = rig();
  frame(0, { ...keep(480), shapeRecord: "duck" }, { kind: "record", what: "pot", value: 480, before: 310 },
    { kind: "record", what: "score", value: 480, before: 340 });
  expect(voices.filter(v => v[0] === "gold")).toHaveLength(2);
  expect(voices.some(v => v[6] === "ring")).toBe(false);
});
