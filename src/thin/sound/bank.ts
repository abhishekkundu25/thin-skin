import {
  addBell, addBubble, addNoise, addThud, between, createTape, finish, pitchBetween, type Tape,
} from "../../audio/dsp";
import { random } from "./random";

export const rate = 32000;
const D = 293.66477;
const tau = Math.PI * 2;

function hiss(t: Tape, at: number, from: number, to: number, attack: number, decay: number, gain: number, q = 1) {
  addNoise(t, at, attack + decay * 6, {
    freq: s => to + (from - to) * Math.exp(-s / decay),
    gain: s => gain * Math.min(1, s / attack) * Math.exp(-s / decay),
    resonance: q,
  });
}

function mode(t: Tape, freq: number, gain: number, attack: number, decay: number, at = 0) {
  addBell(t, at, { freq, gain, attack, decay });
}

// Filaments let go in clusters. The last few have further to stretch.
function threads(t: Tape, at: number, span: number, hz: number, count: number, gain: number) {
  const r = t.random;
  for (let i = 0; i < count; i++) {
    const u = (i + r()) / count;
    addBubble(t, at + span * u ** 1.6, {
      freq: hz * pitchBetween(r, 0.58, 2.8) * (1.4 - u * 0.8),
      gain: gain * between(r, 0.36, 1) * (1 - 0.48 * u),
      ring: between(r, 1.3, 2.8), rise: between(r, 0.05, 0.34),
    });
  }
}

function shear(t: Tape) {
  const hz = between(t.random, 1050, 1380);
  hiss(t, 0, 4600, 900, 0.00045, 0.009, 0.24);
  hiss(t, 0.004, 510, 3500, 0.022, 0.023, 0.14, 2.7);
  addBubble(t, 0.001, { freq: hz, gain: 0.85, rise: -0.11, ring: 2 });
  threads(t, 0.004, 0.076, hz * 0.73, 17, 0.38);
  addBubble(t, 0.044, { freq: hz * 0.34, gain: 0.39, rise: 0.32, ring: 2.6 });
}

function meat(t: Tape) {
  const hz = between(t.random, 152, 187);
  addThud(t, 0, { freq: hz, gain: 1, attack: 0.002, decay: 0.042, drop: 1.22, sway: 0.14, swayRate: 12 });
  hiss(t, 0.002, 820, 180, 0.007, 0.033, 0.14, 2);
  addBubble(t, 0.037, { freq: hz * 1.66, gain: 0.66, rise: 0.27, ring: 3.3 });
}

function snap(t: Tape) {
  hiss(t, 0, 4100, 1170, 0.00032, 0.005, 0.26);
  for (const [at, hz] of [[0, 1120], [0.004, 610], [0.011, 352]]) {
    addThud(t, at, { freq: hz, gain: 0.73, attack: 0.0007, decay: 0.009,
      drop: 0.93, dropTime: 0.005, swayRate: 0, sway: 0 });
  }
  hiss(t, 0.012, 2300, 440, 0.001, 0.031, 0.23, 2.3);
  threads(t, 0.006, 0.085, 960, 19, 0.41);
}

function honey(t: Tape) {
  hiss(t, 0, 1650, 165, 0.021, 0.093, 0.13, 3.6);
  threads(t, 0, 0.21, 465, 38, 0.38);
  // The last big bubble catches, rises and pops.
  for (const [at, freq, gain] of [[0.026, 262, 0.64], [0.11, 136, 0.82], [0.215, 252, 0.61], [0.243, 579, 0.36]]) {
    addBubble(t, at, { freq, gain, rise: 0.31, ring: 2.1 });
  }
}

function plunge(t: Tape) {
  let phase = 0;
  for (let i = 0; i < t.samples.length; i++) {
    const s = i / rate;
    phase += tau / rate * (41 + 254 * Math.exp(-s / 0.058) + 9 * Math.sin(37 * s));
    const env = Math.min(1, s / 0.012, (0.34 - s) / 0.09);
    t.samples[i] = env * (Math.sin(phase) + 0.42 * Math.sin(2 * phase) + 0.21 * Math.sin(3 * phase));
  }
}

// A wet finger on a bowl. Its two close modes beat at different rates as it turns.
function rub(t: Tape) {
  const r = t.random;
  const beat = between(r, 0.53, 1.09);
  const phase = tau * r();
  const env = (s: number) => Math.sin(Math.PI * s / 2.6) ** 2;
  for (let i = 0; i < t.samples.length; i++) {
    const s = i / rate;
    const p = tau * D * s + 0.14 * Math.sin(21 * s + phase) - 0.83 * Math.sin(5 * s);
    const turn = Math.sin(tau * beat * s + phase);
    t.samples[i] = env(s) * (Math.sin(p) + 0.31 * Math.sin(p + tau * beat * s)
      + (0.1 + 0.055 * turn) * Math.sin(2.702 * p) + 0.046 * Math.sin(4.16 * p));
  }
  addNoise(t, 0, 2.6, { freq: s => 1650 + 560 * Math.sin(7 * s), gain: s => 0.025 * env(s), resonance: 5 });
}

// A fingertip slips up to the pitch of the rim, then leaves it vibrating.
function rim(t: Tape) {
  for (let i = 0; i < t.samples.length; i++) {
    const s = i / rate;
    const p = tau * 2 * D * (s + 0.0028 * Math.exp(-s / 0.032));
    const env = (1 - Math.exp(-s / 0.024)) * Math.exp(-s / 0.225);
    t.samples[i] = env * (Math.sin(p) + 0.23 * Math.sin(2 * p) + 0.14 * Math.sin(3.16 * p) * Math.exp(-s / 0.05));
  }
  hiss(t, 0, 870, 2650, 0.018, 0.032, 0.039, 4);
}

