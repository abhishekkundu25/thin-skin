import { Digits, widthOf } from "./digits";
import { add } from "./dom";
import { isCalm, play, spring } from "./motion";
import { tubeLine } from "./tubes";
import { inMillimetres } from "./words";

/** Millimetres. There is hardly more jelly than this over the honey anywhere but in a corner. */
const THICK = 9;

/** The button below, which is the pot: dark glass while there is nothing to keep, and full of honey when there is. */
export class Pot {
  readonly button: HTMLButtonElement;
  private readonly value: Digits;
  private readonly need: HTMLElement;
  private readonly times: HTMLElement;
  private readonly inside: HTMLElement;
  private many = 1;
  private can = false;

  constructor(parent: Element, onKeep: () => void) {
    this.button = add(parent, "pot", "button", `<span class="glass"></span><span class="gold"></span><span class="need"></span><span class="inside"><b>Keep</b></span>`);
    this.button.type = "button";
    this.button.onclick = onKeep;
    this.need = this.button.querySelector(".need")!;
    this.inside = this.button.querySelector(".inside")!;
    this.value = new Digits(this.inside, "value", "ink", "left");
    this.times = add(parent, "times", "span");
  }

  /** A new jelly: nothing is in it, and one has to get this near to the honey. */
  open(need: number, times: number): void {
    this.value.set(0);
    this.lock(need);
    this.multiply(times);
  }

  /** What is in it after a cut that counted. */
  fill(pot: number): void {
    this.value.roll(pot, 0.35);
    // The word and the number stand in the middle together.
    this.inside.style.setProperty("--wide", String(widthOf(pot)));
    if (!this.can) {
      this.can = true;
      this.button.classList.add("can");
      this.button.setAttribute("aria-label", "Keep");
    }
    if (!isCalm()) play(this.button, spring((p) => ({ transform: `scale(${1.13 - 0.13 * p}, ${0.9 + 0.1 * p})` }), 2), { duration: 560 });
  }

  /** The line has come nearer. That only matters as long as nothing can be kept. */
  lock(need: number): void {
    this.can = false;
    this.button.classList.remove("can");
    this.nearer(need);
  }
  nearer(need: number): void {
    // Nothing is as thick as that, so any slice will do.
    const text = need > THICK ? "Cut a slice" : `${inMillimetres(need)} mm or thinner`;
    this.need.textContent = text;
    if (!this.can) this.button.setAttribute("aria-label", `Keep, after a cut: ${text}`);
  }

  /** What the next cut is worth. It falls off when the row is broken. */
  multiply(times: number, isLost = false): void {
    if (times === this.many) return;
    this.many = times;
    this.times.classList.toggle("shown", times > 1);
    if (times > 1) this.times.replaceChildren(tubeLine(`×${times}`, 1.2, 10));
    if (isCalm()) return;
    if (times > 1) play(this.times, spring((p) => ({ transform: `scale(${1.5 - 0.5 * p})` }), 1.6), { duration: 520 });
    else if (isLost) play(this.times, [{ transform: "none", visibility: "visible" }, { transform: "translateY(-10px) rotate(-6deg)", offset: 0.2, easing: "ease-in" }, { transform: "translateY(90px) rotate(38deg)", opacity: 0, visibility: "visible" }], { duration: 620 });
  }

  /** Asks to be pressed. */
  call(on: boolean): void {
    this.button.classList.toggle("calls", on);
  }

  /** Nothing can be kept yet. */
  refuse(): void {
    play(this.button, isCalm() ? [{ opacity: 0.4 }, { opacity: 1 }] : [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320 });
  }

  /** All of it is gone: into the score, or on the floor. */
  empty(): void {
    this.can = false;
    this.button.classList.remove("can", "calls");
    this.need.textContent = "";
    this.multiply(1);
  }

  frame(dt: number): void {
    this.value.frame(dt);
  }
}
