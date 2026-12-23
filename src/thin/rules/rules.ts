import type { MouldId } from "../../core/types.ts";
import type { Command, GameEvent, JellyId, Rules, Spot } from "../contract.ts";
import { giftAfter, levelOf } from "./levels.ts";
import { createRecords, type Best, type Keep, type Records, type Tally } from "./records.ts";
import { ADMIRED, AGAIN, BESIDE, BURST, GRIP, NAMES, NEXT, TUNING, type Tuning } from "./tuning.ts";

type Of<K extends GameEvent["kind"]> = Extract<GameEvent, { kind: K }>;

/** What the page may look at besides the events. */
export interface Game extends Rules {
  /** `grip` is how much farther out lines are, see `gripOf`, and `day` that of which it is the run, whose seed it has to be. */
  start(seed: number, half: Spot, grip?: number, day?: string | null): void;
  /** The picture has another shape: whatever hangs there next has to fit into it. */
  resize(half: Spot): void;
  readonly records: Records;
  readonly tally: Tally;
  /** Whether this is the first run ever, and nothing was kept in it yet. A burst costs nothing then. */
  readonly learns: boolean;
  /** Whether what hangs there can be kept now. */
  readonly can: boolean;
}

/** From how many pixels a metre of the bench is wide, and whether it is a finger that cuts. */
export const gripOf = (pixels: number, isFinger: boolean): number => Math.min(GRIP.most, Math.max(GRIP.least, (GRIP.metre / pixels) * (isFinger ? GRIP.finger : 1)));

/** The jelly that hangs there. */
interface Hanging {
  readonly id: JellyId;
  readonly mould: MouldId;
  /** How thin a cut has to be to count. */
  need: number;
  pot: number;
  /** For the next cut. */
  times: number;
  /** The thinnest of the cuts that counted. */
  skin: number | null;
  /** How far the ring is closed, and how much of the honey was under a thin skin before anything was cut. */
  ring: number;
  bare: number;
  at: Spot;
}

