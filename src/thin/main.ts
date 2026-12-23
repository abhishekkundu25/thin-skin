/** Joins bench, rules, picture, page and sound. */
import { keepFresh } from "../app/version";
import { FILLED, openBench } from "./bench";
import type { GameEvent, Spot } from "./contract";
import { createPage } from "./page";
import { Flow } from "./page/flow";
import { next, openUp } from "./page/loading";
import { keepStill, Pulse } from "./page/phone";
import { readSettings, safely, writeSettings } from "./page/settings";
import { createPicture } from "./picture";
import { dayIn, dayOf, seedOf } from "./rules/day";
import { shapeOf } from "./rules/levels";
import type { Best } from "./rules/records";
import { createRules, gripOf } from "./rules/rules";
import { createSound } from "./sound";

const RECORDS = "thin-skin.records";
/** Remembers which browser loses the GPU over the full jelly, until there is another version of it. */
const PLAIN = "thin-skin.plain";
/** A frame that took longer than this makes the game slower. */
const LONGEST = 1 / 30;
/** Milliseconds after which one may play although not everything is prepared yet. */
const PATIENCE = 4000;
/** Milliseconds and pixels up to which a press is a tap. */
const TAP = { time: 350, way: 10 } as const;

const canvas = document.querySelector<HTMLCanvasElement>("#scene")!;
const keep = safely(() => localStorage), settings = readSettings(keep, matchMedia("(prefers-reduced-motion: reduce)").matches);
const rules = createRules({ read: () => keep.read(RECORDS), write: (text) => keep.write(RECORDS, text) });
/** The day of which the run is played, or null for any other run. A friend can have sent one that is over. */
let day = dayIn(location.hash, new Date());
/** From which all jellies of a run come. The first of them is made first, so the page has to know it before it begins. */
const dice = (): number => (day ? seedOf(day) : Math.floor(Math.random() * 1e9));
let seed = dice();
const first = shapeOf(seed, 1, day ? Infinity : rules.records.runs);
await next("stage");
const stand = openBench(canvas, [first, ...FILLED.filter((mould) => mould !== first)], keep.read(PLAIN) === navigator.userAgent), { bench, stage } = stand;
const picture = createPicture(stage, bench), sound = createSound(), pulse = new Pulse();
stand.onStroke = picture.stroke;

/** The records that the run at hand has to beat. */
let before: Best = rules.records.best;
let isFinger = matchMedia("(pointer: coarse)").matches;
/** How much farther out lines are than for a mouse on a usual screen. It stays the same in a run. */
let grip = 1;

const flow = new Flow({
  words: () => page.tell(rules.tally, before),
  next: () => begin("ready"),
});
const page = createPage(document.querySelector<HTMLElement>("#ui")!, canvas, settings, () => bench.half, rules.records, keep, {
  isFinger: () => isFinger,
  onKeep: keepIt,
  onPause: () => halt(true),
  onResume: () => halt(false),
  onPress: () => sound.button(),
  onBest: () => picture.celebrate(),
  onDay() {
    day = day ? null : dayOf(new Date());
    // Whoever has left the run of a friend does not want it again when the page is loaded.
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    seed = dice();
    begin(page.showing === "title" ? "title" : "ready");
  },
  swipe,
  onSettings(changed) {
    writeSettings(keep, changed);
    apply();
  },
});

function apply(): void {
  sound.setMusic(settings.music);
  sound.setEffects(settings.effects);
  sound.setMuted(settings.muted);
  picture.still = settings.calm;
}

/** The last day of which the run was begun, to go on with the next one when the page is open over midnight. */
let begun = dayOf(new Date());

/** Hangs up the first jelly of a run, which begins with the first cut. */
function begin(showing: "title" | "ready"): void {
  const today = dayOf(new Date());
  if (day === begun) day = today;
  begun = today;
  before = rules.records.best;
  grip = gripOf(innerHeight / (2 * bench.half.y), isFinger);
  if (showing === "ready") seed = dice();
  rules.start(seed, bench.half, grip, day);
  page.begin(day);
  page.show(showing);
}

function keepIt(): void {
  if (flow.scene !== "play") return;
  if (rules.can) return rules.keep();
  page.refuse();
  shines = SHINES;
  sound.button(false);
}

/** How much of the dashed line there is beside the jelly, so that one sees a ring around the honey and not marks on two ears. */
const RING = { new: 0.55, known: 0.22 } as const;

