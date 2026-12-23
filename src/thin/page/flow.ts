/** Where the game is between two runs, without a page or jelly. */

/**
 * `ready`: a jelly hangs there, and the first cut starts a run. `play`. `burst`: one looks at the honey that runs out, until
 * the next jelly comes by itself or somebody touches the screen.
 */
export type Scene = "ready" | "play" | "burst";

/** In real seconds since the burst. */
export const TIMES = {
  /** The hand that has just cut may still be moving. */
  deaf: 0.25,
  /** The words come when the light goes out. */
  words: 0.9,
  /** The next jelly comes by itself. */
  next: 2.7,
} as const;

export interface Hooks {
  /** What one reads at the end of a run comes. */
  words(): void;
  /** The next jelly comes. */
  next(): void;
}

export class Flow {
  scene: Scene = "ready";
  private since = 0;
  private hasWords = false;

  constructor(private readonly hooks: Hooks) {}

  /** The first cut was made. */
  start(): void {
    this.scene = "play";
  }

  over(): void {
    this.scene = "burst";
    this.since = 0;
    this.hasWords = false;
  }

  /** The screen was touched. Returns whether that was only to go on. */
  touch(): boolean {
    if (this.scene !== "burst" || this.since < TIMES.deaf) return false;
    this.go();
    return true;
  }

  step(real: number): void {
    if (this.scene !== "burst") return;
    this.since += real;
    if (this.since >= TIMES.words) this.say();
    if (this.since >= TIMES.next) this.go();
  }

  private say(): void {
    if (this.hasWords) return;
    this.hasWords = true;
    this.hooks.words();
  }

  private go(): void {
    this.say();
    this.scene = "ready";
    this.hooks.next();
  }
}
