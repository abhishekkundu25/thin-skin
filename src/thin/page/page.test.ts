import { expect, test } from "vitest";
import type { GameEvent } from "../contract.ts";
import { boxOf, sizeOf } from "../rules/levels.ts";
import { lengthOf, standOf as stripOf } from "./digits.ts";
import { Flow, TIMES } from "./flow.ts";
import { setLine } from "./letters.ts";
import { Pulse } from "./phone.ts";
import { fitted, nextTo, pixelsOf, shapeOf, zoomOf } from "./places.ts";
import { readSettings, safely, writeSettings } from "./settings.ts";
import type { News, Tally } from "../rules/records.ts";
import { begin, Help, inMillimetres, missed, newsOf, peeling, stakes } from "./words.ts";

const FRAME = 1 / 60;

function runs() {
  const said: string[] = [], flow = new Flow({ words: () => void said.push("words"), next: () => void said.push("next") });
  return { flow, said, wait: (seconds: number) => { for (let t = 0; t < seconds; t += FRAME) flow.step(FRAME); } };
}

test("after a burst the words come, and then the next jelly by itself", () => {
  const { flow, said, wait } = runs();
  wait(5);
  flow.start();
  wait(60);
  expect(said).toEqual([]);
  flow.over();
  wait(TIMES.words + 0.05);
  expect(said).toEqual(["words"]);
  wait(TIMES.next - TIMES.words);
  expect(said).toEqual(["words", "next"]);
  expect(flow.scene).toBe("ready");
});

test("one touch brings the next jelly at once, but not the one that has just cut", () => {
  const { flow, said, wait } = runs();
  flow.start();
  flow.over();
  expect(flow.touch()).toBe(false);
  wait(TIMES.deaf + 0.02);
  expect(flow.touch()).toBe(true);
  // The words are never left out.
  expect(said).toEqual(["words", "next"]);
  expect(flow.touch()).toBe(false);
  // From the burst until the jelly hangs there it is less than a second.
  expect(TIMES.deaf + 0.36).toBeLessThan(1);
});

test("a number is told in tenths, below one in hundredths, and what is there is never nothing", () => {
  expect([12.34, 3, 1.04, 0.996, 0.994, 0.5, 0.021, 0.004].map(inMillimetres)).toEqual(["12.3", "3.0", "1.0", "1.0", "0.99", "0.50", "0.02", "0.01"]);
});

const tally = (more: Partial<Tally> = {}): Tally => ({ score: 900, skin: 0.5, pot: 400, cuts: 9, kept: 3, lost: 50, deep: 0.42, farther: 0.73, pays: 606, ring: 0, toGift: 1, gift: "cherry", news: [], row: [], burst: null, ...more });

test("the end names the nearest thing to go for, never one that is far away", () => {
  const says = (more: Partial<Tally>, best: number) => new Help(() => 10).end(tally(more), { score: best }, {}).goal;
  expect(new Help(() => 10).end(tally(), { score: 700 }, {})).toMatchObject({ goal: "New best, 200 above the old one", isReached: true });
  expect(says({ lost: 300 }, 1100)).toBe("Keep would have made it a new best");
  expect(says({ score: 900, lost: 0 }, 900)).toBe("1 point short of a new best");
  expect(says({}, 1100)).toBe("200 short of your best");
  // From here on the best is out of reach, and something nearer counts.
  expect(says({}, 1200)).toBe("One more jelly, then red honey ×2");
  expect(says({ toGift: 2, gift: "raspberry" }, 12_000)).toBe("Two more jellies, then blue honey ×2");
  expect(says({ toGift: 0 }, 12_000)).toBe("Keep would have saved the red honey");
  expect(says({ toGift: 0, lost: 0 }, 12_000)).toBe("Keep the red honey after one good cut");
  expect(says({ ring: 0.8 }, 12_000)).toBe("Two more thin sides close the ring");
  expect(says({ ring: 0.93 }, 12_000)).toBe("One more thin side closes the ring");
  // The first run has nothing to beat.
  expect(says({}, 0)).toBe("One more jelly, then red honey ×2");
});

