import { add } from "./dom";
import { CELL, digitStrip, plainStrip } from "./tubes";

const PLACES = 6;
/** `tube` is a thread of honey, and `ink` is dark, to stand on honey. */
export type Look = "tube" | "ink";
const strips = new Map<Look, string>();
const stripOf = (look: Look): string => {
  if (!strips.has(look)) strips.set(look, look === "tube" ? digitStrip(2.2, 9) : plainStrip("#421d02", 13));
  return strips.get(look)!;
};

/** Where the strip of a place stands, in digits. It only leaves a digit while the place to its right goes from 9 to 0. */
export function standOf(value: number, place: number): number {
  return (Math.floor(value / 10 ** place) % 10) + (place === 0 ? value % 1 : Math.max(0, (value % 10 ** place) - (10 ** place - 1)));
}

export const lengthOf = (value: number): number => Math.min(PLACES, String(Math.max(0, Math.floor(value + 1e-9))).length);

/** A number made of strips that only ever move, so that nothing has to be laid out or painted while one plays. */
export class Digits {
  readonly root: HTMLElement;
  private readonly row: HTMLElement;
  private readonly cells: HTMLElement[] = [];
  private readonly stands: number[] = [];
  private length = 0;
  private shown = 0;
  /** Where the value goes to, how much of the way it makes in a second, and whether it goes just as fast all the way. */
  private goal = 0;
  private pace = 0;
  private isSteady = false;

  constructor(parent: Element, name: string, look: Look, private readonly align: "left" | "centre") {
    this.root = add(parent, `digits ${name}`);
    this.row = add(this.root, "row");
    this.root.style.setProperty("--places", String(PLACES));
    for (let i = 0; i < PLACES; i++) {
      const cell = add(this.row, "cell"), strip = add(cell, "strip");
      cell.style.left = `${(100 * i) / PLACES}%`;
      strip.style.backgroundImage = stripOf(look);
      this.cells.unshift(cell);
      this.stands.unshift(-1);
    }
    this.set(0);
  }

  /** The strips roll while the value is between two whole numbers. */
  set(value: number): void {
    this.shown = this.goal = value;
    this.paint(value);
  }

  /** Rolls there within so many seconds, or in just that time. */
  roll(value: number, seconds: number, isSteady = false): void {
    this.goal = value;
    this.isSteady = isSteady;
    this.pace = Math.abs(value - this.shown) / Math.max(1e-3, seconds);
  }

  get value(): number {
    return this.goal;
  }
  get isRolling(): boolean {
    return this.shown !== this.goal;
  }

  frame(dt: number): void {
    const left = this.goal - this.shown;
    if (left === 0) return;
    // Fast at first and slower at the end, so that one can read where it stops.
    const step = this.isSteady ? this.pace * dt : Math.max(this.pace * dt, Math.abs(left) * (1 - Math.exp(-9 * dt)));
    this.shown = Math.abs(left) <= step || Math.abs(left) < 0.02 ? this.goal : this.shown + Math.sign(left) * step;
    this.paint(this.shown);
  }

  private paint(value: number): void {
    const length = lengthOf(value);
    if (length !== this.length) {
      this.length = length;
      const empty = (PLACES - length) / PLACES;
      this.row.style.transform = `translateX(${(this.align === "left" ? -100 : -50) * empty}%)`;
      this.cells.forEach((cell, place) => (cell.style.opacity = place < length ? "1" : "0"));
    }
    this.cells.forEach((cell, place) => {
      const stand = place < length ? standOf(value, place) : 0;
      if (Math.abs(stand - this.stands[place]!) < 1e-4) return;
      this.stands[place] = stand;
      (cell.firstElementChild as HTMLElement).style.transform = `translateY(${(-100 * stand) / 11}%)`;
    });
  }
}

/** How wide a number is, in units of the letters. */
export const widthOf = (value: number): number => lengthOf(value) * CELL.width;
