import { describe, expect, it } from "vitest";
import type { Command, GameEvent, Spot } from "../contract.ts";
import { dayIn, dayOf, sayDay, seedOf } from "./day.ts";
import { levelOf, shapeOf } from "./levels.ts";
import { createRecords, type Keep } from "./records.ts";
import { createRules, gripOf, type Game } from "./rules.ts";
import { ADMIRED, AGAIN, BURST, MOVES, NEXT, TUNING } from "./tuning.ts";

const HALF: Spot = { x: 7.2, y: 4.5 }, FRAME = 1 / 60, at: Spot = { x: 1, y: 0 }, SET = TUNING.set.length;
type Of<K extends GameEvent["kind"]> = Extract<GameEvent, { kind: K }>;
const memory = (runs = 5, score = 1000, skin = 0.5, pot = 600): Keep => {
  let kept = JSON.stringify({ runs, score, skin, pot });
  return { read: () => kept, write: (text) => void (kept = text) };
};

/** A bench on which the test decides what every cut does. */
function table(keep: Keep | undefined = memory(), game: Game = createRules(keep)) {
  let heard: GameEvent[] = [], id = 0, stroke = 0;
  const events: GameEvent[] = [], commands: Command[] = [];
  const step = (seconds = FRAME) => {
    for (let t = 0; t < seconds; t += FRAME) {
      const out = game.step(FRAME, heard);
      heard = [];
      events.push(...out.events);
      commands.push(...out.commands);
      for (const command of out.commands) if (command.kind === "hang") id = command.order.id;
    }
  };
  const all = <K extends GameEvent["kind"]>(kind: K) => events.filter((event): event is Of<K> => event.kind === kind), last = <K extends GameEvent["kind"]>(kind: K) => all(kind).at(-1);
  const self = {
    game, events, commands, step, all, last,
    /** Leaves so much skin, and there were `before` millimetres. Returns the pot after it. */
    cut(skin: number, { before = 1e9, bare = 0, wobble = 0, of = id } = {}) {
      heard.push({ kind: "shave", time: 0, id: of, stroke: ++stroke, at, from: at, to: at, speed: 9, slice: 0.05, left: 0.9, skin, before, thinnest: skin, bare, liquid: "honey", flavour: "glass", wobble });
      step();
      return last("pot")!;
    },
    burst(deep = 0.4, before = 1e9) {
      heard.push({ kind: "burst", time: 0, id, at, from: at, to: at, speed: 9, deep, before, thinnest: 1, liquid: "honey", flavour: "glass" });
      step();
    },
    keep() {
      game.keep();
      step();
    },
    hear(event: GameEvent) {
      heard.push(event);
      step();
    },
  };
  game.start(7, HALF);
  step();
  return self;
}
const need = (one: ReturnType<typeof table>) => one.last("pot")?.need ?? one.last("goal")!.need;