test("and what the last cut would have paid a little farther out, if it was a near miss", () => {
  const how = (more: Partial<Tally>, runs = 10) => new Help(() => runs).end(tally(more), { score: 0 }, {}).how.join(" ");
  expect(how({})).toBe("0.73 mm farther out pays 606");
  expect(how({}, 1)).toBe("0.73 mm farther from the honey pays 606");
  expect(how({ deep: 8.3 })).toBe("8.3 mm farther out next time");
  expect(how({ deep: 8.3 }, 1)).toBe("8.3 mm farther from the honey next time");
});

test("every text says what to do, in a sentence for who is new, and in a word for who knows", () => {
  let runs = 0;
  const help = new Help(() => runs), says = ({ above, millimetres, below }: { above: string; millimetres: number; below: string }) => [above, inMillimetres(millimetres), "mm", below].filter(Boolean).join(" ");
  expect(help.order(true)).toBe("Cut off a slice");
  expect(help.order(false)).toBe("Cut inside the dashed line");
  expect(says(help.counts(3.3, null))).toBe("3.3 mm thinner pays more");
  expect(says(help.tooThick(5.7, 4.4))).toBe("cut 1.3 mm closer to the honey");
  expect(help.end(tally({ lost: 640, score: 100 }), { score: 0 }, {}).goal).toBe("Keep would have saved 640 points");
  runs = 10;
  expect(says(help.counts(3.3, null))).toBe("3.3 mm");
  expect(says(help.counts(0.3, "thin as silk"))).toBe("0.30 mm thin as silk");
  expect(help.order(false)).toBe("Cut inside the line");
  expect(says(help.tooThick(5.7, 4.4))).toBe("cut 1.3 mm closer");
});

test("before a run it is told how to begin, and what comes that is new", () => {
  const says = (runs: number, isTitle: boolean, coming: "octopus" | "ring" | null = null) => begin({ isFirst: runs === 0, isNew: runs < 3, isTitle, isFinger: true, coming });
  expect([says(0, true), says(0, false)]).toEqual(["Swipe off a slice", "Swipe off a slice"]);
  expect([says(1, false, "octopus"), says(3, true, "ring")]).toEqual(["Cut it, then comes the octopus", "Cut it, then comes the crown"]);
  expect([says(2, false), says(9, false), says(9, true)]).toEqual(["Cut it to play again", "", ""]);
});

test("a stroke that has cut nothing is told what to do instead, but not who takes it back on purpose", () => {
  expect([missed("slow", true), missed("slow", false), missed("short", true), missed("short", false)]).toEqual(["Swipe faster", "Swipe faster", "Swipe right through", ""]);
});

test("twice it is told what the ring is for, once it is half closed, and that is all there is to read then", () => {
  const help = new Help(() => 10), told = (ring: number) => help.counts(0.3, "thin as silk", ring);
  expect(told(0.4)).toMatchObject({ below: "thin as silk" });
  expect(told(0.6)).toMatchObject({ below: "cut every side thin: pot ×1.5", isRing: true });
  expect(told(1).below).toBe("thin as silk");
  expect([told(0.7).below, told(0.8).below]).toEqual(["cut every side thin: pot ×1.5", "thin as silk"]);
  // Who has peeled one knows it.
  expect(new Help(() => 1, () => true).counts(0.3, "thin as silk", 0.6)).toEqual({ above: "", millimetres: 0.3, below: "thin as silk" });
});

test("help comes back when somebody fails at the same thing twice, and goes again", () => {
  const help = new Help(() => 10), below = () => help.tooThick(5, 4).below;
  expect([below(), below(), help.order(false)]).toEqual(["closer", "closer to the honey", "Cut inside the dashed line"]);
  help.counts(2, null);
  expect([help.order(false), below()]).toEqual(["Cut inside the line", "closer"]);
  // Twice more was spilled than kept.
  const end = (lost: number, score: number) => help.end(tally({ lost, score }), { score: 9000 }, {}).goal, gift = "One more jelly, then red honey ×2";
  expect([end(500, 100), end(500, 100), end(50, 900), end(500, 100)]).toEqual([gift, "Keep would have saved 500 points", gift, gift]);
});

