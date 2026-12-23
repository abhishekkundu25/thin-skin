import type { GameEvent } from "../contract";

/** A finger that comes in this near to the side would leave the page. */
const EDGE = 28;

/** Keeps the browser from zooming, scrolling and going back while somebody swipes. */
export function keepStill(canvas: HTMLElement): void {
  for (const type of ["gesturestart", "gesturechange", "dblclick"]) addEventListener(type, (event) => event.preventDefault());
  // A touch that does nothing by itself cannot begin a swipe back either, where the browser asks. The blade does not need it.
  canvas.addEventListener("touchstart", (event) => {
    const { clientX: x } = event.changedTouches[0]!;
    if (event.touches.length > 1 || x < EDGE || x > innerWidth - EDGE) event.preventDefault();
  }, { passive: false });
}

/** From this stake on one feels a heart, and it beats faster and harder the more there is to lose. */
const BEATS = { from: 0.4, slow: 1.25, fast: 0.62 } as const;

/** What the hand feels: a tick for a cut, sharper the thinner it was, a heart while much is at stake, and the burst. */
export class Pulse {
  private dare = 0;
  private wait = 0;

  /** Returns a pattern for `navigator.vibrate`, or null. */
  hear(events: readonly GameEvent[], dt: number): number | number[] | null {
    let buzz: number | number[] | null = null;
    for (const event of events) {
      if (event.kind === "dare") this.dare = event.level;
      else if (event.kind === "burst") return [55, 45, 110];
      else if (event.kind === "kept") buzz = event.peeled ? [20, 40, 20, 40, 60] : [10, 35, 24];
      else if (event.kind === "shave") buzz = event.skin < 0.4 ? [8, 28, 26] : Math.round(8 + 10 / (1 + event.skin));
      // One can count them, and none may follow a cut at once.
      if (buzz) this.wait = 0.8;
    }
    if (buzz || this.dare < BEATS.from) return buzz;
    this.wait -= dt;
    if (this.wait > 0) return null;
    const much = (this.dare - BEATS.from) / (1 - BEATS.from);
    this.wait = BEATS.slow + (BEATS.fast - BEATS.slow) * much;
    return [Math.round(5 + 9 * much), 110, Math.round(4 + 6 * much)];
  }
}