describe("a cut", () => {
  it("pays twice as much when it leaves half as much, and more the more of them there were", () => {
    const pays = (skin: number) => table().cut(skin).gain;
    expect(pays(1) / pays(2)).toBeGreaterThan(1.85);
    expect(pays(1) / pays(2)).toBeLessThan(2);
    const one = table(), first = one.cut(2).gain, second = one.cut(2).gain, third = one.cut(2).gain;
    expect(second).toBeCloseTo(2 * first, -1);
    expect(third).toBeCloseTo(3 * first, -1);
    expect(one.last("pot")!.pot).toBe(first + second + third);
  });

  it("pays only for how much thinner it got where it was thin already", () => {
    const fresh = table().cut(0.5).gain, again = table().cut(0.5, { before: 0.6 }).gain, nothing = table().cut(3, { before: 3.1 }).gain;
    expect(again).toBeLessThan(0.25 * fresh);
    expect(again).toBeGreaterThan(nothing);
    // Every cut that counts is worth something.
    expect(nothing).toBe(TUNING.floor);
  });

  it("counts only inside of the line, which every one that counts brings nearer", () => {
    const one = table(), line = need(one);
    expect(one.cut(0.9 * line)).toMatchObject({ can: true, times: 2, need: line * TUNING.closer });
    expect(one.cut(0.5 * line).times).toBe(3);
    const { gain, times, pot } = one.cut(0.95 * line);
    expect(gain).toBe(0);
    // They have to be in a row.
    expect(times).toBe(1);
    expect(pot).toBe(one.all("pot")[1]!.pot);
    expect(need(one)).toBeCloseTo(line * TUNING.closer ** 2);
  });

  it("that is too thick never takes a jelly out of reach, however many of them there were", () => {
    const one = table(), line = need(one);
    for (let i = 0; i < 40; i++) expect(one.cut(1.01 * line)).toMatchObject({ need: line, can: false, gain: 0, times: 1 });
    expect(one.cut(0.99 * line)).toMatchObject({ can: true });
    // But the lines of all that follow are nearer.
    one.keep();
    one.step(0.5);
    const honest = table();
    honest.cut(1);
    honest.keep();
    honest.step(0.5);
    expect(one.last("goal")!.need).toBeLessThan(0.5 * honest.last("goal")!.need);
  });

  it("says a name when it is hardly there any more", () => {
    expect([1.2, 0.7, 0.3, 0.15, 0.02].map((skin) => table().cut(skin).word)).toEqual([null, "thin as a petal", "thin as silk", "thin as breath", "thin as a ghost"]);
  });

  it("of a jelly that is gone already means nothing", () => {
    const one = table(), pots = one.all("pot").length;
    one.cut(1, { of: 999 });
    expect(one.all("pot")).toHaveLength(pots);
  });
});

describe("keeping", () => {
  it("needs a cut that counted, and brings the next jelly at once", () => {
    const one = table(), line = need(one);
    one.keep();
    one.cut(1.2 * line);
    one.keep();
    expect(one.all("kept")).toEqual([]);
    const { pot } = one.cut(0.3 * line);
    one.keep();
    expect(one.last("kept")).toMatchObject({ gain: pot, score: pot, peeled: false });
    expect(one.commands.at(-1)).toEqual({ kind: "take" });
    one.step(NEXT + 0.05);
    expect(one.commands.at(-1)!.kind).toBe("hang");
    expect(one.last("goal")!.number).toBe(2);
    // The pot begins at nothing again.
    expect(one.cut(0.5 * need(one)).times).toBe(2);
  });

  it("happens by itself when the jelly is peeled, and pays more", () => {
    const one = table(), { pot } = one.cut(1);
    const { gain } = one.cut(0.5, { bare: 0.9 });
    expect(one.last("kept")).toMatchObject({ peeled: true, gain: Math.round((pot + gain) * TUNING.prize) });
    // It hangs there for a moment to be looked at.
    one.step(ADMIRED - 0.1);
    expect(one.commands.at(-1)!.kind).toBe("hang");
    one.step(0.15);
    expect(one.commands.at(-1)!.kind).toBe("take");
    one.step(NEXT);
    expect(one.last("goal")!.number).toBe(2);
  });
});

describe("the ring", () => {
  it("grows by about as much with every cut, and closes when the jelly is peeled", () => {
    // As much of the honey as a good hand bares with one cut after the other on a computer.
    const one = table(), rings = [0.05, 0.12, 0.19, 0.25, 0.32, 0.4, 0.49].map((bare) => one.cut(0.5, { bare }).ring!), steps = rings.map((ring, i) => ring - (rings[i - 1] ?? 0));
    for (const step of steps) expect(step).toBeGreaterThan(0.08), expect(step).toBeLessThan(0.27);
    expect(rings.at(-1)!).toBeLessThan(1);
    expect(one.all("kept")).toEqual([]);
    expect(one.cut(0.5, { bare: 0.52 }).ring).toBe(1);
    expect(one.last("kept")).toMatchObject({ peeled: true });
  });

  it("is open until something was cut, also where the mould itself is thin", () => {
    const one = table(), id = one.commands.flatMap((command) => (command.kind === "hang" ? [command.order.id] : [])).at(-1)!;
    one.hear({ kind: "hung", time: 0, id, at, skin: 2, bare: 0.1 });
    expect(one.cut(2, { bare: 0.1 }).ring).toBe(0);
    expect(one.cut(1, { bare: 0.3 }).ring).toBeGreaterThan(0.5);
    // It closes where it would for any other.
    expect(one.cut(1, { bare: 0.49 }).ring).toBeLessThan(1);
    expect(one.cut(1, { bare: 0.51 }).ring).toBe(1);
  });

  it("closes sooner for a thumb, which cannot cut as thin", () => {
    const thumb = table();
    thumb.game.start(7, HALF, gripOf(48, true));
    thumb.step();
    expect(thumb.cut(3, { bare: 0.12 }).ring).toBeGreaterThan(1.3 * table().cut(3, { bare: 0.12 }).ring!);
    expect(thumb.cut(3, { bare: 0.27 }).ring).toBe(1);
  });
});