test("a record that is within reach is told once it would fall, and never one that is none", () => {
  const known = { best: { score: 1000, skin: 0.3, pot: 400 }, shapes: { duck: { skin: 0.6, pot: 90, peeled: false } } };
  const says = (more: Partial<Parameters<typeof stakes>[0]>, records: Parameters<typeof stakes>[1] = known) => stakes({ score: 100, pot: 50, skin: 0.9, mould: "duck", thinnest: Infinity, today: null, ...more }, records);
  expect(says({ score: 700, pot: 300 })).toBeNull();
  expect(says({ score: 700, pot: 301 })).toBe("a new best if you keep it");
  expect(says({ skin: 0.2 })).toBe("your thinnest if you keep it");
  // Something thinner was kept in this run already, so only the shape is left.
  expect(says({ skin: 0.2, thinnest: 0.1 })).toBe("your thinnest duck if you keep it");
  expect(says({ skin: 0.5 })).toBe("your thinnest duck if you keep it");
  expect(says({ skin: 0.5, mould: "bear" })).toBeNull();
  // It is one already, or there was none before.
  expect(says({ score: 1200, pot: 300 })).toBeNull();
  expect(says({ pot: 300, skin: 0.1 }, { best: { score: 0, skin: null, pot: 0 }, shapes: {} })).toBeNull();
});

test("the run of a day has a best of its own to beat, and the first go is there to be sent", () => {
  const best = 9000, says = (score: number, today: number | null, lost = 0) => new Help(() => 10).end(tally({ score, lost }), { score: best }, {}, today).goal;
  expect(says(900, 0)).toBe("Send it: a friend gets the same jellies");
  expect(says(900, 700)).toBe("Your best today, 200 above the last");
  expect(says(900, 1000, 101)).toBe("Keep would have made it your best today");
  expect(says(900, 1000)).toBe("100 short of your best today");
  expect(says(9100, 1000)).toBe("New best, 100 above the old one");
  // Any other run knows nothing of it.
  expect(says(900, null)).toBe("One more jelly, then red honey ×2");
  const now = { score: 700, pot: 400, skin: 0.9, mould: "duck", thinnest: Infinity } as const, records = { best: { score: best, skin: 0.1, pot: 9000 }, shapes: {} };
  expect([stakes({ ...now, today: 1000 }, records), stakes({ ...now, today: 0 }, records), stakes({ ...now, today: null }, records)]).toEqual(["your best today if you keep it", null, null]);
});

test("what is new about a shape is told when it is kept, and the best of it at the end", () => {
  const one = (what: News["what"], mould: News["mould"], value: number): News => ({ what, mould, value }), shapes = { duck: { skin: 0.31, pot: 90, peeled: true }, ring: { skin: 1, pot: 900, peeled: false }, egg: { skin: 1, pot: 9, peeled: false } };
  expect([one("first", "ring", 1), one("peeled", "duck", 0.31), one("skin", "duck", 0.31), one("pot", "ring", 1240)].map(newsOf)).toEqual(["the crown is on your shelf", "your first peeled duck", "your thinnest duck, 0.31 mm", "your best crown, 1\u2009240"]);
  expect([peeling("ring"), peeling(null)]).toEqual(["Your first crown, and ×1.5", "Thin all around pays ×1.5"]);
  const end = (...news: News[]) => new Help(() => 9).end(tally({ news }), { score: 9000 }, shapes);
  expect(end(one("pot", "ring", 1240), one("skin", "duck", 0.31))).toMatchObject({ goal: "Your thinnest duck, 0.31 mm", isReached: true });
  expect(end(one("skin", "duck", 0.31), one("peeled", "duck", 0.31)).goal).toBe("Your first peeled duck, 1 of 13");
  expect(end(one("first", "ring", 1), one("skin", "duck", 0.31)).goal).toBe("The crown is on your shelf, 3 of 13");
  expect(end(one("first", "ring", 1), one("first", "egg", 1)).goal).toBe("2 new shapes on your shelf, 3 of 13");
});

