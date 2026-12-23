import { clamp } from "../../audio/dsp";
import type { Command, Start } from "./player";
import url from "./player.ts?worker&url";
import { random } from "./random";
import { rate, type Bank, type Patch } from "./bank";

const mix = {
  voices: 36, drive: 1.88, knee: 0.52, ceiling: 0.83, floor: 32,
  room: 0.15, feedback: 0.34, echoTone: 2740,
  duck: 0.69, release: 0.11, attack: 0.006, hold: 0.049,
  breeze: 0.098, glide: 0.025, coast: 0.064, airFade: 0.034, airSpeed: 0.47,
};

export interface Levels {
  music: number;
  effects: number;
  muted: boolean;
}

export type Part = "music" | "pulse" | "bow" | "count" | "chord" | "ring" | "rim";

export interface Output {
  play(name: Patch, time: number, level: number, speed: number, pan: number, rank: number, part?: Part): void;
  cancel(part: Part, time: number): void;
  blade(time: number, speed: number, pan: number): void;
  duck(time: number): void;
  quiet(time: number): void;
}

interface Voice {
  start: Start;
  part?: Part;
  node?: { source: AudioBufferSourceNode; volume: GainNode };
  end: number;
  rank: number;
}

export async function loadPlayer(ctx: BaseAudioContext) {
  if (!ctx.audioWorklet) return false;
  try {
    await ctx.audioWorklet.addModule(url);
    return true;
  } catch {
    return false;
  }
}

function ease(param: AudioParam, target: number, time: number, seconds = 0.012) {
  param.cancelScheduledValues(time);
  param.setTargetAtTime(target, time, seconds);
}

function curve() {
  const table = new Float32Array(4097);
  const width = mix.ceiling - mix.knee;
  for (let i = 0; i < table.length; i++) {
    const x = (2 * i / (table.length - 1) - 1) * 4 * mix.drive;
    const over = Math.max(0, Math.abs(x) - mix.knee);
    table[i] = Math.sign(x) * (Math.min(Math.abs(x), mix.knee) + width * Math.tanh(over / width));
  }
  return table;
}

// Two unequal paths, each returning on the other side, darker every time.
function room(ctx: BaseAudioContext, sum: GainNode) {
  const send = new GainNode(ctx, { gain: mix.room });
  const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
  const join = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
  send.connect(split);
  const left = new DelayNode(ctx, { delayTime: 0.092 });
  const right = new DelayNode(ctx, { delayTime: 0.143 });
  split.connect(left, 0);
  split.connect(right, 1);
  for (const [channel, from, to] of [[0, left, right], [1, right, left]] as const) {
    const tone = new BiquadFilterNode(ctx, { frequency: mix.echoTone, Q: -3 });
    from.connect(tone);
    tone.connect(join, 0, channel);
    tone.connect(new GainNode(ctx, { gain: mix.feedback })).connect(to);
  }
  join.connect(sum);
  return send;
}

export class Mixer implements Output {
  private readonly clips = new Map<Patch, AudioBuffer[]>();
  private readonly variants: () => number;
  private readonly voices: Voice[] = [];
  private readonly music: GainNode;
  private readonly effects: GainNode;
  private readonly bed: GainNode;
  private readonly wet: AudioParam;
  private readonly master: AudioParam;
  private readonly gate: AudioParam;
  private readonly previewBus: GainNode;
  private lastPreview = -Infinity;
  private held?: number;
  private offset = 0;
  private readonly air: AudioBufferSourceNode;
  private readonly airLevel: AudioParam;
  private readonly airPan: AudioParam;
  private now = 0;
  private next = 0;
  private submitted = 0;
  private ducked = -Infinity;
  private readonly player?: AudioWorkletNode;
  private readonly commands: Command[] = [];