describe("a burst", () => {
  it("costs the pot and ends the run, but not what was kept", () => {
    const one = table();
    one.cut(1);
    one.keep();
    const { score } = one.last("kept")!;
    one.step(1);
    const { pot } = one.cut(0.5);
    one.burst(0.37);
    expect(one.last("lost")).toMatchObject({ pot, deep: 0.37, score });
    expect(one.last("run")).toMatchObject({ phase: "over", score, kept: 1 });
    expect(one.game.tally).toMatchObject({ score, lost: pot, deep: 0.37, cuts: 2, kept: 1 });
    // Time nearly stands still and then goes on slowly, and nothing else comes until somebody starts again.
    one.step(5);
    expect(one.commands.slice(-2)).toMatchObject([{ kind: "time", pace: BURST.held }, { kind: "time", pace: BURST.then }]);
    const { length } = one.commands;
    one.step(5);
    one.keep();
    expect(one.commands).toHaveLength(length);
    one.game.start(8, HALF);
    one.step();
    expect(one.last("run")).toMatchObject({ phase: "ready", score: 0 });
    expect(one.last("goal")!.number).toBe(1);
  });

  it("tells what the same cut just beside the honey would have paid, and never too much", () => {
    /** What a third cut pays after two others, by what it leaves and by what the end of the run says of a burst. */
    const third = (deep: number, before?: number) => {
      const burst = table(), good = table();
      for (const one of [burst, good]) one.cut(2), one.cut(1);
      burst.burst(deep, before);
      const { farther, pays } = burst.game.tally;
      return { farther, pays, really: good.cut(farther - deep, { before: before ?? 1e9 }).gain };
    };
    // As thin as it was deep, but no thinner and no thicker than a hand can do.
    expect(third(0.2).farther).toBeCloseTo(0.4);
    expect(third(0.001).farther).toBeCloseTo(0.081);
    expect(third(1.1).farther).toBeCloseTo(1.35);
    for (const deep of [0.001, 0.2, 1.1]) for (const before of [1e9, 0.9]) {
      const { pays, really } = third(deep, before);
      expect(pays).toBe(really);
    }
    // Where it was thin already there is less to win.
    expect(third(0.2, 0.3).pays).toBeLessThan(0.5 * third(0.2).pays);
  });

  it("tells how many jellies were left to the next gift, and how far the ring was closed", () => {
    const one = table(), { length } = TUNING.set;
    for (let i = 0; i < length + 1; i++) one.cut(0.3), one.keep(), one.step(0.5);
    const { ring } = one.cut(0.4, { bare: 0.3 });
    one.burst();
    expect(one.game.tally).toMatchObject({ toGift: length - 2, gift: "raspberry", ring });
    const last = table();
    for (let i = 0; i < length - 1; i++) last.cut(0.3), last.keep(), last.step(0.5);
    last.burst();
    expect(last.game.tally).toMatchObject({ toGift: 0, gift: "cherry" });
  });

  it("costs nothing before somebody has kept their first jelly ever", () => {
    const one = table({ read: () => null, write() {} });
    expect(one.game.learns).toBe(true);
    one.burst();
    expect(one.all("lost")).toEqual([]);
    one.step(AGAIN.empty + 0.05);
    expect(one.commands.at(-1)!.kind).toBe("hang");
    // What was in the pot is told, so that one learns what keeping is good for.
    const { pot } = one.cut(1);
    one.burst(0.41);
    expect(one.all("lost")).toMatchObject([{ pot, deep: 0.41, score: 0 }]);
    one.step(AGAIN.lost - 0.1);
    expect(one.all("run").map(({ phase }) => phase)).toEqual(["ready", "ready", "start"]);
    one.step(0.15);
    expect(one.commands.at(-1)!.kind).toBe("hang");
    expect(one.last("run")!.phase).toBe("ready");
    one.cut(1);
    one.keep();
    expect(one.game.learns).toBe(false);
    one.step(1);
    one.burst();
    expect(one.last("run")!.phase).toBe("over");
    expect(one.game.records.runs).toBe(1);
  });
});