/** What stands on a screen, as `Hud.fit` finds it: where numbers may be, and the button with what the next cut is worth. */
function screen(width: number, height: number) {
  const zoom = zoomOf(width, height), isLow = shapeOf(width, height) === "low", middle = width / 2 - (isLow ? 0 : Math.max(0, 196 - width / 2));
  const box = (left: number, wide: number, high: number) => ({ left: left - 10 * zoom, right: left + wide + 10 * zoom, top: height - 16 - 14 * zoom - high - 10 * zoom, bottom: height - 20 });
  return {
    zoom, area: { left: 10, right: width - 10, top: isLow ? 6 : 16 + 90 * zoom, bottom: height - (isLow ? 6 : 28 + 78 * zoom) },
    taken: isLow ? [box(width - 206, 190, 64), box(width - 278, 62, 56)] : [box(middle - 114 * zoom, 228 * zoom, 64 * zoom), box(middle + 122 * zoom, 62 * zoom, 56 * zoom)],
  };
}
const SCREENS = [[390, 844], [844, 390], [1280, 800], [768, 1024], [2200, 1100], [360, 640], [320, 568]] as const;
interface Edges { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }
const edgesOf = ({ x, y }: { readonly x: number; readonly y: number }, width: number, height: number): Edges => ({ left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 });
const isOn = (a: Edges, b: Edges) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;

test("the number stands in the picture, beside the jelly and on nothing else, wherever the cut was, and what it has brought next to it", () => {
  for (const [width, height] of SCREENS) {
    const y = 18 * Math.max(Math.tan((14 * Math.PI) / 180), (0.225 * height) / width), half = { x: (y * width) / height, y }, metre = height / (2 * half.y), { zoom, area, taken } = screen(width, height);
    for (const mould of ["dome", "cube", "bear", "bunny", "wheel"] as const) {
      const size = sizeOf(mould, half), [wide, high] = boxOf(mould), jelly = { ...pixelsOf({ x: 0, y: 0 }, half, { width, height }), wide: (wide * size * metre) / 2, high: (high * size * metre) / 2 };
      for (let a = 0; a < 6.3; a += 0.4) for (const full of [{ width: 165 * zoom, height: 121 * zoom }, { width: 178 * zoom, height: 92 * zoom }]) {
        // "cut 1.3 mm closer to the honey" in three lines, and a number with its name.
        const at = fitted({ x: Math.cos(a), y: Math.sin(a) }, full, area, jelly, taken), box = edgesOf(at, at.scale * full.width, at.scale * full.height), said = `${mould} on ${width}x${height}, ${a.toFixed(1)}`;
        expect(box.left >= area.left - 1e-6 && box.right <= area.right + 1e-6 && box.top >= area.top - 1e-6 && box.bottom <= area.bottom + 1e-6, said).toBe(true);
        for (const one of taken) expect(isOn(box, one), said).toBe(false);
        const dx = Math.max(0, Math.abs(at.x - jelly.x) - (box.right - box.left) / 2) / jelly.wide, dy = Math.max(0, Math.abs(at.y - jelly.y) - (box.bottom - box.top) / 2) / jelly.high;
        // The honey fills about 0.7 of it. On the smallest phones a corner of the text may touch the rim of the jelly.
        expect(Math.hypot(dx, dy), said).toBeGreaterThanOrEqual(width < 350 ? 0.85 : 1);
        const own = { width: 92 * zoom, height: 38 * zoom }, gain = edgesOf(nextTo({ x: at.x, y: at.y, width: box.right - box.left, height: box.bottom - box.top }, own, { ...area, bottom: height }, taken, jelly), own.width, own.height);
        for (const one of [box, ...taken]) expect(isOn(gain, one), said).toBe(false);
        expect(gain.left >= 0 && gain.right <= width && gain.top >= 0 && gain.bottom <= height, said).toBe(true);
      }
    }
  }
});