/** Seconds for which the dashed line shines when somebody has to look at it, and those that are left. */
const SHINES = 1.5;
let shines = 0;
/** Two beats, much brighter than it is otherwise. */
function shineOn(real: number): void {
  if (shines <= 0) return;
  shines -= real;
  stage.overlay.goal = 1.3 + 1.5 * Math.sin(2 * Math.PI * (shines / SHINES)) ** 2;
}

function halt(on: boolean): void {
  if (on) sound.pause();
  else sound.resume();
  stand.halt(on);
  page.halt(on);
}

/**
 * How one begins: down along the right side of what hangs there, from a little above it to a little below. How much that leans,
 * how far from the honey it is at the most, and how far it goes beyond the jelly, in metres.
 */
const SWIPE = { leans: 0.18, far: 0.3, beyond: 0.3 } as const;
function swipe(): readonly [Spot, Spot] {
  const { leans, far, beyond } = SWIPE, x = Math.cos(leans), y = Math.sin(leans), reach = (way: Spot) => bench.reach(way) ?? { honey: 2, jelly: 3 }, { honey, jelly } = reach({ x, y });
  const off = honey + Math.min(far, 0.5 * (jelly - honey)), at = (high: number): Spot => ({ x: off * x + ((off * y - high) * y) / x, y: high });
  return [at(reach({ x: 0, y: 1 }).jelly + beyond), at(-reach({ x: 0, y: -1 }).jelly - beyond)];
}
/** Cuts there, for somebody who cannot swipe, or only taps. */
async function show(): Promise<void> {
  const [from, to] = swipe(), STEPS = 11;
  for (let i = 0; i <= STEPS && flow.scene === "ready"; i++) {
    const at: Spot = { x: from.x + ((to.x - from.x) * i) / STEPS, y: from.y + ((to.y - from.y) * i) / STEPS };
    stand.stroke(i ? "move" : "start", at);
    if (i === STEPS) stand.stroke("end", at);
    await new Promise((done) => requestAnimationFrame(done));
  }
}