  constructor(private readonly ctx: BaseAudioContext, private readonly bank: Bank, seed: number, worklet: boolean,
    levels: Levels = { music: 1, effects: 1, muted: false }) {
    this.variants = random(seed);
    for (const name of Object.keys(bank) as Patch[]) {
      if (worklet && name !== "air" && name !== "pearl" && name !== "felt") continue;
      this.clips.set(name, bank[name].map(samples => {
        const b = ctx.createBuffer(1, samples.length, rate);
        b.copyToChannel(samples, 0);
        return b;
      }));
    }
    this.music = new GainNode(ctx, { gain: levels.music });
    this.effects = new GainNode(ctx, { gain: levels.effects });
    this.bed = new GainNode(ctx);
    const sum = new GainNode(ctx, { gain: 0.25 });
    const dry = new GainNode(ctx, { channelCount: 2, channelCountMode: "explicit" });
    const highpass = new BiquadFilterNode(ctx, { type: "highpass", frequency: mix.floor, Q: -3 });
    this.bed.connect(this.music);
    this.music.connect(dry);
    this.effects.connect(dry);
    dry.connect(sum);
    const send = room(ctx, sum);
    dry.connect(send);
    this.wet = send.gain;
    const limiter = new WaveShaperNode(ctx, { curve: curve(), oversample: "2x" });
    const master = new GainNode(ctx, { gain: levels.muted ? 0 : 1 });
    this.master = master.gain;
    const gate = new GainNode(ctx);
    this.gate = gate.gain;
    sum.connect(highpass).connect(gate).connect(limiter).connect(master).connect(ctx.destination);
    this.previewBus = new GainNode(ctx, { gain: 0.25 * Math.SQRT1_2 });
    this.previewBus.connect(limiter);

    if (worklet) {
      this.player = new AudioWorkletNode(ctx, "thin-player", {
        numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 2], processorOptions: { bank, rate },
      });
      this.player.connect(this.bed, 0);
      this.player.connect(this.effects, 1);
    }
    const air = new GainNode(ctx, { gain: 0 });
    const pan = new StereoPannerNode(ctx);
    this.air = new AudioBufferSourceNode(ctx, { buffer: this.clips.get("air")![0], loop: true });
    this.air.connect(air).connect(pan).connect(this.effects);
    this.air.start();
    this.airLevel = air.gain;
    this.airPan = pan.pan;
  }

  levels({ music, effects, muted }: Levels, time: number) {
    ease(this.music.gain, music, time);
    ease(this.effects.gain, effects, time);
    ease(this.master, muted ? 0 : 1, time, 0.005);
  }

  preview(kind: "music" | "effects", level: number, time: number) {
    if (time < this.lastPreview + 0.085 || level <= 0) return;
    this.lastPreview = time;
    const music = kind === "music";
    const buffer = this.clips.get(music ? "felt" : "pearl")![0];
    const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: 1.5 });
    source.connect(new GainNode(this.ctx, { gain: level * (music ? 0.23 : 0.18) })).connect(this.previewBus);
    source.start(time);
  }

  pause(time: number) {
    if (this.held !== undefined) return;
    this.frame(time);
    this.held = time;
    ease(this.gate, 0, time, 0.003);
    ease(this.airLevel, 0, time);
    for (const voice of this.voices) this.stop(voice, time);
    this.flush();
  }

  resume(time: number) {
    if (this.held === undefined) return;
    const gap = time - this.held;
    this.offset += gap;
    for (const voice of this.voices) {
      const s = voice.start;
      s.id = this.next++;
      s.pos += Math.max(0, this.held - s.at) * s.speed * rate;
      s.at = Math.max(time, s.at + gap);
      voice.end += gap;
      this.start(voice);
    }
    this.held = undefined;
    ease(this.gate, 1, time, 0.006);
    this.flush();
  }

  flush() {
    if (!this.commands.length) return;
    this.player!.port.postMessage(this.commands);
    this.submitted = this.next;
    this.commands.length = 0;
  }

  // Offline rendering may consume the entire score before the first port message arrives.
  async queued() {
    const player = this.player;
    if (player) await new Promise<void>((resolve, reject) => {
      player.onprocessorerror = reject;
      player.port.onmessage = () => resolve();
      player.port.postMessage([]);
    });
  }

  private stop(voice: Voice, time: number) {
    if (voice.node) {
      voice.node.volume.gain.setTargetAtTime(0, time, 0.003);
      voice.node.source.stop(voice.start.at >= time ? time : time + 0.018);
    } else if (voice.start.id >= this.submitted) {
      // Stolen before the end of this frame. Keep it off the wire entirely.
      this.commands.splice(this.commands.findIndex(c => c.id === voice.start.id), 1);
    } else {
      this.commands.push({ id: voice.start.id, stop: time });
    }
  }

  frame(time: number) {
    this.now = time;
    for (let i = this.voices.length - 1; i >= 0; i--) {
      if (this.voices[i].end <= time) this.voices.splice(i, 1);
    }
    return time - this.offset;
  }

  cancel(part: Part, time: number) {
    for (let i = this.voices.length - 1; i >= 0; i--) {
      if (this.voices[i].part !== part) continue;
      this.stop(this.voices[i], time + this.offset);
      this.voices.splice(i, 1);
    }
  }

  play(name: Patch, time: number, level: number, speed: number, pan: number, rank: number, part?: Part) {
    if (this.voices.length === mix.voices) {
      let oldest = 0;
      for (let i = 1; i < this.voices.length; i++) {
        if (this.voices[i].rank < this.voices[oldest].rank) oldest = i;
      }
      if (this.voices[oldest].rank > rank) return;
      this.stop(this.voices[oldest], this.now);
      this.voices.splice(oldest, 1);
    }
    const index = Math.floor(this.variants() * this.bank[name].length);
    const at = time + this.offset;
    const end = at + this.bank[name][index].length / (speed * rate);
    const id = this.next++;
    const music = part === "music" || part === "pulse" || part === "bow";
    const start = { id, name, index, at, gain: level, speed, pan, bus: music ? 0 : 1, pos: 0 };
    const voice: Voice = { start, end, rank, part };
    this.voices.push(voice);
    this.start(voice);
  }

  private start(voice: Voice) {
    if (this.player) {
      this.commands.push(voice.start);
      return;
    }
    const { name, at, pos, index, speed, pan, gain, bus } = voice.start;
    const buffer = this.clips.get(name)![index];
    const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: speed });
    const volume = new GainNode(this.ctx, { gain: pan ? gain : gain * Math.SQRT1_2 });
    const target = bus ? this.effects : this.bed;
    source.connect(volume);
    if (pan) volume.connect(new StereoPannerNode(this.ctx, { pan })).connect(target);
    else volume.connect(target);
    source.start(at, pos / rate);
    voice.node = { source, volume };
  }

  blade(time: number, speed: number, pan: number) {
    time += this.offset;
    ease(this.air.playbackRate, mix.airSpeed + speed, time, mix.glide);
    ease(this.airPan, pan, time);
    ease(this.airLevel, speed * mix.breeze, time);
    this.airLevel.setTargetAtTime(0, time + mix.coast, mix.airFade);
  }

  duck(time: number) {
    time += this.offset;
    if (time === this.ducked) return;
    this.ducked = time;
    ease(this.bed.gain, mix.duck, time, mix.attack);
    this.bed.gain.setTargetAtTime(1, time + mix.hold, mix.release);
  }

  quiet(time: number) {
    for (const v of this.voices) this.stop(v, time + this.offset);
    this.voices.length = 0;
    this.blade(time, 0, 0);
    time += this.offset;
    // The burst should leave a real gap before the next breath.
    ease(this.wet, 0, time, 0.004);
    this.wet.setTargetAtTime(mix.room, time + 0.4, 0.04);
    ease(this.bed.gain, 1, time);
  }
}

export const unit = (n: number) => clamp(n, 0, 1);
