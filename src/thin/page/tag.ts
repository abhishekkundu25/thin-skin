import type { Spot } from "../contract";
import { add } from "./dom";
import { setLine } from "./letters";
import { isCalm, jellyAt, play } from "./motion";
import { fitted, type Area, type Box, type Oval, type Point } from "./places";
import { CORE, drawTubes, type Tone } from "./tubes";
import { inMillimetres, type Say } from "./words";

/** Of the canvas on which a number is drawn, in pixels of a phone. */
const WIDE = 300, HIGH = 150;
/** Pixels of a phone for a unit of the letters, where a number stands on its canvas, and the lines above and below it. */
const SIZE = 0.62, FOOT = 100, ABOVE = 26, BELOW = 126, TEXT = 16.5;
const FONT = 'ui-rounded, "SF Pro Rounded", "Avenir Next", "Segoe UI", system-ui, sans-serif';
const COLOURS: Record<Tone, string> = { honey: "#ffdca4", red: "#ffc4b2", dull: "#fff3df" };
/** Milliseconds: how long it stays, how long one that did harm, and how soon it goes when the blade comes again. */
const STAYS = 1900, HURTS = 60_000, GOES = 130;
/** Of an arrow, in pixels. */
const SHORTEST = 12;

/** The number at the thin place, with a hair from there to it, like something that a jeweller has measured. */
export class Tag {
  private readonly hair: HTMLElement;
  private readonly gap: HTMLElement;
  private readonly board: HTMLCanvasElement;
  private readonly pen: CanvasRenderingContext2D;
  private moving: Animation | null = null;
  /** What is written, in pixels of the page. */
  box: Box = { x: 0, y: 0, width: 0, height: 0 };

  constructor(parent: Element) {
    this.hair = add(parent, "hair");
    this.gap = add(parent, "gap");
    this.board = add(parent, "tag", "canvas");
    const dense = Math.min(3, Math.max(2, devicePixelRatio * 1.3));
    Object.assign(this.board, { width: WIDE * dense, height: HIGH * dense });
    Object.assign(this.board.style, { width: `${WIDE}px`, height: `${HIGH}px`, margin: `${-HIGH / 2}px 0 0 ${-WIDE / 2}px` });
    this.pen = this.board.getContext("2d")!;
    this.pen.scale(dense, dense);
  }

  /** `from` is the thin place, `out` the way out of the jelly there, and `skin` how thick that of the number is, in units of the letters. */
  show({ above, millimetres, below }: Say, skin: number, tone: Tone, from: Point, out: Spot, area: Area, jelly: Oval, taken: readonly Area[], usual: number): void {
    const { pen: c } = this, text = inMillimetres(millimetres), wide = setLine(text, 1.4 * skin).width * SIZE, rim = (CORE / 2 + skin) * SIZE;
    c.clearRect(0, 0, WIDE, HIGH);
    c.font = `600 ${TEXT}px ${FONT}`;
    c.fillStyle = COLOURS[tone];
    // The unit stands behind the number, and both are in the middle together.
    const unit = c.measureText("mm").width, all = 2 * rim + wide + 6 + unit, left = (WIDE - all) / 2, widest = Math.max(all, c.measureText(below).width, c.measureText(above).width);
    drawTubes(c, text, left + rim, FOOT, SIZE, skin, tone);
    c.textAlign = "left";
    c.fillText("mm", left + all - unit, FOOT);
    c.textAlign = "center";
    c.fillText(above, WIDE / 2, ABOVE);
    c.fillText(below, WIDE / 2, BELOW);

    const top = above ? ABOVE - TEXT : FOOT - 100 * SIZE - rim, foot = below ? BELOW + 5 : FOOT + rim, high = foot - top;
    const at = fitted(out, { width: usual * (widest + 8), height: usual * high }, area, jelly, taken), zoom = usual * at.scale, size = { width: zoom * (widest + 8), height: zoom * high }, dx = at.x - from.x, dy = at.y - from.y, long = Math.hypot(dx, dy) || 1;
    this.box = { x: at.x, y: at.y, ...size };
    // The hair ends where the box of the number begins.
    const edge = Math.min(long, Math.min(Math.abs(dx) > 1 ? (long * size.width) / 2 / Math.abs(dx) : Infinity, Math.abs(dy) > 1 ? (long * size.height) / 2 / Math.abs(dy) : Infinity));
    const way = `translate(${from.x}px, ${from.y}px) rotate(${Math.atan2(dy, dx)}rad)`, hair = Math.max(0, long - edge - 4), time = tone === "red" ? HURTS : STAYS;
    this.hair.classList.toggle("red", tone === "red");
    play(this.hair, [{ transform: `${way} scaleX(0)`, opacity: 1 }, { transform: `${way} scaleX(${hair / 100})`, opacity: 1, offset: 130 / time }, { transform: `${way} scaleX(${hair / 100})`, opacity: 0.9, offset: Math.min(0.99, 1100 / time) }, { transform: `${way} scaleX(${hair / 100})`, opacity: tone === "red" ? 0.9 : 0 }], { duration: time, fill: "forwards" });
    // What is written need not be in the middle of the canvas.
    const place = `translate(${at.x}px, ${at.y + zoom * ((HIGH - foot - top) / 2)}px)`, spring = Array.from({ length: 16 }, (_, i): Keyframe => {
      const t = i / 15, much = isCalm() ? 1 : 0.55 + 0.45 * jellyAt(t, 1.5);
      return { transform: `${place} scale(${zoom * much})`, opacity: Math.min(1, 5 * t), offset: (420 * t) / time };
    });
    const last = { transform: `${place} scale(${zoom})` };
    this.moving = play(this.board, [...spring, { ...last, opacity: 1, offset: Math.min(0.995, 1500 / time) }, { ...last, opacity: tone === "red" ? 1 : 0 }], { duration: time, fill: "forwards" });
  }

  /** An arrow from where the cut was to where it has to be. */
  point(cut: Point, line: Point): void {
    const dx = line.x - cut.x, dy = line.y - cut.y, way = `translate(${cut.x}px, ${cut.y}px) rotate(${Math.atan2(dy, dx)}rad)`;
    // One that is too short to be seen would be no help.
    this.gap.style.width = `${Math.max(SHORTEST, Math.hypot(dx, dy))}px`;
    play(this.gap, [{ transform: `${way} scaleX(0.1)`, opacity: 0 }, { transform: way, opacity: 1, offset: 0.2, easing: "ease-in-out" }, { transform: `${way} translateX(-5px)`, opacity: 1, offset: 0.4, easing: "ease-in-out" }, { transform: way, opacity: 1, offset: 0.6 }, { transform: way, opacity: 0 }], { duration: 1200 });
  }

  /** The blade comes again, or something else is to be read. */
  leave(): void {
    if (!this.moving || this.moving.playState !== "running") return;
    for (const one of [this.board, this.hair]) {
      const { opacity, transform } = getComputedStyle(one);
      play(one, [{ opacity, transform }, { opacity: 0, transform }], { duration: GOES, fill: "forwards" });
    }
    this.moving = null;
  }
}