/** Lets the world go on by so many seconds. The last picture was `gap` seconds ago, which can be longer. */
function advance(real: number, gap = real): void {
  const happened = stand.step(real), { commands, events: told } = rules.step(real, happened);
  for (const command of commands) {
    bench.do(command);
    if (command.kind !== "hang") continue;
    stand.sharpen(true);
    picture.grip = grip;
    page.hang(command.order, grip);
  }
  const events: readonly GameEvent[] = [...happened, ...told];
  for (const event of events) {
    if (event.kind === "run" && event.phase === "ready") {
      flow.scene = "ready";
      // What a newcomer has burst comes again.
      if (page.showing === "burst") page.show("ready");
    } else if (event.kind === "run" && event.phase === "start") {
      flow.start();
      page.show("play");
    } else if (event.kind === "run" && event.phase === "over") {
      flow.over();
      page.show("burst");
    } else if (event.kind === "burst" && rules.learns) {
      page.show("burst");
      page.forgive();
    } else if (event.kind === "goal") {
      // On the first jelly that somebody ever sees any slice counts, and the line is far outside of the picture.
      stage.overlay.whole = event.number === 1 && rules.records.runs === 0 ? 0 : page.isNew ? RING.new : RING.known;
    } else if (event.kind === "pot" && event.gain === 0) shines = SHINES;
    else if (event.kind === "kept") {
      // A peeled one still hangs there, and nobody may burst it any more.
      stand.sharpen(false);
    }
  }
  picture.hear(events, real);
  shineOn(real);
  stand.draw(real, gap);
  page.look(real);
  sound.hear(events, real);
  page.hear(events);
  if (!settings.buzz) return;
  const buzz = pulse.hear(events, real);
  // Before a first finger was lifted Chrome does not allow it, and says so each time.
  if (buzz && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(buzz);
}

/** A picture that stands still is not drawn again by itself. */
const redraw = () => page.isHalted && requestAnimationFrame(() => stand.draw(0));
function arrange(): void {
  rules.resize(bench.half);
  page.place();
  redraw();
}
addEventListener("resize", arrange);

/** Milliseconds that a browser has to give the GPU back to a page that can be seen, and then to draw everything again. */
const GPU_BACK = 4000, GPU_LONG = 60_000;
canvas.addEventListener("webglcontextlost", () => {
  if (stage.isPlain) keep.write(PLAIN, navigator.userAgent);
  let waited = 0;
  const wait = setInterval(() => {
    if (stage.isAlive) {
      clearInterval(wait);
      redraw();
    } else if (!document.hidden && (waited += 100) >= (canvas.getContext("webgl2")?.isContextLost() ? GPU_BACK : GPU_LONG)) {
      // Some never do, and then only a new page helps.
      clearInterval(wait);
      location.reload();
    }
  }, 100);
});

/** Where a press began, to tell a tap from a swipe. */
let pressed: { id: number; x: number; y: number; time: number } | null = null;
addEventListener("pointerdown", ({ pointerId: id, clientX: x, clientY: y, timeStamp: time, pointerType, target }) => {
  sound.unlock();
  isFinger = pointerType !== "mouse";
  pressed = null;
  if (target !== canvas) return;
  // One touch anywhere, and the next jelly comes.
  if (!flow.touch()) pressed = { id, x, y, time };
}, { capture: true });
addEventListener("pointerup", ({ pointerId: id, clientX: x, clientY: y, timeStamp: time }) => {
  if (pressed?.id !== id || time - pressed.time > TAP.time || Math.hypot(x - pressed.x, y - pressed.y) > TAP.way) return;
  if (!bench.touches({ x: ((2 * x) / innerWidth - 1) * bench.half.x, y: (1 - (2 * y) / innerHeight) * bench.half.y })) return;
  // Who taps sees how it is done. In play that keeps nothing, because to touch, think again and lift is the same.
  if (flow.scene === "play") page.nudge(rules.can);
  else if (flow.scene === "ready") void show();
});
addEventListener("keydown", (event) => {
  const { key, repeat, metaKey, ctrlKey, altKey } = event;
  if (page.isHalted || repeat || metaKey || ctrlKey || altKey) return;
  sound.unlock();
  if (key === "Escape" || key === "p") halt(true);
  // A button that has the focus is pressed by itself.
  else if ((key === " " || key === "Enter") && !(document.activeElement instanceof HTMLButtonElement)) {
    if (flow.scene === "play") keepIt();
    else if (!flow.touch() && flow.scene === "ready") void show();
  } else return;
  event.preventDefault();
});
keepStill(canvas);

let last = performance.now();
/** How many frames in a row went wrong. The game gets over one, but not over a second of them. */
let wrong = 0;
const TOO_WRONG = 60;
/** A phone that lies on the table stays cool: milliseconds without a touch until the picture is drawn 30 times a second, and not at all. */
const RESTS = { slow: 12_000, stop: 120_000 } as const, SLOWLY = 30;
let touched = performance.now();
for (const type of ["pointerdown", "pointermove", "keydown", "resize"]) addEventListener(type, () => (touched = performance.now()), { capture: true, passive: true });
document.addEventListener("visibilitychange", () => (touched = performance.now()));

function frame(now: number): void {
  if (wrong === TOO_WRONG) return page.giveUp();
  requestAnimationFrame(frame);
  const alone = flow.scene === "ready" ? now - touched : 0, isSlow = alone > RESTS.slow;
  if (page.isHalted || alone > RESTS.stop || (isSlow && now - last < SLOWLY)) return void (page.isHalted && (last = now));
  const gap = Math.max(0, (now - last) / 1000), real = Math.min(LONGEST, gap);
  last = now;
  wrong++;
  if (flow.scene === "ready") stage.change();
  flow.step(real);
  // Pictures that come late on purpose are no reason to make them simpler.
  advance(real, isSlow ? 1 / 60 : gap);
  page.frame(real);
  wrong = 0;
}

apply();
arrange();
await next("bench");
await stand.started;
// If the GPU is lost already, the loading screen stays until it is back.
while (!stage.isAlive) await new Promise((done) => setTimeout(done, 50));
await Promise.race([stand.ready, new Promise((done) => setTimeout(done, PATIENCE))]);
await next("first");
const isDriven = new URLSearchParams(location.search).has("driven");
begin("title");
// The first pictures take longest, and nobody has to see that.
for (let i = 0; i < 2; i++) advance(1 / 60);
if (!isDriven) {
  last = performance.now();
  requestAnimationFrame(frame);
}
performance.mark("ready");
openUp();
if (import.meta.env.PROD) void keepFresh("./sw.js", () => flow.scene !== "ready").catch(() => {});

if (import.meta.env.DEV) Object.assign(window, { stand, bench, rules, flow, page, picture, sound, advance });
