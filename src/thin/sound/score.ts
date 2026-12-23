import type { GameEvent, LiquidId, Spot } from "../contract";
import { type Output, unit } from "./mix";
import { note, pitch, Song, thinness } from "./song";

type EventOf<K extends GameEvent["kind"]> = Extract<GameEvent, { kind: K }>;
const breath = 0.446;
const rimNotes = [-5, -3, 0, 2, 7, 9, 11, 12];
const digits = (n: number) => Math.min(4, Math.max(1, Math.ceil(Math.log10(n + 1))));
const pan = ({ x }: Spot) => 0.76 * Math.tanh(x / 1.5);
const pace = (speed: number) => Math.sqrt(unit(speed / 35));
const liquid = (id: LiquidId | null) => id === "cherry" ? 1.15 : id === "raspberry" ? 1.29 : 1;

export class Score {
  private readonly song: Song;
  private burst = -Infinity;
  private lastCut = -Infinity;
  private lastDrop = -Infinity;
  private lastRecord = -Infinity;
  private crowd = 0;
  private rim = 0;
  private over = false;
  private best = 0;

  constructor(private readonly out: Output, seed: number) {
    this.song = new Song(out, seed);
  }

  button(time: number, allowed = true) {
    if (allowed) this.out.play("pearl", time, 0.18, 1.5, 0, 3);
    else {
      this.out.play("body", time, 0.18, 1.26, 0, 3);
      this.out.play("body", time + 0.092, 0.14, 0.89, 0, 3);
    }
  }

  hear(events: readonly GameEvent[], now: number) {
    for (const e of events) {
      switch (e.kind) {
        case "run":
          if (e.phase !== "over") this.best = e.best;
          if (e.phase === "over") {
            if (!this.over) this.break(now, 0, 1, 0);
            // The end card arrives after the burst. Its best already includes this run.
            if (this.best > 0 && e.score > this.best) this.feast(Math.max(now, this.burst + 0.9), true);
          } else if (e.phase === "start" && !this.over) {
            // The rules announce the start just after the first shave.
            this.song.quiet = false;
          } else {
            this.over = false;
            this.rim = 0;
            this.out.cancel("rim", now);
            this.lastCut = this.lastRecord = this.lastDrop = -Infinity;
            this.song.reset(now, e.phase === "ready", Math.max(0, this.burst + breath - now));
            this.out.cancel("count", now);
            this.out.cancel("ring", now);
            this.out.cancel("chord", now);
          }
          break;
        case "heat": this.song.heat = unit(e.level); break;
        case "dare": this.song.dare = unit(e.level); break;
        case "hung":
          this.song.skin = e.skin;
          this.out.play("hang", now, 0.26, 0.91 + 0.12 * unit(e.skin / 20), pan(e.at), 3);
          break;
        case "blade":
          if (!this.over) this.out.blade(now, pace(e.speed), pan(e.at));
          break;
        case "past":
          if (!this.over) this.out.play("past", now, 0.133, 1.13, pan(e.at), 1);
          break;
        case "shave":
          if (!this.over) this.shave(e, now);
          break;
        case "pot":
          if (e.ring) this.climb(e.ring, now);
          if (e.gain > 0) this.count(e, now);
          break;
        case "kept":
          this.keep(e, now);
          break;
        case "record": {
          if (now - this.lastRecord < 0.32) break;
          this.lastRecord = now;
          const at = Math.max(now, this.burst + breath);
          if (e.what === "score") {
            this.feast(at + 0.23, false);
            break;
          }
          this.out.play("pearl", at + 0.086, 0.094, pitch(7), -0.23, 2, "ring");
          this.out.play("crystal", at + 0.177, 0.099, pitch(e.what === "skin" ? 14 : 12), 0.24, 3, "ring");
          break;
        }
        case "burst":
          this.break(now, e.deep, liquid(e.liquid), pan(e.at));
          break;
        case "lost":
          // The first spill costs the pot but lets the player try again in the same run.
          if (e.pot && !events.some(a => a.kind === "run" && a.phase === "over")) this.spill(e, now);
          break;
        case "gush":
        case "splash":
          if (now - this.lastDrop < 0.088 || now - this.burst < 0.55 || this.over) break;
          this.lastDrop = now;
          this.out.play("drip", now, 0.038 + 0.098 * unit(e.strength), liquid(e.liquid), pan(e.at), 0);
          break;
      }
    }
    this.song.advance(now);
  }

  private shave(e: EventOf<"shave">, now: number) {
    this.song.skin = e.thinnest;
    const side = pan(e.at);
    const fast = pace(e.speed);
    const weight = Math.sqrt(unit(e.slice / 0.22));
    const thin = thinness(e.skin);
    const n = note(e.skin);
    this.crowd = 1 + this.crowd * Math.exp((this.lastCut - now) / 0.16);
    this.lastCut = now;
    const level = (0.73 + 0.27 * fast) / Math.sqrt(this.crowd);
    const edge = (0.53 + 0.61 * fast + 0.4 * thin) * liquid(e.liquid);
    this.out.play("shear", now, level * 0.51, edge, side, 5);
    this.out.play("body", now + 0.003, level * (0.14 + 0.28 * weight) * (1 - 0.18 * thin), 1.34 - 0.61 * weight, side, 4);
    if (thin < 0.8) this.out.play("felt", now, level * 0.183 * (1 - thin), pitch(n), side, 3, "ring");
    if (thin > 0) this.out.play("crystal", now, level * 0.231 * thin, pitch(n - 12), side, 4, "ring");
    this.out.duck(now);
  }

