import type { GameEvent } from "../contract";

const at = { x: 0.34, y: 0.33 };
const from = { x: -1.6, y: 0.54 };
const to = { x: 1.6, y: 0.15 };
const jelly = { at, time: 0, id: 1, liquid: "honey", flavour: "gold" } as const;
export const start = { kind: "run", phase: "start", score: 0, best: 0, kept: 0 } as const;
export const hung = { ...jelly, kind: "hung", skin: 17 } as const;
export const burst = { ...jelly, kind: "burst", from, to, speed: 18, deep: 0.4, thinnest: 0.38 } as const;
const record = { kind: "record", what: "skin", value: 0.21, before: 0.38 } as const;

export function shave(skin: number, speed = 18, slice = 0.09) {
  return { ...jelly, kind: "shave", from, to, speed, slice, stroke: 1, left: 0.7,
    skin, before: skin * 2, thinnest: skin, bare: 0, wobble: 0 } as const;
}

export function keep(gain: number, peeled = false) {
  return { kind: "kept", at, gain, peeled, score: gain, thinnest: 1.1 } as const;
}

function pot(gain: number, skin: number, times = 2) {
  return { kind: "pot", at, gain, skin, pot: gain * 2, times, can: skin < 6, word: null } as const;
}

const high = { kind: "record", what: "score", value: 3220, before: 1870 } as const;

const solo = {
  thick: shave(20), thin: shave(0.3), slow: shave(3, 3), fast: shave(3, 35),
  sliver: shave(3, 18, 0.005), wide: shave(3, 18, 0.22),
  small: keep(32), large: keep(3100), peeled: keep(3100, true), burst, hung, record, high,
  daily: { ...start, phase: "ready", daily: true },
  shape: { ...keep(480), shapeRecord: "duck" },
  past: { kind: "past", time: 0, at, stroke: 1 },
  gush: { ...jelly, kind: "gush", strength: 1 }, splash: { ...jelly, kind: "splash", strength: 0.5 },
  count: pot(1253, 0.5),
} satisfies Record<string, GameEvent>;

export const takes = [...Object.keys(solo), "button", "denied", "blade", "phrase", "ring", "peel", "best", "feast", "spill", "stakes", "music", "run"];
export const skins = [20, 10, 5, 2.5, 1.25, 0.625, 0.3125, 0.2];

export function script(name: string) {
  const seconds = name === "run" || name === "music" ? 60 : name === "stakes" ? 24
    : ["phrase", "ring", "peel"].includes(name) ? 11 : name === "stress" ? 10 : name === "best" ? 8 : 4;
  const frames = Array.from({ length: seconds * 60 }, (): GameEvent[] => []);
  const add = (t: number, ...events: GameEvent[]) => frames[Math.round(t * 60)].push(...events);
  function blade(t: number, speed: number) {
    for (let i = 0; i < 7; i++) {
      add(t - (5 - i) / 60, { kind: "blade", at: { x: i * 0.43 - 1.2, y: 0 }, time: t, speed });
    }
  }
  if (Object.hasOwn(solo, name)) add(0.2, solo[name as keyof typeof solo]);
  else if (name === "blade") blade(0.3, 32);
  else if (name === "phrase") skins.forEach((mm, i) => add(0.25 + 1.2 * i, shave(mm)));
  else if (name === "ring" || name === "peel") {
    const play = name === "peel";
    if (play) add(0, start, hung);
    for (let i = 1; i <= 8; i++) {
      const ring = i / 8, mm = 6 * 2 ** (-4 * ring);
      if (play) add(i, shave(mm), { kind: "dare", level: ring });
      add(i, { ...pot(play ? 30 * i : 0, mm, i + 1), ring, can: true });
    }
    if (play) add(8, keep(1620, true));
  } else if (name === "best") {
    add(0, { ...start, best: high.before });
    add(0.5, keep(high.value), high, record);
    add(2.5, hung);
    add(4, burst, { kind: "lost", deep: burst.deep, pot: 0, score: high.value, at },
      { ...start, phase: "over", score: high.value, best: high.value, kept: 1 });
    add(6.7, { ...start, phase: "ready", best: high.value });
  } else if (name === "feast") {
    add(0.2, shave(0.3), { ...pot(210, 0.3), ring: 1 }, { ...keep(4200, true), shapeRecord: "star" }, record, high);
  } else if (name === "spill") {
    add(0.2, burst, { kind: "lost", pot: 1369, deep: burst.deep, score: 0, at });
  } else if (name === "stakes") {
    add(0, start);
    skins.forEach((mm, i) => add(3 * i, shave(mm), { kind: "dare", level: i / 7 }));
  } else if (name === "run" || name === "music") {
    add(0, { ...start, phase: "ready" });
    for (let j = 0; j < 3; j++) {
      const begin = [0, 17, 37][j];
      const cuts = [[12, 6, 4, 1.9, 1.1], [10, 7, 3.9, 1.6, 0.87, 0.44], [11, 5, 3, 1.6, 0.66, 0.3, 0.21]][j];
      add(begin, { kind: "heat", level: j * 0.38 }, { kind: "dare", level: 0 }, { ...hung, id: j + 1 });
      add(begin + 2.25, solo.past);
      cuts.forEach((mm, i) => {
        const t = begin + [1.3, 3.8, 6.2, 9.7, 13.8, 16.1, 18.1][i];
        const speed = [19, 9, 31, 11, 22, 6, 27][i];
        blade(t, speed);
        add(t, { ...shave(mm, speed, 0.19 / (i + 1)), id: j + 1, at: { x: i % 2 ? -0.57 : 0.49, y: 0.16 } },
          ...(!i && !j ? [start] : []), { ...pot(Math.round(30 * (i + 1) / mm), mm, i + 2), ring: 0.83 * (i + 1) / cuts.length },
          { kind: "dare", level: (i + 1) / (cuts.length + 1) });
        add(t + 0.62, solo.splash);
      });
    }
    add(15.9, keep(256));
    add(35.4, keep(1158), { ...record, what: "pot", value: 1158 });
    add(55.1, record);
    blade(57.6, 25);
    add(57.6, burst, { kind: "lost", deep: 0.4, pot: 1582, score: 1414, at },
      { ...start, phase: "over", score: 1414, best: 1414, kept: 2 });
    add(57.9, solo.gush);
  } else if (name === "stress") {
    add(0, start, { kind: "heat", level: 1 }, { kind: "dare", level: 1 });
    for (let i = 0; i < 96; i++) {
      const t = 0.15 + i / 10;
      blade(t, 30);
      add(t, shave(skins[i % 8], 33), solo.count, solo.splash);
    }
  } else if (name !== "button" && name !== "denied") throw Error("Unknown take " + name);
  return frames;
}
