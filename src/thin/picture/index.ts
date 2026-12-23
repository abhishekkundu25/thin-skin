import * as THREE from "three";
import { FLAVOURS, Light, LIQUIDS, type Stage } from "../../render";
import type { GameEvent, Listener, Spot } from "../contract";
import * as feel from "./feel";
import { Trail } from "./trail";

type Of<K extends GameEvent["kind"]> = Extract<GameEvent, { kind: K }>;
type Rgb = readonly [number, number, number];

const GOLD: Rgb = [1, 0.74, 0.28], PALE: Rgb = [1, 0.92, 0.74], EMBER: Rgb = [1, 0.56, 0.14];
/** What floods the room when a liquid gets out, as light and not as the screen shows it. */
const FLOODS: Record<string, Rgb> = { honey: [1, 0.40, 0.055], cherry: [1, 0.07, 0.06], raspberry: [0.10, 0.34, 1] };
const clamp = (x: number): number => Math.max(0, Math.min(1, x));
/** What is left of something after `dt` seconds that fades so fast. */
const fade = (rate: number, dt: number): number => Math.exp(-rate * dt);
/** Halvings of the skin below three millimetres, from 0 to about 5. */
const halvings = (skin: number): number => Math.max(0, Math.log2(3 / Math.max(skin, 0.05)));

/** The colour of a flavour or a liquid as the screen shows it, bright enough for a light. */
const COLORS = new Map<string, Rgb>([...FLAVOURS, ...LIQUIDS].map(({ id, swatch }) => {
  const { h, s, l } = new THREE.Color(swatch).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  const { r, g, b } = new THREE.Color().setHSL(h, Math.min(1, s * 1.1), Math.max(0.56, l), THREE.SRGBColorSpace).getRGB(new THREE.Color(), THREE.SRGBColorSpace);
  return [id, [r, g, b]];
}));

export interface Picture extends Listener {
  /** No drifting, shaking or beating of the picture, for those whom that makes sick. */
  still: boolean;
  /**
   * How much farther out lines are on this screen, see `gripOf` in the rules: 1 for a mouse on a computer. Skin that is worth
   * as much shows as hot everywhere.
   */
  grip: number;
  /** The way of the finger, at once. Call it before the picture is drawn, and it is in that picture. */
  readonly stroke: (phase: "start" | "move" | "end", at: Spot) => void;
  /** After a run, when its points pass the best of all before: gold dust in the dark, and half of the light. */
  celebrate(): void;
}

/** What the picture asks the bench. */
export interface Seen {
  readonly time: number;
  /** The straight cut that the blade is about to make, or null. */
  readonly aim: { readonly from: Spot; readonly to: Spot } | null;
}

/** Turns what happens into light. It only listens. */
export function createPicture(stage: Pick<Stage, "mood" | "overlay" | "half">, bench: Seen): Picture {
  return new Show(stage, bench);
}

class Show implements Picture {
  still = false;
  grip = 1;
  private readonly trail = new Trail();
  private clock = 0;
  private beat = 0;
  private dare = 0;
  private need = 0;
  /** Whether there is something to be cut. */
  private hangs = false;
  /** How bright the lamp is to be, and what it shines above that for a moment. */
  private lamp = 1;
  private swell = 0;
  /** Seconds until the light that a burst has set free is let go. */
  private held = 0;
  private hush = 0;
  private met = 0;
  private shake = 0;
  private thinnest = Infinity;
  /** Seconds since the last cut. */
  private cutAge = Infinity;
  private glint = 0;
  private readonly pulled = new THREE.Vector2();
  /** Where the last aim was, while it fades. */
  private aimed = 0;

  constructor(private readonly stage: Pick<Stage, "mood" | "overlay" | "half">, private readonly bench: Seen) {}

  readonly stroke = (phase: "start" | "move" | "end", at: Spot): void => {
    if (phase === "start") return this.trail.start(at);
    this.trail.move(at);
    if (phase === "end") this.trail.end();
  };