export function createRules(keep?: Keep, tuning: Tuning = TUNING): Game {
  const records = createRecords(keep);
  let seed = 0, half: Spot = { x: 1, y: 1 }, grip = 1, day: string | null = null, number = 0, ids = 0, wants = false;
  let phase: "off" | "ready" | "run" | "over" = "off", hanging: Hanging | null = null;
  /** Seconds until what was kept is taken away, until the next jelly comes, and whether the run begins anew with it. */
  let leaves = Infinity, wait = Infinity, anew = false;
  /** Seconds for which a burst still stands nearly still. */
  let held = Infinity;
  /** What is to be beaten in this run. */
  let bar: Best = records.best;
  let tally = empty(), heat = 0;
  let commands: Command[] = [], events: GameEvent[] = [];

  const worth = (skin: number) => (tuning.worth * grip) / (skin + tuning.least * grip);
  /** What was thin already pays only for how much thinner it got. */
  const gainOf = (times: number, skin: number, before: number, wobble = 0) => Math.round(times * Math.max(tuning.floor, (worth(skin) - worth(before)) * (1 + tuning.moving * wobble)));
  const learns = () => records.runs === 0 && tally.kept === 0;
  /** How far the ring is closed that says how thin a jelly is all around. It is open as long as nothing was cut, also where the mould itself is thin. */
  const ringOf = (bare: number, before: number) => Math.min(1, Math.max(0, bare - before) / (tuning.peeled - tuning.wide * grip - before)) ** tuning.evenly;

  function hang(): void {
    const level = levelOf(++number, seed, half, grip, heat, tuning, records.runs, day !== null), id = ++ids;
    hanging = { id, mould: level.order.mould, need: level.need, pot: 0, times: level.times, skin: null, ring: 0, bare: 0, at: { x: 0, y: 0 } };
    commands.push({ kind: "hang", order: { id, ...level.order } });
    events.push({ kind: "goal", id, number, need: level.need, ...(level.times > 1 && { times: level.times }) }, { kind: "heat", level: Math.min(1, heat / tuning.heat.full) }, { kind: "dare", level: 0 });
    wait = Infinity;
  }

  function ready(): void {
    phase = "ready";
    number = heat = 0;
    tally = empty();
    events.push({ kind: "run", phase, score: 0, best: records.best.score, kept: 0, ...(day && { daily: true }) });
    hang();
  }

  /** 0 to 1: how much of what one has is in the pot, and how thin it is by now. */
  function stake({ pot, skin }: Hanging): number {
    if (!pot || skin === null) return 0;
    const share = pot / (pot + 0.4 * tally.score + 6 * tuning.worth), thin = 1 - Math.min(1, Math.log2(1 + skin / grip) / 2.6);
    return Math.min(1, 0.7 * share + 0.4 * thin);
  }

  function shave(event: Of<"shave">): void {
    if (!hanging || event.id !== hanging.id || phase === "over") return;
    if (phase === "ready") {
      phase = "run";
      events.push({ kind: "run", phase: "start", score: 0, best: records.best.score, kept: 0 });
    }
    const { skin, at, wobble } = event, counts = skin <= hanging.need;
    let gain = 0;
    if (counts) {
      gain = gainOf(hanging.times, skin, event.before, wobble);
      hanging.pot += gain;
      hanging.times++;
      hanging.skin = Math.min(hanging.skin ?? Infinity, skin);
      hanging.need *= tuning.closer;
    } else hanging.times = 1;
    hanging.at = at;
    heat += counts ? tuning.heat.cut : tuning.heat.rough;
    tally = { ...tally, cuts: tally.cuts + 1 };
    const word = counts ? (NAMES.find(({ below }) => skin < below)?.name ?? null) : null, ring = (hanging.ring = ringOf(event.bare, hanging.bare));
    events.push({ kind: "pot", pot: hanging.pot, gain, times: hanging.times, can: hanging.pot > 0, skin, at, word, need: hanging.need, ring });
    events.push({ kind: "dare", level: stake(hanging) });
    if (ring === 1) keepIt(true);
  }

  function keepIt(peeled: boolean): void {
    if (!hanging || phase !== "run" || !hanging.pot) return;
    const gain = Math.round(hanging.pot * (peeled ? tuning.prize : 1)), skin = hanging.skin!, { at, mould } = hanging, news = records.keep(mould, { skin, pot: gain, peeled });
    tally = { ...tally, score: tally.score + gain, kept: tally.kept + 1, pot: Math.max(tally.pot, gain), skin: Math.min(tally.skin ?? Infinity, skin), news: news ? [...tally.news, news] : tally.news, row: [...tally.row, { mould, peeled }] };
    events.push({ kind: "kept", gain, score: tally.score, thinnest: skin, peeled, at, ...(news && { shapeRecord: mould, news: news.what }) }, { kind: "dare", level: 0 });
    // In the first run all of them would be broken all the time.
    if (records.runs > 0) {
      if (tally.score > bar.score) record("score", tally.score);
      if (skin < (bar.skin ?? Infinity)) record("skin", skin);
      if (gain > bar.pot) record("pot", gain);
    }
    hanging = null;
    heat += tuning.heat.keep;
    // The greatest moment of the game is there to be seen.
    leaves = peeled ? ADMIRED : 0;
    wait = leaves + NEXT;
  }

  /** Only the skin can be beaten again and again in one run. The others would be, with every jelly from then on. */
  function record(what: keyof Best, value: number): void {
    events.push({ kind: "record", what, value, before: bar[what] ?? 0 });
    bar = { ...bar, [what]: what === "skin" ? value : Infinity };
  }

  function burst(event: Of<"burst">): void {
    if (!hanging || event.id !== hanging.id || phase === "over") return;
    const { pot, times, need, ring, mould } = hanging, { deep, at, before = Infinity } = event;
    hanging = null;
    commands.push({ kind: "time", pace: BURST.held, over: 0.03 });
    held = BURST.seconds;
    events.push({ kind: "dare", level: 0 });
    if (learns()) {
      // Who has never kept one does not know yet what must not happen. Now they have seen it, and what keeping is good for.
      [wait, anew] = [pot ? AGAIN.lost : AGAIN.empty, true];
      if (pot) events.push({ kind: "lost", pot, deep, score: 0, at });
      return;
    }
    const skin = Math.min(need, grip * BESIDE.most, Math.max(grip * BESIDE.least, deep));
    tally = { ...tally, lost: pot, deep, farther: deep + skin, pays: gainOf(times, skin, before), ring, burst: mould, ...giftAfter(number, tuning) };
    phase = "over";
    records.add(tally, day);
    events.push({ kind: "lost", pot, deep, score: tally.score, at }, { kind: "run", phase, score: tally.score, best: records.best.score, kept: tally.kept });
  }

  return {
    records,
    get tally() {
      return tally;
    },
    get learns() {
      return learns();
    },
    get can() {
      return hanging !== null && hanging.pot > 0;
    },
    start(newSeed, size, newGrip = 1, newDay = null) {
      [seed, half, grip, day, bar, wants, anew, leaves, held] = [newSeed, size, newGrip, newDay, records.best, false, false, Infinity, Infinity];
      [commands, events] = [[{ kind: "time", pace: 1, over: 0 }], []];
      ready();
    },
    resize(size) {
      half = size;
    },
    keep() {
      wants = true;
    },
    step(dt, happened) {
      for (const event of happened) {
        if (event.kind === "hung" && event.id === hanging?.id) hanging.bare = event.bare ?? 0;
        else if (event.kind === "shave") shave(event);
        else if (event.kind === "burst") burst(event);
      }
      if (wants) keepIt(false);
      wants = false;
      if (held < Infinity && (held -= dt) <= 0) {
        held = Infinity;
        commands.push({ kind: "time", pace: BURST.then, over: 0.2 });
      }
      if (leaves < Infinity && (leaves -= dt) <= 0) {
        leaves = Infinity;
        commands.push({ kind: "take" });
      }
      if (phase !== "over" && (wait -= dt) <= 0) {
        if (anew) {
          anew = false;
          commands.push({ kind: "time", pace: 1, over: 0.15 });
          ready();
        } else hang();
      }
      const out = { commands, events };
      [commands, events] = [[], []];
      return out;
    },
  };
}

const empty = (): Tally => ({ score: 0, skin: null, pot: 0, cuts: 0, kept: 0, lost: 0, deep: 0, farther: 0, pays: 0, ring: 0, toGift: 0, gift: "honey", news: [], row: [], burst: null });
