import { unit, type Output } from "./mix";
import { random } from "./random";

// D, E, A, B. Save the major third for the moment the pot lands.
const lines = [
  [7, 14, 9, 7], [2, 9, 7, 0], [12, 9, 2, 7], [9, 7, 14, 12],
  [2, 7, 9, 14], [7, 2, 0, -3], [14, 12, 7, 9], [9, 2, 7, 2],
];
const bass = [0, -3, 7, 2, 0, 7, -3, 7];
const ladder = [0, 2, 7, 9, 12, 14, 19, 23, 24];
const suspension = [-5, -3, 0, 2, 7, 9, 12, 14, 19];
export const pitch = (n: number) => 2 ** (n / 12);
const depth = (mm: number) => Math.max(0, Math.log2(20 / Math.max(0.05, mm)));
const rung = (mm: number) => Math.min(ladder.length - 1, Math.round(depth(mm)));
export const note = (mm: number) => ladder[rung(mm)];
export const thinness = (mm: number) => unit(depth(mm) / depth(0.2));

export class Song {
  heat = 0;
  dare = 0;
  skin = 20;
  private step = 0;
  private next = 0;
  private beat = 0;
  private bow = 0;
  private side = 1;
  private line = lines[0];
  private quiet = true;
  private readonly r: () => number;

  constructor(private readonly out: Output, seed: number) {
    this.r = random(seed);
  }

  reset(time: number, quiet: boolean, rest: number) {
    this.quiet = quiet;
    this.heat = 0;
    this.release(time, rest);
  }

  release(now: number, rest: number) {
    this.out.cancel("music", now);
    this.out.cancel("pulse", now);
    this.out.cancel("bow", now);
    this.skin = 20;
    this.dare = 0;
    this.next = this.bow = this.beat = now + rest;
    this.step = 0;
  }

  // Time comes from the sound device. Skip missed beats instead of catching up in a clump.
  advance(now: number) {
    const thin = thinness(this.skin);
    const tension = this.quiet ? 0 : 0.63 * thin + 0.37 * this.dare;
    const heat = this.quiet ? 0 : this.heat;
    const ahead = now + 0.068;
    if (this.next < now - 0.08) this.next = now;
    if (this.next <= ahead) {
      this.pluck(Math.max(this.next, now), tension, heat);
      this.next += 30 / (66 + heat * 16 + tension * 6);
    }
    if (tension > 0.12 && this.bow <= ahead) {
      const at = Math.max(this.bow, now);
      const speed = pitch(suspension[rung(this.skin)]);
      this.side *= -1;
      this.out.play("rub", at, 0.042 + 0.111 * tension, speed, this.side * 0.29, 3, "bow");
      // Two overlapping swells. The second comes closer to unison as the skin thins.
      if (tension > 0.42) {
        this.out.play("rub", at, 0.068 * tension, speed * (1.012 - 0.009 * tension), -this.side * 0.41, 2, "bow");
      }
      this.bow = at + 1.25 / speed;
    }
    if (tension > 0.22 && this.beat <= ahead) {
      const at = Math.max(this.beat, now);
      const level = 0.036 + 0.28 * tension ** 1.6;
      const interval = 60 / (47 + 62 * tension + 7 * heat);
      this.out.play("heart", at, level, 1, 0, 3, "pulse");
      this.out.play("heart", at + 0.08 + 0.118 * interval, level * 0.61, 1.21, 0.03, 2, "pulse");
      this.beat = at + interval;
    }
  }

  private pluck(time: number, tension: number, heat: number) {
    const i = this.step % 6;
    const bar = Math.floor(this.step++ / 6);
    const gain = (this.quiet ? 0.61 : 1) * (1 - unit(1.17 * tension ** 2));
    const side = bar % 2 ? -1 : 1;
    if (i === 0) {
      this.line = lines[Math.floor(this.r() * lines.length)];
      if (tension < 0.65) this.out.play("string", time, 0.237 * gain, pitch(bass[bar % bass.length]), 0, 1, "music");
      if (gain > 0) this.out.play("felt", time, 0.161 * gain, pitch(this.line[0] - 12), -side * 0.27, 2, "music");
    }
    if (gain === 0) return;
    const index = i === 1 ? 1 : i === 3 ? 2 : i === 5 ? 3 : 0;
    if (!index || (i === 5 && this.r() > heat * 0.5 + 0.17) || (i === 1 && this.r() < 0.27)) return;
    const level = gain * (0.089 + 0.047 * this.r());
    this.out.play("felt", time + 0.021 * this.r(), level, pitch(this.line[index]), side * 0.34, 1, "music");
  }
}