  hear(events: readonly GameEvent[], dt: number): void {
    const { overlay } = this.stage, step = Math.min(dt, 1 / 20);
    overlay.benchTime = this.bench.time;
    overlay.time += step;
    for (const event of events) this.tell(event);
    if (step > 0) this.go(step);
  }

  private tell(event: GameEvent): void {
    const { mood } = this.stage;
    switch (event.kind) {
      case "run":
        if (event.phase !== "over") this.light();
        return;
      case "goal":
        this.light();
        this.need = event.need;
        mood.need = 1.35 * event.need;
        this.thinnest = Infinity;
        return;
      case "hung":
        this.light();
        this.hangs = true;
        return;
      case "shave":
        return this.shave(event);
      case "pot":
        if (event.gain > 0) this.met = 1;
        if (event.need !== undefined) this.need = event.need;
        return;
      case "kept":
        return this.keep(event);
      case "burst":
        return this.burst(event);
      case "gush":
        return this.gush(event);
      case "splash":
        if (event.liquid) this.drops(event.at, colorOf(event.liquid), Math.round(3 + 5 * event.strength), 2.2, 0.6, 1);
        return;
      case "dare":
        this.dare = event.level;
        return;
      case "record":
        return this.dust(46);
    }
  }

  celebrate(): void {
    const { mood: { flood }, half } = this.stage, { lamp, flood: much, gold, size } = feel.FEAST;
    this.lamp = lamp;
    flood.at.set(0, 0.6 * half.y);
    flood.color.setRGB(...FLOODS.honey!).multiplyScalar(much);
    this.dust(gold, size);
  }

  /** Gold dust comes down. */
  private dust(many: number, large = 1): void {
    this.swell = Math.max(this.swell, feel.SWELL.record);
    for (let i = 0; i < many; i++) {
      const { x, y } = this.stage.half;
      this.stage.overlay.add({ kind: Light.Glint, x: 1.9 * (Math.random() - 0.5) * x, y: y * (0.55 + 0.6 * Math.random()), dx: 0.6 * (Math.random() - 0.5), dy: large * (-0.4 - Math.random()), size: large * (0.018 + 0.022 * Math.random()), life: 1.3 + 1.5 * Math.random(), color: i % 4 ? GOLD : PALE, power: 0.9, wait: 0.5 * Math.random(), fall: 0.7 * large });
    }
  }

  /** It is light again, for the next jelly. */
  private light(): void {
    this.lamp = 1;
    this.held = 0;
  }

  private shave({ from, to, at, skin, thinnest, slice, speed }: Of<"shave">): void {
    const { overlay, mood } = this.stage, dx = to.x - from.x, dy = to.y - from.y, long = Math.hypot(dx, dy) || 1, much = halvings(skin / this.grip);
    this.thinnest = thinnest;
    this.cutAge = 0;
    mood.fresh.way.set(dx / long, dy / long);
    // The line of the cut itself, and then a light that runs along the fresh edge.
    overlay.add({ kind: Light.Flash, x: from.x - 0.10 * dx, y: from.y - 0.10 * dy, dx: 1.2 * dx, dy: 1.2 * dy, size: 0.10, life: 0.11, color: PALE });
    overlay.add({ kind: Light.Run, ...from, dx, dy, size: 0.055, life: feel.RUN, color: GOLD, power: 0.55 + 0.12 * much });
    this.lampAt(1, at, PALE, 0.5);
    const many = Math.round(3 + 16 * Math.sqrt(clamp(slice)));
    for (let i = 0; i < many; i++) {
      const t = Math.random(), side = i % 2 ? 1 : -1, out = 0.5 + 2.6 * Math.random() ** 2, drawn = 0.04 * speed * Math.random();
      overlay.add({ kind: Light.Glint, x: from.x + t * dx, y: from.y + t * dy, dx: (-dy * side * out + dx * drawn) / long, dy: (dx * side * out + dy * drawn) / long, size: 0.010 + 0.010 * Math.random(), life: 0.2 + 0.3 * Math.random(), color: PALE, power: 0.6, fall: 4 });
    }
    if (skin > feel.THIN * this.grip) return;
    // So thin that everything holds its breath: the room goes back, and the thin place opens like a star.
    this.hush = feel.BREATH;
    this.glint = 0.55 + 0.16 * much;
    overlay.add({ kind: Light.Star, ...at, size: 0.45 + 0.28 * much, life: 0.42 + 0.06 * much, color: GOLD, wait: 0.05 });
  }

