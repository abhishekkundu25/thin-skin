import type { GameEvent, Listener } from "../contract";
import { loadPlayer, Mixer, unit } from "./mix";
import { Score } from "./score";
import type { Bank } from "./bank";

export interface Sound extends Listener {
  unlock(): void;
  pause(): void;
  resume(): void;
  button(allowed?: boolean): void;
  setMusic(level: number): void;
  setEffects(level: number): void;
  setMuted(muted: boolean): void;
  dispose(): void;
}

export function createSound(seed = Math.floor(Math.random() * 2 ** 32)): Sound {
  const levels = { music: 1, effects: 1, muted: false };
  const events = new AbortController();
  const options = { signal: events.signal, capture: true };
  let ctx: AudioContext | undefined;
  let bank: Bank | undefined;
  let worklet: boolean | undefined;
  let mixer: Mixer | undefined;
  let score: Score | undefined;
  let background = document.hidden;
  let unlocked = false;
  let first = true;
  let warm: "waiting" | "asked" | "done" = "waiting";
  let paused = false;
  let preview: "music" | "effects" | undefined;
  let pendingButton: boolean | undefined;
  const pending = new Map<string, GameEvent>();
  let opening: { at: number; frame: readonly GameEvent[] } | undefined;

  // Keep state across a call, without playing every missed swipe on return.
  function remember(batch: readonly GameEvent[]) {
    for (const e of batch) {
      if (e.kind === "run" && e.phase !== "start") pending.clear();
      if (e.kind === "run" || e.kind === "heat" || e.kind === "dare") pending.set(e.kind, e);
    }
  }

  function hear(batch: readonly GameEvent[]) {
    if (unlocked && ctx?.state === "running") warm = "done";
    if (unlocked && paused && preview && ctx?.state === "running" && mixer && !background) {
      mixer.preview(preview, levels[preview], ctx.currentTime);
      preview = undefined;
    }
    // Touch can activate the device only on lift. Put the first cut on its stopped clock.
    const cut = first && unlocked && batch.some(e => e.kind === "shave" || e.kind === "burst");
    if (!mixer && unlocked && !paused && !background && (cut || batch.some(e => e.kind === "hung"))) {
      // The samples or worklet can still be in flight. Keep the cut and its pot together.
      opening = { at: performance.now(), frame: batch };
      return;
    }
    if (paused || !unlocked || !ctx || !mixer || !score || background || (ctx.state !== "running" && !cut)) {
      return remember(batch);
    }
    first = false;
    const now = mixer.frame(ctx.currentTime);
    if (pending.size) {
      batch = [...pending.values(), ...batch];
      pending.clear();
    }
    if (pendingButton !== undefined) {
      score.button(now, pendingButton);
      pendingButton = undefined;
    }
    score.hear(batch, now);
    mixer.flush();
  }

  function ready() {
    if (!ctx || !bank || worklet === undefined || events.signal.aborted) return;
    mixer = new Mixer(ctx, bank, seed, worklet, levels);
    score = new Score(mixer, seed);
    if (paused) mixer.pause(ctx.currentTime);
    if (opening && performance.now() - opening.at > 180) {
      remember(opening.frame);
      opening = undefined;
    }
    hear(opening?.frame ?? []);
    opening = undefined;
  }

  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<Bank>) => {
    worker.terminate();
    bank = data;
    ready();
  };
  worker.postMessage(seed);

  // On Chrome, opening the device can block the main thread for an entire swipe.
  function open() {
    let device: AudioContext;
    try {
      device = new AudioContext({ latencyHint: "interactive" });
    } catch {
      return;
    }
    if (ctx) {
      ctx.onstatechange = null;
      void ctx.close().catch(() => {});
      mixer = score = worklet = undefined;
    }
    ctx = device;
    if (unlocked || device.state === "running") warm = "done";
    if (!unlocked) void device.suspend().catch(() => {});
    device.onstatechange = () => {
      if (background || document.hidden) hide();
      else if (device.state === "running") hear([]);
      else wake();
    };
    void loadPlayer(device).then(loaded => {
      if (device !== ctx) return;
      worklet = loaded;
      ready();
    });
  }

  function wake() {
    if (!unlocked || background || document.hidden || !ctx || ctx.state === "running" || ctx.state === "closed") return;
    if (warm !== "done") {
      if (navigator.userActivation?.hasBeenActive === false) return;
      warm = "asked";
    }
    void ctx.resume().catch(() => {});
  }

  document.addEventListener("visibilitychange", () => document.hidden ? hide() : show(), options);
  window.addEventListener("pagehide", hide, options);
  window.addEventListener("pageshow", show, options);
  for (const event of ["focus", "pointerup", "touchend", "keydown"]) window.addEventListener(event, wake, options);
  open();

  function hide() {
    background = true;
    opening = undefined;
    if (ctx?.state === "running") void ctx.suspend().catch(() => {});
  }

  function show() {
    background = false;
    wake();
  }

  function update() {
    if (ctx) mixer?.levels(levels, ctx.currentTime);
  }

  function setLevel(kind: "music" | "effects", value: number) {
    const gain = unit(value);
    if (levels[kind] === gain) return;
    levels[kind] = gain;
    update();
    if (paused) {
      preview = kind;
      hear([]);
    }
  }

  return {
    hear,
    pause() {
      if (paused) return;
      paused = true;
      opening = undefined;
      if (ctx) mixer?.pause(ctx.currentTime);
    },
    resume() {
      if (!paused) return;
      paused = false;
      preview = undefined;
      if (ctx) mixer?.resume(ctx.currentTime);
      wake();
      hear([]);
    },
    unlock() {
      if (events.signal.aborted) return;
      unlocked = true;
      // A pre-opened iPhone context can stay suspended after resume. Retry once in a fresh gesture.
      if (!ctx || ctx.state === "closed" || (warm === "asked" && ctx.state === "suspended")) open();
      wake();
    },
    button(allowed = true) {
      if (paused) preview = "effects";
      else pendingButton = allowed;
      hear([]);
    },
    setMusic(level) {
      setLevel("music", level);
    },
    setEffects(level) {
      setLevel("effects", level);
    },
    setMuted(muted) {
      levels.muted = muted;
      update();
    },
    dispose() {
      events.abort();
      worker.terminate();
      if (ctx) {
        ctx.onstatechange = null;
        void ctx.close().catch(() => {});
      }
      bank = mixer = score = ctx = undefined;
    },
  };
}
