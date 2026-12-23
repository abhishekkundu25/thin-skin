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
  let background = false;
  let paused = false;
  let preview: "music" | "effects" | undefined;
  let pendingButton: boolean | undefined;
  const pending = new Map<string, GameEvent>();
  let opening = -Infinity;

  // Keep state across a call, without playing every missed swipe on return.
  function hear(batch: readonly GameEvent[]) {
    if (paused && preview && ctx?.state === "running" && mixer && !background) {
      mixer.preview(preview, levels[preview], ctx.currentTime);
      preview = undefined;
    }
    if (paused || !ctx || !mixer || !score || background || ctx.state !== "running") {
      for (const e of batch) {
        if (e.kind === "run" && e.phase !== "start") pending.clear();
        if (ctx && !mixer && !paused && !background && (e.kind === "hung" || e.kind === "shave")) {
          // The first jelly can arrive while addModule is still in flight.
          pending.set("opening", e);
          opening = performance.now();
        }
        if (e.kind === "run" || e.kind === "heat" || e.kind === "dare") pending.set(e.kind, e);
      }
      return;
    }
    const now = mixer.frame(ctx.currentTime);
    if (pending.size) {
      if (performance.now() - opening > 180) pending.delete("opening");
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
    bank = undefined;
    score = new Score(mixer, seed);
    if (paused) mixer.pause(ctx.currentTime);
    hear([]);
  }

  // The title can be loading while these are made. No audio device is opened here.
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<Bank>) => {
    worker.terminate();
    bank = data;
    ready();
  };
  worker.postMessage(seed);

  function wake() {
    if (ctx && !background && !document.hidden && ctx.state !== "running" && ctx.state !== "closed") {
      void ctx.resume().catch(() => {});
    }
  }

  function hide() {
    background = true;
    pending.delete("opening");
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
      pending.delete("opening");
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
      if (!ctx) {
        // Do this on the title gesture. Opening a device inside hear can cost an entire swipe.
        try {
          ctx = new AudioContext({ latencyHint: "interactive" });
        } catch {
          return;
        }
        ctx.onstatechange = () => {
          if (background || document.hidden) hide();
          else if (ctx?.state === "running") hear([]);
          else wake();
        };
        if (document.hidden) hide();
        document.addEventListener("visibilitychange", () => document.hidden ? hide() : show(), options);
        window.addEventListener("pagehide", hide, options);
        window.addEventListener("pageshow", show, options);
        for (const event of ["focus", "pointerdown", "touchend", "keydown"]) {
          window.addEventListener(event, wake, options);
        }
        void loadPlayer(ctx).then(loaded => {
          worklet = loaded;
          ready();
        });
      }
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