  private keep({ at, peeled, gain }: Of<"kept">): void {
    const { overlay, half, mood } = this.stage, much = clamp(Math.log10(1 + Math.max(0, gain)) / 4);
    this.hangs = false;
    this.swell = peeled ? feel.SWELL.peeled : feel.SWELL.kept;
    if (peeled) {
      // Honey stands in the light in a mere skin. The whole room is lit by it, and a glint runs around every edge.
      mood.flood.at.set(0, 0);
      mood.flood.color.setRGB(...FLOODS.honey!).multiplyScalar(feel.FLOOD.peeled);
      this.held = feel.PEELED;
      this.lampAt(2, { x: 0, y: 0 }, GOLD, 1.8);
      overlay.add({ kind: Light.Star, x: 0, y: 0, size: 0.9 * half.y, life: 0.9, color: GOLD, power: 0.8 });
      overlay.add({ kind: Light.Ring, x: 0, y: 0, size: 4.6, life: 1.1, color: PALE, power: 0.5 });
    } else overlay.add({ kind: Light.Star, ...at, size: 0.8 + 0.9 * much, life: 0.3, color: GOLD });
    // What it leaves behind goes up after it.
    const many = Math.round(peeled ? 60 : 16 + 20 * much);
    for (let i = 0; i < many; i++) {
      const angle = 6.283 * Math.random(), out = 0.3 + 1.5 * Math.sqrt(Math.random());
      overlay.add({ kind: Light.Glint, x: out * Math.cos(angle), y: out * Math.sin(angle), dx: 0.8 * Math.cos(angle), dy: half.y * (0.5 + 1.8 * Math.random()), size: 0.010 + 0.016 * Math.random(), life: (peeled ? 1 : 0.4) + 0.5 * Math.random(), color: i % 3 ? GOLD : PALE, power: 0.9, wait: (peeled ? 0.5 : 0.12) * Math.random(), fall: 2 });
    }
    this.thinnest = Infinity;
  }

  /** The best picture of the game: the light goes out with the honey. */
  private burst({ at, from, to, liquid, speed }: Of<"burst">): void {
    const { overlay, mood } = this.stage, color = colorOf(liquid), dx = to.x - from.x, dy = to.y - from.y, long = Math.hypot(dx, dy) || 1;
    this.hangs = false;
    this.dare = 0;
    this.held = feel.DARK.held;
    this.lamp = feel.DARK.lamp;
    this.thinnest = Infinity;
    this.cutAge = Infinity;
    if (!this.still) this.shake = feel.SHAKE.burst;
    mood.molten = 1;
    mood.flood.at.set(at.x, at.y);
    mood.flood.color.setRGB(...(FLOODS[liquid] ?? FLOODS.honey!)).multiplyScalar(feel.FLOOD.power);
    this.lampAt(2, at, color, 2.6);
    overlay.add({ kind: Light.Flash, x: from.x - 0.2 * dx, y: from.y - 0.2 * dy, dx: 1.4 * dx, dy: 1.4 * dy, size: 0.24, life: 0.16, color: PALE });
    overlay.add({ kind: Light.Glow, ...at, size: 4.2, life: 0.7, color: EMBER, power: 0.5 });
    overlay.add({ kind: Light.Glow, ...at, size: 1.2, life: 0.16, color: PALE, power: 0.8 });
    // Along the blade, and to both sides of it.
    for (let i = 0; i < 34; i++) {
      const side = i % 2 ? 1 : -1, out = 1.5 + 7 * Math.random() ** 1.6, drawn = 0.12 * speed * Math.random() + 3 * (Math.random() - 0.3), wide = 0.7 * (Math.random() - 0.5);
      overlay.add({ kind: Light.Bead, x: at.x + (wide * dx) / long, y: at.y + (wide * dy) / long, dx: (-dy * side * out + dx * drawn) / long, dy: (dx * side * out + dy * drawn) / long + 1.5, size: 0.022 + 0.075 * Math.random() ** 3, life: 0.7 + 0.8 * Math.random(), color, fall: 14 });
    }
    this.glints(at, color, 26, 9);
  }