  private climb(progress: number, now: number) {
    const step = Math.floor(unit(progress) * rimNotes.length);
    if (step <= this.rim) return;
    this.rim = step;
    this.out.cancel("rim", now);
    const speed = pitch(rimNotes[step - 1]);
    if (step === rimNotes.length) {
      this.out.play("rim", now + 0.08, 0.2, speed, 0, 4);
      return;
    }
    // Two sides of the same ring. The gap in time and pitch narrows until they meet.
    const gap = 1 - progress;
    this.out.play("rim", now + 0.18, 0.09 + 0.06 * progress, speed, -0.49, 3, "rim");
    if (progress >= 0.5) {
      this.out.play("rim", now + 0.18 + gap * 0.31, 0.118, speed * (1 - gap * 0.031), 0.49, 3, "rim");
    }
  }

  private count(e: EventOf<"pot">, now: number) {
    this.out.cancel("count", now);
    const count = digits(e.gain);
    for (let i = 0; i < count; i++) {
      const speed = pitch(-5 + i * 2);
      this.out.play("pearl", now + 0.062 + i * 0.048, 0.078 - i * 0.008, speed, pan(e.at), 1, "count");
    }
  }

  private spill(e: EventOf<"lost">, now: number) {
    const count = digits(e.pot);
    const side = pan(e.at);
    // The counter runs backwards. The ticks fall faster and finally hit the floor.
    const at = Math.max(now, this.burst + 0.56);
    for (let i = 0; i < count; i++) {
      this.out.play("pearl", at + i * (0.148 - 0.015 * i), 0.145 - i * 0.018,
        pitch(-5 + (count - i - 1) * 2), side * (1 - i / count), 2, "count");
    }
    this.out.play("drip", at + count * (0.148 - 0.015 * count), 0.142, 0.76, 0, 3, "count");
  }

  private keep(e: EventOf<"kept">, now: number) {
    const size = e.peeled ? 1 : unit(Math.log2(1 + e.gain / 40) / 6);
    if (e.peeled) this.climb(1, now);
    this.rim = 0;
    this.out.cancel("rim", now);
    this.song.release(now, e.peeled ? 1.14 : 0.79);
    this.out.cancel("count", now);
    this.out.cancel("ring", now);
    this.out.cancel("chord", now);
    this.out.play("land", now, 0.31 + 0.21 * size, 1, 0, 5, "chord");
    for (const [i, n] of [-5, 0, 4, 9, 14, 19].entries()) {
      if (i >= 3 + Math.round(3 * size)) break;
      const level = (0.193 + 0.046 * size) * 0.85 ** i;
      this.out.play("felt", now + 0.018 + i * 0.046, level, pitch(n), i % 2 ? 0.35 : -0.35, 4, "chord");
    }
    this.out.play("crystal", now + 0.13, 0.116 + size * 0.057, 1, pan(e.at), 4, "chord");
    if (e.peeled) {
      for (const [i, n] of [0, 4, 7, 12, 16, 19, 24].entries()) {
        this.out.play("crystal", now + 0.23 + i * 0.085, 0.158 * 0.9 ** i, pitch(n), 0.6 - i * 0.2, 3, "chord");
      }
    }
  }

  private feast(at: number, finale: boolean) {
    // A quick turn at the keep. Spread it out when the score rolls up at the end.
    const beat = finale ? 0.27 : 0.095;
    if (finale) {
      this.out.play("land", at, 0.35, 1, 0, 4, "chord");
      for (const [i, n] of [-5, 0, 4, 7].entries()) {
        this.out.play("felt", at + i * 0.059, 0.187, pitch(n), 0.42 - 0.28 * i, 3, "chord");
      }
    }
    for (const [i, n] of [9, 7, 4, 12].entries()) {
      this.out.play("crystal", at + beat * i, finale ? 0.178 : 0.128, pitch(n), -0.45 + 0.3 * i, 3, "chord");
    }
    this.out.play("gold", at + 2 * beat, 0.139, 1, -0.76, 2, "chord");
    this.out.play("gold", at + 3 * beat, 0.121, 1.002, 0.76, 2, "chord");
  }

  private break(now: number, deep: number, speed: number, side: number) {
    this.over = true;
    this.burst = now;
    this.out.quiet(now);
    this.song.reset(now, true, breath);
    this.out.play("snap", now, 0.44, 1.16 - 0.31 * unit(deep / 4), side, 6);
    this.out.play("honey", now + 0.016, 0.386, speed, side * 0.6, 5);
    this.out.play("plunge", now + 0.014, 0.307, 1, 0, 6);
    this.out.play("drip", now + 0.132, 0.16, speed * 1.21, -side, 4);
  }
}
