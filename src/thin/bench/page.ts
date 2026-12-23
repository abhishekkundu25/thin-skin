import { Fingers } from "../../arena/fingers";
import type { MouldId } from "../../core/types";
import { createStage, type Stage } from "../../render/stage";
import type { GameEvent, Spot } from "../contract";
import { JellyBench } from "./bench";
import { EYE } from "./feel";
import { FILLED } from "./filled";
import { prepareMoulds } from "./moulds";

type Phase = "start" | "move" | "end";

export interface BenchPage {
  readonly bench: JellyBench;
  readonly stage: Stage;
  /** Settles when there is something to be seen. Before that nothing is drawn. */
  readonly started: Promise<void>;
  /** Settles when nothing is left to prepare. One can play before that, but then a first jelly or cut may stutter. */
  readonly ready: Promise<void>;
  /**
   * Hears where the finger goes, at once, so that a trail drawn from it is in the picture of the frame in which the finger
   * moved. `bench.aim` says where the straight cut would go.
   */
  onStroke: ((phase: Phase, at: Spot) => void) | null;
  /** With false a finger only strokes: `onStroke` hears of it, and nothing is cut. With true the next stroke cuts again. */
  sharpen(on: boolean): void;
  /** While the world stands still the blade does so too, and what a finger goes over in the meantime is not cut later. */
  halt(on: boolean): void;
  /** The blade goes there, as if a finger did. */
  stroke(phase: Phase, at: Spot): void;
  /** Goes on by `real` seconds. Returns what happened. */
  step(real: number): readonly GameEvent[];
  /** Draws, after everybody has heard what happened. The last picture was `gap` seconds ago. */
  draw(real: number, gap?: number): void;
}

/** Puts a bench on a canvas and lets one finger at a time hold the blade. The caller has the clock. The first of the moulds is made first. */
export function openBench(canvas: HTMLCanvasElement, moulds: readonly MouldId[] = FILLED, isPlain = false): BenchPage {
  const stage = createStage(canvas, EYE, isPlain), bench = new JellyBench(stage), made = prepareMoulds(moulds);

  const fit = (): void => {
    stage.resize(innerWidth, innerHeight, devicePixelRatio);
    bench.resize({ x: stage.half.x, y: stage.half.y });
  };
  addEventListener("resize", fit);
  fit();
  const started = stage.start(), rehearsed = started.then(() => bench.rehearse(() => stage.render(0)));

  let sharp = true, cuts = false, halted = false;
  /** Where a finger holds the blade. */
  let held: Spot | null = null;
  const go = (phase: Phase, at: Spot): void => {
    if (phase === "start") cuts = sharp;
    if (cuts) bench.stroke(phase, at);
    page.onStroke?.(phase, at);
  };
  const stroke = (phase: Phase, at: Spot): void => {
    held = phase === "end" ? null : at;
    if (!halted) go(phase, at);
  };
  const fingers = new Fingers((phase, { x, y }) => stroke(phase, { x: ((2 * x) / innerWidth - 1) * bench.half.x, y: (1 - (2 * y) / innerHeight) * bench.half.y }));
  canvas.addEventListener("pointerdown", (event) => {
    fingers.down(event);
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // It is up again already.
    }
  });
  canvas.addEventListener("pointermove", (event) => {
    // A mouse whose button went up where nobody could see it.
    if (event.pointerType === "mouse" && event.buttons === 0) return fingers.forget(event.pointerId);
    // Safari has them only since 2024, and no browser has them on a page without https.
    const steps = event.getCoalescedEvents?.() ?? [];
    fingers.move(event, steps.length ? steps : [event]);
  });
  canvas.addEventListener("pointerup", (event) => fingers.up(event));
  // Some browsers say that it was at 0, 0 then.
  canvas.addEventListener("pointercancel", ({ pointerId }) => fingers.forget(pointerId));
  // Whatever is lifted while the page is away is never told.
  for (const type of ["blur", "pagehide"]) addEventListener(type, () => fingers.forgetAll());
  document.addEventListener("visibilitychange", () => document.hidden && fingers.forgetAll());
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  const page: BenchPage = {
    bench, stage, stroke, onStroke: null,
    started, ready: Promise.all([made, rehearsed]).then(() => {}),
    sharpen(on) {
      sharp = on;
      if (on || !cuts) return;
      cuts = false;
      bench.stroke("end", bench.blade.at);
    },
    halt(on) {
      if (held && on !== halted) {
        halted = false;
        go(on ? "end" : "start", held);
      }
      halted = on;
    },
    step: (real) => bench.step(real),
    draw: (real, gap) => stage.render(real, gap),
  };
  return page;
}