describe("a run", () => {
  it("gets harder with every cut and every jelly, and a set ends with one to breathe", () => {
    const one = table(), lines = [need(one)];
    for (let i = 0; i < 24; i++) {
      for (let k = 0; k < 3; k++) one.cut(0.2);
      one.keep();
      one.step(0.5);
      lines.push(one.last("goal")!.need);
    }
    for (let i = SET; i < lines.length; i++) expect(lines[i]!).toBeLessThan(lines[i - SET]!);
    for (let i = SET - 1; i < lines.length; i += SET) expect(lines[i]!).toBeGreaterThan(1.2 * lines[i - 1]!);
    expect(lines.at(-1)!).toBeGreaterThan(0.5);
    // Three cuts and a jelly each time.
    expect(one.last("heat")!.level).toBeCloseTo((24 * (3 * TUNING.heat.cut + TUNING.heat.keep)) / TUNING.heat.full);
  });

  it("gives something special at the end of each set", () => {
    const one = table();
    for (let i = 0; i < 4 * SET - 1; i++) one.cut(0.3), one.keep(), one.step(0.5);
    const orders = one.commands.flatMap((command) => (command.kind === "hang" ? [command.order] : [])), isGift = (_: unknown, i: number) => i % SET === SET - 1, special = orders.filter(isGift);
    expect(special.map(({ liquid }) => liquid)).toEqual(["cherry", "raspberry", "cherry", "raspberry"]);
    expect(orders.filter((_, i) => !isGift(_, i)).every(({ liquid }) => liquid === "honey")).toBe(true);
    for (const { lean, swing } of special) expect([lean, swing].map(Math.abs)).toEqual([0, 0]);
    expect(one.all("goal").map(({ times }) => times ?? 1)).toEqual(orders.map((_, i) => (isGift(_, i) ? 2 : 1)));
    expect(one.cut(0.3).times).toBe(3);
  });

  it("brings something new in each of the first sets, and at once so much of it that one sees it", () => {
    const orders = Array.from({ length: 12 * SET }, (_, i) => levelOf(i + 1, 7, HALF, 1, 0, TUNING, 9).order), first = (does: (order: (typeof orders)[number]) => boolean) => orders.findIndex(does);
    expect(first(({ swing }) => swing >= MOVES.swing[1])).toBe(SET);
    expect(first(({ turn }) => Math.abs(turn) >= MOVES.turn[1])).toBe(2 * SET);
    expect(first(({ lean }) => Math.abs(lean) >= MOVES.lean[1])).toBe(3 * SET);
    expect(first(({ beat }) => beat >= MOVES.beat[1])).toBe(4 * SET);
    for (const { swing, turn } of orders) expect(swing).toBeLessThanOrEqual(MOVES.swing[2] + 1e-9), expect(Math.abs(turn)).toBeLessThanOrEqual(MOVES.turn[2] + 1e-9);
  });

  it("begins with the dome until one knows it, and brings one new shape with each of the next runs", () => {
    const run = (runs: number, seed = 7) => Array.from({ length: 40 }, (_, i) => shapeOf(seed, i + 1, runs)), late = ["octopus", "wheel", "ring", "wedge"];
    expect(run(0).some((mould) => late.includes(mould))).toBe(false);
    late.forEach((mould, i) => {
      for (const seed of [1, 2, 3]) expect(run(i + 1, seed)[1]).toBe(mould);
      expect(late.filter((one) => run(i + 1).includes(one as never))).toEqual(late.slice(0, i + 1));
    });
    for (const runs of [0, 1, 2]) expect(run(runs)[0]).toBe("dome");
    expect(new Set(Array.from({ length: 60 }, (_, seed) => run(5, seed)[0])).size).toBeGreaterThan(9);
    // All of them come before one comes again, and none twice in a row.
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const shapes = run(20, seed);
      expect(new Set(shapes.slice(0, 13)).size).toBe(13);
      shapes.forEach((mould, i) => expect(mould).not.toBe(shapes[i - 1]));
    }
  });

  it("starts with the first cut, and is the same for the same seed", () => {
    const one = table(), other = table();
    expect(one.all("run").map(({ phase }) => phase)).toEqual(["ready"]);
    one.cut(1);
    one.cut(1);
    expect(one.all("run").map(({ phase }) => phase)).toEqual(["ready", "start"]);
    for (const run of [one, other]) for (let i = 0; i < 6; i++) run.cut(0.3), run.keep(), run.step(0.5);
    const orders = (run: typeof one) => run.commands.flatMap((command) => (command.kind === "hang" ? [command.order] : []));
    expect(orders(one)).toEqual(orders(other));
  });

  it("puts more at stake the more is in the pot, and nothing after it", () => {
    const one = table(), stakes: number[] = [];
    for (let i = 0; i < 6; i++) one.cut(2 * 0.7 ** i), stakes.push(one.last("dare")!.level);
    stakes.forEach((stake, i) => expect(stake).toBeGreaterThan(stakes[i - 1] ?? 0));
    expect(stakes.at(-1)!).toBeLessThanOrEqual(1);
    one.keep();
    expect(one.last("dare")!.level).toBe(0);
  });
});