  private gush({ at, liquid, strength }: Of<"gush">): void {
    const { mood: { glows } } = this.stage, color = colorOf(liquid);
    if (Math.random() < 0.3 + 0.4 * strength) this.drops(at, color, 1, 1.4, 0.7, 0.8);
    // The light sinks with it.
    const light = glows[2]!;
    light.at.lerp(new THREE.Vector3(at.x, at.y, 1.2), 0.25);
  }

  private drops(at: Spot, color: Rgb, many: number, fast: number, life: number, up: number): void {
    for (let i = 0; i < many; i++) {
      const angle = 6.283 * Math.random(), v = fast * (0.3 + Math.random());
      this.stage.overlay.add({ kind: Light.Bead, ...at, dx: v * Math.cos(angle), dy: v * Math.sin(angle) + up, size: 0.016 + 0.045 * Math.random() ** 3, life: life * (0.6 + 0.8 * Math.random()), color, fall: 14 });
    }
  }

  private glints(at: Spot, color: Rgb, many: number, fast: number): void {
    for (let i = 0; i < many; i++) {
      const angle = (6.283 * (i + Math.random())) / many, v = fast * (0.4 + Math.random());
      this.stage.overlay.add({ kind: Light.Glint, ...at, dx: v * Math.cos(angle), dy: v * Math.sin(angle), size: 0.016 + 0.022 * Math.random(), life: 0.35 + 0.5 * Math.random(), color, fall: 2.5 });
    }
  }

  /** Lets one of the small lights shine that jelly catches. */
  private lampAt(which: number, { x, y }: Spot, color: Rgb, power: number): void {
    const { at, color: light } = this.stage.mood.glows[which]!;
    at.set(x, y, 1.2);
    light.setRGB(...color, THREE.SRGBColorSpace).multiplyScalar(power);
  }

