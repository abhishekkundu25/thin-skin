/**
 * The rules without jelly, to be tried by hand. A swipe cuts, and a tap on the jelly, the space bar or the button below
 * keeps it. `?seed=7` chooses a run, `?new` plays as somebody who has never played, `?phone` makes the picture narrow, and
 * `?bot=good` lets a player made of code play, with `&nerve=late` for how much it dares.
 */
import type { GameEvent, Spot } from "../contract.ts";
import { createFlatBench } from "./flat.ts";
import { createFlatPicture } from "./flatview.ts";
import { createPlayer, HANDS, NERVES, type Player, type Skill } from "./players.ts";
import { random } from "./random.ts";
import { createRules, gripOf } from "./rules.ts";

const STORE = "thin-skin-flat", asked = new URLSearchParams(location.search), isPhone = asked.has("phone");
const canvas = document.querySelector<HTMLCanvasElement>("#picture")!, pen = canvas.getContext("2d")!;
const bench = createFlatBench({ x: 1, y: 1 }), picture = createFlatPicture(canvas, bench);
const rules = createRules(asked.has("new") ? undefined : { read: () => localStorage.getItem(STORE), write: (text) => localStorage.setItem(STORE, text) });

let wide = 0, high = 0, dense = 1;
function fit(): void {
  dense = Math.min(2, devicePixelRatio);
  high = innerHeight;
  wide = isPhone ? Math.min(innerWidth, 0.462 * high) : innerWidth;
  Object.assign(canvas.style, { width: `${wide}px`, height: `${high}px` });
  [canvas.width, canvas.height] = [wide * dense, high * dense];
  // As the real bench has it.
  const y = 18 * Math.max(Math.tan((14 * Math.PI) / 180), (0.225 * high) / wide);
  bench.half = { x: (y * wide) / high, y };
}
addEventListener("resize", fit);
fit();
const pixels = () => high / (2 * bench.half.y);

let heard: readonly GameEvent[] = [], over = 0, skin: { text: string; at: Spot; age: number; gain: string } | null = null;
let pot: Extract<GameEvent, { kind: "pot" }> | null = null, need = 0, said = "", bot: Player | null = null;

function begin(): void {
  const seed = Number(asked.get("seed") ?? Math.floor(Math.random() * 1e9)), isFinger = isPhone || matchMedia("(pointer: coarse)").matches;
  rules.start(seed, bench.half, gripOf(pixels(), isFinger));
  [over, skin, pot, said, heard] = [0, null, null, "", []];
  const skill = asked.get("bot") as Skill | null;
  if (skill) bot = createPlayer(HANDS[isPhone ? "thumb" : "mouse"][skill], NERVES[(asked.get("nerve") ?? "daring") as keyof typeof NERVES], pixels(), random(seed, 7));
}

const spotOf = (event: PointerEvent): Spot => {
  const { left, top } = canvas.getBoundingClientRect();
  return { x: (event.clientX - left - wide / 2) / pixels(), y: (high / 2 - event.clientY + top) / pixels() };
};
let pressed: { x: number; y: number } | null = null;
canvas.addEventListener("pointerdown", (event) => {
  canvas.setPointerCapture(event.pointerId);
  if (over > 0.4) begin();
  pressed = { x: event.clientX, y: event.clientY };
  bench.stroke("start", spotOf(event));
});
canvas.addEventListener("pointermove", (event) => {
  if (pressed) for (const step of event.getCoalescedEvents?.() ?? [event]) bench.stroke("move", spotOf(step));
});
for (const kind of ["pointerup", "pointercancel"] as const) {
  canvas.addEventListener(kind, (event) => {
    if (!pressed) return;
    bench.stroke("end", spotOf(event));
    const isTap = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 10;
    if (isTap && (bench.touches(spotOf(event)) || event.clientY > 0.86 * high)) rules.keep();
    pressed = null;
  });
}
addEventListener("keydown", (event) => {
  if (event.key !== " ") return;
  if (over > 0.4) begin();
  else rules.keep();
});

export const inMillimetres = (skin: number): string => (skin < 0.995 ? Math.max(0.01, skin).toFixed(2) : skin.toFixed(1));

function show(event: GameEvent): void {
  if (event.kind === "goal") [need, pot] = [event.need, null];
  else if (event.kind === "shave") skin = { text: inMillimetres(event.skin), at: event.at, age: 0, gain: "" };
  else if (event.kind === "pot") {
    [pot, need] = [event, event.need ?? need];
    if (skin) skin.gain = event.gain ? `+${event.gain}${event.word ? `  ${event.word}` : ""}` : "too thick";
  } else if (event.kind === "lost") said = `${inMillimetres(event.deep)} mm too deep${event.pot ? `, ${event.pot} was in the pot` : ""}`;
  else if (event.kind === "run" && event.phase === "over") over = 1e-3;
}

function write(text: string, x: number, y: number, size: number, colour = "#ffeed6", weight = 500): void {
  pen.font = `${weight} ${size * dense}px ui-rounded, system-ui`;
  pen.fillStyle = colour;
  pen.fillText(text, x * dense, y * dense);
}

function page(dt: number): void {
  const { score } = rules.tally, { best } = rules.records;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  write(String(score), wide / 2, 40, 34, "#ffeed6", 600);
  write(`best ${best.score}${best.skin === null ? "" : `   ${inMillimetres(best.skin)} mm`}`, wide / 2, 68, 13, "#c9a87e");
  if (skin && (skin.age += dt) < 1.4) {
    const out = Math.hypot(skin.at.x, skin.at.y) || 1, x = Math.min(wide - 70, Math.max(70, wide / 2 + (skin.at.x * (1 + 0.8 / out)) * pixels())), y = high / 2 - (skin.at.y * (1 + 0.8 / out)) * pixels();
    write(skin.text, x, y, 38, "#fff", 300);
    write(skin.gain, x, y + 28, 15, "#ffcf78");
  }
  if (over) {
    over += dt;
    write(said, wide / 2, 0.2 * high, 20, "#ffb0a0");
    write("Tap to go again", wide / 2, 0.8 * high, 16);
  } else if (pot?.can) write(`Keep ${pot.pot}   next ×${pot.times}`, wide / 2, 0.92 * high, 22, "#ffcf78", 600);
  else write(`${inMillimetres(need)} mm or thinner`, wide / 2, 0.92 * high, 16, "#c9a87e");
}

let last = performance.now();
function frame(now: number): void {
  // A tab that was away goes on where it was.
  const dt = Math.min(1 / 20, Math.max(0, (now - last) / 1000));
  last = now;
  const { commands, events } = rules.step(dt, heard);
  for (const command of commands) bench.do(command);
  if (bot) {
    bot.hear(events);
    if (over > 2.5) begin();
    else if (bot.play(bench, dt)) rules.keep();
  }
  const happened = [...bench.step(dt)];
  // Points belong to the cut of the frame before.
  [...events, ...happened].forEach(show);
  heard = happened;
  picture.draw([...events, ...happened], dt);
  page(dt);
  requestAnimationFrame(frame);
}
begin();
requestAnimationFrame(frame);