describe("the run of a day", () => {
  const DAY = "2026-12-24", jellies = (runs: number, grip: number, day = DAY) => {
    const one = table(memory(runs));
    one.commands.length = 0;
    one.game.start(seedOf(day), HALF, grip, day);
    one.step();
    for (let i = 0; i < 8; i++) one.cut(0.05), one.keep(), one.step(0.5);
    return one.commands.flatMap((command) => (command.kind === "hang" ? [{ ...command.order, id: 0 }] : []));
  };

  it("has the same jellies for everybody, however long they have played and on whatever screen", () => {
    const usual = jellies(9, 1);
    expect(usual).toHaveLength(9);
    expect(jellies(0, 1)).toEqual(usual);
    expect(jellies(2, 2.7)).toEqual(usual);
    expect(jellies(9, 1, "2026-12-25")).not.toEqual(usual);
    // The first one can be anything, and is another one on most days.
    const days = Array.from({ length: 60 }, (_, i) => dayOf(new Date(2027, 0, 1 + i)));
    expect(new Set(days.map((day) => shapeOf(seedOf(day), 1, Infinity))).size).toBeGreaterThan(9);
  });

  it("says so, and keeps the best of the day and how often it was played", () => {
    const keep = memory(), one = table(keep), play = (skin: number) => {
      one.game.start(seedOf(DAY), HALF, 1, DAY);
      one.step();
      one.cut(skin);
      one.keep();
      one.step(1);
      one.burst();
      return one.game.tally.score;
    };
    const scores = [play(1), play(0.2), play(0.7)];
    expect(one.all("run").filter(({ phase }) => phase === "ready").map(({ daily }) => daily ?? false)).toEqual([false, true, true, true]);
    expect(createRecords(keep).days).toEqual({ [DAY]: { score: Math.max(...scores), goes: 3 } });
    // It counts for everything else as well.
    expect(one.game.records.runs).toBe(8);
    expect(one.game.records.best.skin).toBe(0.2);
    // Any other run leaves it alone, and only the last days are remembered.
    one.game.start(1, HALF);
    one.step();
    expect(one.last("run")!.daily).toBeUndefined();
    const records = createRecords();
    for (let i = 0; i < 25; i++) records.add({ ...one.game.tally, score: i }, dayOf(new Date(2027, 0, 1 + i)));
    expect([Object.keys(records.days).length, records.days["2027-01-25"]?.score, records.days["2027-01-01"]]).toEqual([10, 24, undefined]);
  });

  it("can be sent to a friend, but none that has not come yet", () => {
    const now = new Date(2026, 11, 24, 21), asks = (hash: string) => dayIn(hash, now);
    expect([asks("#2026-12-24"), asks("#2026-12-20"), asks("#2026-12-25")]).toEqual(["2026-12-24", "2026-12-20", "2026-12-25"]);
    for (const hash of ["", "#", "#2026-12-27", "#2026-13-40", "#2026-02-31", "#x", "#2026-12-24x"]) expect(asks(hash), hash).toBeNull();
    expect([dayOf(now), sayDay("2026-12-24")]).toEqual(["2026-12-24", "24 December"]);
  });
});

