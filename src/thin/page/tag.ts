import type { Spot } from "../contract";
import { add } from "./dom";
import { setLine } from "./letters";
import { isCalm, jellyAt, play } from "./motion";
import { standOf, type Area, type Oval, type Point } from "./places";
import { CORE, drawTubes, type Tone } from "./tubes";

/** Of the canvas on which a number is drawn, in pixels of a phone. */
const WIDE = 250, HIGH = 124;
/** Pixels of a phone for a unit of the letters, and where a number stands on its canvas. */
const SIZE = 0.62, FOOT = 78;
/** Milliseconds: how long it stays, how long one that does harm, and how soon it goes when the blade comes again. */
const STAYS = 1700, HURTS = 60_000, GOES = 130;

export interface Said {
  readonly text: string;
  /** How thick the skin of the number is, in units of the letters. */
  readonly skin: number;
  readonly tone: Tone;
  /** What stands below it. */
  readonly below: string;
}

/** The number at the thin place, with a hair from there to it, like something that a jeweller has measured. */
export class Tag {
  private readonly hair: HTMLElement;
  private readonly board: HTMLCanvasElement;
  private readonly pen: CanvasRenderingContext2D;
  private moving: Animation | null = null;
  /** Where its middle is, in pixels of the page. */
  at: Point = { x: 0, y: 0 };

  constructor(parent: Element) {
    this.hair = add(parent, "hair");
    this.board = add(parent, "tag", "canvas");
    const dense = Math.min(3, Math.max(2, devicePixelRatio * 1.3));
    Object.assign(this.board, { width: WIDE * dense, height: HIGH * dense });
    Object.assign(this.board.style, { width: `${WIDE}px`, height: `${HIGH}px`, margin: `${-HIGH / 2}px 0 0 ${-WIDE / 2}px` });
    this.pen = this.board.getContext("2d")!;
    this.pen.scale(dense, dense);
  }

  /** `from` is the thin place, `out` the way out of the jelly there. */
  show({ text, skin, tone, below }: Said, from: Point, out: Spot, area: Area, jelly: Oval, zoom: number): void {
    const { pen: c } = this, width = setLine(text, 1.4 * skin).width * SIZE + (CORE + 2 * skin) * SIZE;
    c.clearRect(0, 0, WIDE, HIGH);
    drawTubes(c, text, (WIDE - width) / 2 + (CORE / 2 + skin) * SIZE, FOOT, SIZE, skin, tone);
    c.textAlign = "center";
    c.font = '600 16px ui-rounded, "SF Pro Rounded", "Avenir Next", system-ui, sans-serif';
    c.fillStyle = tone === "red" ? "#ffb9a4" : tone === "dull" ? "#b9a183" : "#ffdca4";
    c.fillText(below, WIDE / 2, FOOT + 28);

    const size = { width: zoom * Math.max(96, width + 8), height: zoom * 100 };
    const at = (this.at = standOf(out, size, area, jelly)), dx = at.x - from.x, dy = at.y - from.y, long = Math.hypot(dx, dy) || 1;
    // The hair ends where the box of the number begins.
    const edge = Math.min(long, Math.min(Math.abs(dx) > 1 ? (long * size.width) / 2 / Math.abs(dx) : Infinity, Math.abs(dy) > 1 ? (long * size.height) / 2 / Math.abs(dy) : Infinity));
    const way = `translate(${from.x}px, ${from.y}px) rotate(${Math.atan2(dy, dx)}rad)`, hair = Math.max(0, long - edge - 4), time = tone === "red" ? HURTS : STAYS;
    this.hair.classList.toggle("red", tone === "red");
    play(this.hair, [{ transform: `${way} scaleX(0)`, opacity: 1 }, { transform: `${way} scaleX(${hair / 100})`, opacity: 1, offset: 130 / time }, { transform: `${way} scaleX(${hair / 100})`, opacity: 0.9, offset: Math.min(0.99, 1100 / time) }, { transform: `${way} scaleX(${hair / 100})`, opacity: tone === "red" ? 0.9 : 0 }], { duration: time, fill: "forwards" });
    const place = `translate(${at.x}px, ${at.y}px)`, spring = Array.from({ length: 16 }, (_, i): Keyframe => {
      const t = i / 15, much = isCalm() ? 1 : 0.55 + 0.45 * jellyAt(t, 1.5);
      return { transform: `${place} scale(${zoom * much})`, opacity: Math.min(1, 5 * t), offset: (420 * t) / time };
    });
    const last = { transform: `${place} scale(${zoom})` };
    this.moving = play(this.board, [...spring, { ...last, opacity: 1, offset: Math.min(0.995, 1250 / time) }, { ...last, opacity: tone === "red" ? 1 : 0 }], { duration: time, fill: "forwards" });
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
