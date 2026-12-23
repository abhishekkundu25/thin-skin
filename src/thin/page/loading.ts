/** The ball in index.html that fills with honey while the page loads. A page without it has nothing here. */
interface Loading {
  readonly root: HTMLElement;
  /** Lets the honey rise to a part of the ball, 0 to 1, in so many milliseconds. */
  rise(part: number, time: number): void;
  /** The files are here. Returns false when the styles are not, and the page loads itself again. */
  arrive(): boolean;
  /** Stops waiting for errors. */
  stop(): void;
}
declare global {
  interface Window {
    filling?: Loading;
  }
}

/** What the page does before anybody can play, how full the ball is when that is done, and about how many milliseconds it takes. */
const PARTS = { stage: [0.72, 350], bench: [0.94, 900], first: [0.98, 80] } as const;
/** Milliseconds in which the rest fills up, and in which it fades, once the game can be played. */
const REST = 140, FADE = 260;

/** Lets the browser show what has changed. Without that, nothing moves while the page is busy. */
const breathe = (): Promise<void> =>
  new Promise((done) => {
    // A hidden tab has no frames.
    if (document.hidden) setTimeout(done);
    else requestAnimationFrame(() => setTimeout(done));
  });

/** Call it before each part. */
export async function next(part: keyof typeof PARTS): Promise<void> {
  const { filling } = window;
  if (!filling) return;
  // The game without its styles would be no game.
  if (!filling.arrive()) await new Promise(() => {});
  const [full, time] = PARTS[part];
  filling.rise(full, time);
  await breathe();
}

/** Call it when the game can be played and has drawn its first pictures. Nobody has to wait for the rest: a swipe goes through. */
export function openUp(): void {
  const { filling } = window;
  if (!filling) return;
  const { root } = filling;
  filling.stop();
  filling.rise(1, REST);
  setTimeout(() => {
    root.animate({ opacity: [1, 0] }, { duration: FADE, fill: "forwards" });
    setTimeout(() => {
      root.remove();
      delete window.filling;
    }, FADE);
  }, REST);
}