// Tiny struck flecks, high and close together at first, settling into D major.
function gold(t: Tape) {
  const tones = [2, 2.52, 3, 4, 5.04, 6, 8];
  const r = t.random;
  for (let i = 0; i < 24; i++) {
    const u = (i + r()) / 24;
    const hz = D * tones[Math.floor(r() * (7 - 4 * u))] * between(r, 0.997, 1.003);
    const at = 0.78 * u ** 1.38;
    mode(t, hz, (1 - 0.7 * u) * between(r, 0.4, 1), 0.003, 0.04 + u * 0.07, at);
    mode(t, hz * 2.013, 0.18 * (1 - u), 0.001, 0.027, at);
  }
}

function felt(t: Tape) {
  mode(t, D, 1, 0.006, 0.59);
  mode(t, D + 0.76, 0.43, 0.012, 0.64);
  mode(t, D * 2.001, 0.44, 0.005, 0.25);
  mode(t, D * 3.004, 0.17, 0.003, 0.14);
  mode(t, D * 4.01, 0.11, 0.003, 0.068);
  hiss(t, 0, 1100, 324, 0.004, 0.02, 0.095);
}

function string(t: Tape) {
  const hz = D / 4;
  for (const [n, gain] of [[1, 1], [2, 0.59], [3, 0.28], [4, 0.1], [5, 0.055]]) {
    mode(t, hz * n, gain, 0.089, 1.04 / Math.sqrt(n));
    mode(t, (hz + 0.36) * n, gain * 0.32, 0.22, 1.35 / n);
  }
  hiss(t, 0, 230, 490, 0.24, 0.49, 0.055, 1.3);
}

function crystal(t: Tape) {
  // Strike near the lip. The upper modes die away before the split fundamental.
  mode(t, 2 * D, 1, 0.002, 0.63);
  mode(t, 2 * D + 2.15, 0.33, 0.006, 0.53);
  mode(t, 5.38 * D, 0.26, 0.0017, 0.14);
  mode(t, 8.12 * D, 0.14, 0.001, 0.054);
  mode(t, 13.24 * D, 0.094, 0.0009, 0.018);
}

export function makeBank(seed: number) {
  const r = random(seed);
  const patch = (seconds: number, count: number, render: (t: Tape) => void, loop = false) =>
    Array.from({ length: count }, () => {
      const tape = createTape(rate, seconds, r, loop);
      render(tape);
      return finish(tape, 1);
    });

  return {
    shear: patch(0.22, 8, shear), body: patch(0.32, 5, meat), crystal: patch(3.4, 1, crystal),
    snap: patch(0.18, 5, snap), honey: patch(0.34, 5, honey), plunge: patch(0.34, 1, plunge),
    drip: patch(0.18, 5, t => {
      threads(t, 0, 0.084, 670, 9, 0.44);
      addBubble(t, 0.003, { freq: between(r, 240, 365), gain: 1, rise: 0.18, ring: 1.7 });
    }),
    hang: patch(0.55, 3, t => {
      hiss(t, 0, 300, 1100, 0.078, 0.057, 0.12, 2);
      addThud(t, 0.017, { freq: 145, gain: 1, attack: 0.036, decay: 0.108,
        drop: -0.3, dropTime: 0.062, swayRate: 7.8, sway: 0.16 });
      addBubble(t, 0.103, { freq: 319, gain: 0.36, ring: 3.3, rise: 0.14 });
    }),
    air: patch(1.5, 1, t => addNoise(t, 0, 1.5, {
      freq: s => 1620 + 210 * Math.sin(2 * tau * s), gain: () => 1, resonance: 1.9,
    }), true),
    past: patch(0.24, 3, t => hiss(t, 0, 2700, 640, 0.035, 0.041, 1, 1.7)),
    pearl: patch(0.22, 2, t => {
      mode(t, 2 * D, 1, 0.0014, 0.033);
      mode(t, 5.37 * D, 0.24, 0.001, 0.019);
      addBubble(t, 0.002, { freq: 765, gain: 0.31, rise: 0.19 });
      hiss(t, 0, 3110, 470, 0.001, 0.007, 0.16);
    }),
    land: patch(1.2, 1, t => {
      addThud(t, 0, { freq: D / 4, gain: 1, attack: 0.012, decay: 0.21,
        drop: 0.64, dropTime: 0.018, swayRate: 0, sway: 0 });
      mode(t, D / 2, 0.62, 0.036, 0.27);
      hiss(t, 0.031, 425, 1700, 0.12, 0.15, 0.083, 2);
    }),
    heart: patch(0.29, 2, t => {
      addThud(t, 0, { freq: between(r, 68, 72), gain: 1, attack: 0.014, decay: 0.046,
        drop: 0.51, dropTime: 0.037, swayRate: 0, sway: 0 });
      mode(t, 163, 0.47, 0.008, 0.042);
      hiss(t, 0, 407, 94, 0.012, 0.04, 0.1, 1.4);
    }),
    rim: patch(1.2, 1, rim), felt: patch(3.1, 1, felt), string: patch(4.6, 1, string), rub: patch(2.6, 3, rub),
    gold: patch(1.46, 3, gold),
  };
}

export type Bank = ReturnType<typeof makeBank>;
export type Patch = keyof Bank;