describe("records", () => {
  it("tell of each once in a run, and of the skin only when it was kept", () => {
    const one = table(memory(5, 100, 0.5, 80));
    one.cut(0.2);
    expect(one.all("record")).toEqual([]);
    one.keep();
    expect(one.all("record").map(({ what, before }) => [what, before])).toEqual([["score", 100], ["skin", 0.5], ["pot", 80]]);
    one.step(1);
    one.cut(0.1);
    one.keep();
    expect(one.all("record").map(({ what }) => what)).toEqual(["score", "skin", "pot", "skin"]);
    one.step(1);
    one.burst();
    expect(one.game.records.best).toMatchObject({ skin: 0.1, score: one.game.tally.score });
  });

  it("are kept for each shape as well, from the moment in which it is kept", () => {
    const keep = memory(), one = table(keep), mould = () => one.commands.flatMap((command) => (command.kind === "hang" ? [command.order.mould] : [])).at(-1)!, first = mould();
    one.cut(0.5);
    one.keep();
    expect(one.last("kept")).toMatchObject({ shapeRecord: first, news: "first" });
    // Nobody has to finish a run for that.
    const { pot, skin } = JSON.parse(keep.read()!).shapes[first];
    expect([pot, skin]).toEqual([one.last("kept")!.gain, 0.5]);
    expect(one.game.tally.news).toEqual([{ mould: first, what: "first", value: 0.5 }]);
    const { shapes } = createRecords(keep);
    expect(shapes).toEqual({ [first]: { skin: 0.5, pot, peeled: false } });
  });

  it("tell only the best that is new about a shape, and nothing where nothing is", () => {
    const records = createRecords(), now = (skin: number, pot: number, peeled = false) => records.keep("duck", { skin, pot, peeled })?.what ?? null;
    expect([now(0.5, 100), now(0.5, 100), now(0.6, 100), now(0.6, 101), now(0.4, 200), now(0.9, 10, true), now(0.9, 10, true), now(0.3, 900, true)]).toEqual(["first", null, null, "pot", "skin", "peeled", null, "skin"]);
    expect(records.shapes).toEqual({ duck: { skin: 0.3, pot: 900, peeled: true } });
  });

  it("survive whatever is in the storage", () => {
    for (const text of ["", "null", "7", "[]", "{", '{"score":"x","skin":-1,"pot":1e999}', '{"shapes":7}', '{"shapes":{"duck":null,"cow":{"skin":1},"egg":{"skin":"x"}}}']) {
      const { best, shapes } = createRecords({ read: () => text, write() {} });
      expect(best).toEqual({ score: 0, skin: null, pot: 0 });
      expect(shapes).toEqual({});
    }
    // What the first version has kept is still there.
    expect(createRecords({ read: () => '{"runs":3,"score":900,"skin":0.5,"pot":400}', write() {} })).toMatchObject({ runs: 3, best: { score: 900, skin: 0.5, pot: 400 }, shapes: {} });
  });
});

it("a line is farther out for a finger and on a small picture", () => {
  expect(gripOf(89, false)).toBe(1);
  expect(gripOf(48, true)).toBeGreaterThan(2.5);
  expect(gripOf(160, false)).toBeLessThan(0.7);
});