  private go(dt: number): void {
    const { stage: { mood, overlay }, trail, bench, still } = this, { fresh, glows } = mood;
    this.clock += dt;
    this.cutAge += dt;
    mood.clock = this.clock;
    mood.dust = bench.time;
    mood.grip = this.grip;

    this.aim(dt);
    overlay.setTrail(trail.points, trail.update(dt));
    const { tip, down } = trail, blade = glows[0]!;
    if (tip) blade.at.set(tip.x, tip.y, 1.1);
    blade.color.setRGB(0.20, 0.15, 0.09).multiplyScalar(down ? 1 : 0);
    glows[1]!.color.multiplyScalar(fade(7, dt));
    glows[2]!.color.multiplyScalar(fade(1.6, dt));

    // Two strokes close to each other, and a rest.
    const { slow, fast, lamp, honey } = feel.HEART, dare = mood.dare;
    this.beat = (this.beat + dt * (slow + (fast - slow) * dare)) % 1;
    const { beat } = this, stroke = Math.exp(-9 * beat) + (beat > 0.24 ? 0.6 * Math.exp(-8 * (beat - 0.24)) : 0), beating = still ? 0 : stroke * dare * (down ? feel.STEADY : 1);
    mood.dare += (this.dare - mood.dare) * (1 - fade(this.dare > mood.dare ? feel.DARE.comes : feel.DARE.goes, dt));

    this.hush = Math.max(0, this.hush - dt);
    this.swell *= fade(feel.SWELL.fades, dt);
    this.held = Math.max(0, this.held - dt);
    if (this.held === 0) {
      const wanted = this.lamp;
      this.now += (wanted - this.now) * (1 - fade(wanted < this.now ? feel.DARK.falls : feel.DARK.comes, dt));
      mood.flood.color.multiplyScalar(fade(feel.FLOOD.fades, dt));
      mood.molten *= fade(1 / feel.FLOOD.molten, dt);
    }
    const quiet = 1 - 0.42 * Math.min(1, 4 * (this.hush / feel.BREATH) * (1.05 - this.hush / feel.BREATH));
    mood.beat = beating;
    mood.lamp = this.now * quiet * (1 + this.swell + lamp * beating);
    mood.shine = (0.35 + 0.65 * this.now) * (1 + honey * beating + 0.8 * this.swell + 0.5 * (1 - quiet));

    fresh.run = -1.15 + (2.6 * this.cutAge) / feel.RUN;
    fresh.running = this.cutAge < 2 * feel.RUN ? 0.8 * fade(1.2 / feel.RUN, this.cutAge) : 0;
    fresh.around = (2 * Math.PI * this.cutAge) / feel.ROUND;
    fresh.glinting = this.glint * clamp(1.6 - this.cutAge / feel.ROUND) * (this.cutAge < 1.6 * feel.ROUND ? 1 : 0);
    if (this.cutAge > 2 * feel.ROUND) this.glint = 0;

    // What the honey throws on the bench below, more the thinner it stands there.
    const bright = this.hangs ? 0.035 + 0.030 * halvings(this.thinnest / this.grip) : 0, rate = 1 - fade(5, dt);
    mood.spill.r += (1.0 * bright * mood.shine - mood.spill.r) * rate;
    mood.spill.g += (0.46 * bright * mood.shine - mood.spill.g) * rate;
    mood.spill.b += (0.10 * bright * mood.shine - mood.spill.b) * rate;
    this.moveEye(dt);
  }

  /** How bright the lamp is by now. */
  private now = 1;

  /** The straight line that is about to be cut, and the line that it has to get inside of. */
  private aim(dt: number): void {
    const { stage: { overlay, mood }, trail, bench } = this, { tip, down } = trail;
    // The bench has to look for it, so it is only asked while there is a finger.
    const aim = down ? bench.aim : null;
    if (aim && tip) {
      const { from, to } = aim, dx = to.x - from.x, dy = to.y - from.y;
      overlay.aim.set(from.x, from.y, to.x, to.y);
      overlay.reached = clamp(((tip.x - from.x) * dx + (tip.y - from.y) * dy) / Math.max(dx * dx + dy * dy, 1e-6));
    }
    this.aimed += ((aim ? 1 : 0) - this.aimed) * (1 - fade(aim ? feel.AIM.comes : feel.AIM.goes, dt));
    overlay.aimed = this.aimed;
    const { rests, aims, moves, shines } = feel.GOAL, shown = this.hangs && this.need > 0 ? (down ? aims : rests) : 0;
    overlay.goal += (shown - overlay.goal) * (1 - fade(shown > overlay.goal ? 6 : 14, dt));
    mood.need += (this.need - mood.need) * (1 - fade(moves, dt));
    this.met = Math.max(0, this.met - dt / shines);
    overlay.met = this.met;
  }

  private moveEye(dt: number): void {
    const { stage: { mood }, trail: { tip, down }, pulled, clock, still } = this, pull = 1 - fade(feel.FOLLOW, dt);
    pulled.x += ((tip && down ? tip.x : 0) - pulled.x) * pull;
    pulled.y += ((tip && down ? tip.y : 0) - pulled.y) * pull;
    this.shake *= fade(feel.SHAKE.calms, dt);
    if (still) return void mood.eye.set(0, 0);
    mood.eye.set(
      feel.DRIFT * Math.sin(0.27 * clock) + feel.PULL * pulled.x + this.shake * Math.sin(43 * clock),
      feel.DRIFT * Math.sin(0.19 * clock + 1) + feel.PULL * pulled.y + this.shake * Math.sin(37 * clock + 2),
    );
  }
}

const colorOf = (id: string): Rgb => COLORS.get(id) ?? GOLD;