test("a jelly fills the picture as much as it should and stays inside of it", () => {
  for (const [width, height] of [[390, 844], [844, 390], [1280, 800], [768, 1024]] as const) {
    const y = 18 * Math.max(Math.tan((14 * Math.PI) / 180), (0.225 * height) / width), half = { x: (y * width) / height, y };
    for (const mould of ["dome", "cube", "pudding", "heart", "bear", "duck", "star", "egg", "bunny", "octopus", "wheel", "ring", "wedge"] as const) {
      const size = sizeOf(mould, half), [wide, high] = boxOf(mould);
      expect(wide * size, mould).toBeLessThanOrEqual(1.34 * half.x + 1e-6);
      expect(high * size, mould).toBeLessThanOrEqual(0.93 * half.y);
      expect(size, mould).toBeGreaterThan(1.8);
    }
  }
  expect([shapeOf(390, 844), shapeOf(844, 390), shapeOf(1280, 800)]).toEqual(["tall", "low", "wide"]);
});

test("digits roll over like those of a counter", () => {
  expect([0, 1, 2].map((place) => stripOf(129, place))).toEqual([9, 2, 1]);
  expect(stripOf(129.5, 1)).toBeCloseTo(2.5);
  expect(stripOf(199.25, 2)).toBeCloseTo(1.25);
  expect([0, 9, 10, 4564, 9999999].map(lengthOf)).toEqual([1, 1, 2, 4, 6]);
});

test("our letters know every word and number that is written with them", () => {
  for (const text of ["thin", "skin", "0123456789", "+84", "×12", "0.05"]) expect(setLine(text).letters, text).toHaveLength(text.length);
});

test("settings survive whatever is in the storage", () => {
  const keepOf = (text: string | null) => ({ read: () => text, write: () => {} }), usual = readSettings(keepOf(null), false);
  for (const text of ["", "null", "7", "[]", "{", '"x"', '{"music":"loud","effects":-1,"muted":1,"calm":null}', '{"music":1e999}']) expect(readSettings(keepOf(text), false)).toEqual(usual);
  expect(readSettings(keepOf(null), true).calm).toBe(true);
  const forbidden = safely(() => {
    throw new Error("no storage");
  });
  expect(readSettings(forbidden, false)).toEqual(usual);
  writeSettings(forbidden, usual);
  const map = new Map<string, string>(), keep = safely(() => ({ getItem: (key) => map.get(key) ?? null, setItem: (key, text) => void map.set(key, text) }));
  writeSettings(keep, { ...usual, music: 0.25, buzz: false });
  expect(readSettings(keep, false)).toEqual({ ...usual, music: 0.25, buzz: false });
});

test("a phone beats like a heart, faster the more there is to lose, and shakes most for a burst", () => {
  const beats = (level: number) => {
    const pulse = new Pulse();
    let count = 0;
    pulse.hear([{ kind: "dare", level }], FRAME);
    for (let t = 0; t < 10; t += FRAME) if (pulse.hear([], FRAME)) count++;
    return count;
  };
  expect(beats(0.2)).toBe(0);
  expect(beats(0.95)).toBeGreaterThan(1.4 * beats(0.45));
  const at = { x: 0, y: 0 }, burst: GameEvent = { kind: "burst", time: 0, id: 1, at, from: at, to: at, speed: 9, deep: 1, thinnest: 1, liquid: "honey", flavour: "glass" };
  const sum = (buzz: number | number[] | null) => [buzz ?? 0].flat().reduce((a, b) => a + b, 0);
  const shave = (skin: number): GameEvent => ({ kind: "shave", time: 0, id: 1, stroke: 1, at, from: at, to: at, speed: 9, slice: 0.1, left: 0.9, skin, before: 9, thinnest: skin, bare: 0, liquid: "honey", flavour: "glass", wobble: 0 });
  expect(sum(new Pulse().hear([burst], FRAME))).toBeGreaterThan(2 * sum(new Pulse().hear([shave(0.2)], FRAME)));
  expect(sum(new Pulse().hear([shave(0.2)], FRAME))).toBeGreaterThan(sum(new Pulse().hear([shave(3)], FRAME)));
});
