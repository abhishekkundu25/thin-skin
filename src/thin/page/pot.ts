import { Digits, widthOf } from "./digits";
import { add } from "./dom";
import { isCalm, play, spring } from "./motion";
import { tubeLine } from "./tubes";

/** Seconds for which the button is quiet while a number says what to do. */
const QUIET = 1.7;

/** The button below, which is the pot: dark glass that says what to do while there is nothing to keep, and full of honey when there is. */
export class Pot {
  readonly button: HTMLButtonElement;
  private readonly value: Digits;
  private readonly told: HTMLElement;
  private readonly times: HTMLElement;
  private readonly worth: HTMLElement;
  private readonly inside: HTMLElement;
  private many = 1;
  private can = false;
  private quiet = 0;

  constructor(parent: Element, onKeep: () => void) {
    this.button = add(parent, "pot", "button", `<span class="glass"></span><span class="gold"></span><span class="told"></span><span class="inside"><b>Keep</b></span>`);
    this.button.type = "button";
    this.button.onclick = onKeep;
    this.told = this.button.querySelector(".told")!;
    this.inside = this.button.querySelector(".inside")!;
    this.value = new Digits(this.inside, "value", "ink", "left");
    this.times = add(parent, "times", "span", "<small>next cut</small><b></b>");
    this.worth = this.times.querySelector("b")!;
  }

  /** A new jelly: nothing is in it. `order` is what to do. */
  open(order: string, times: number): void {
    this.value.set(0);
    this.can = false;
    this.button.classList.remove("can");
    this.order(order);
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

  /** What to do as long as nothing can be kept. It is `quiet` while something else says it. */
  order(text: string, isQuiet = false): void {
    this.told.textContent = text;
    if (!this.can && text) this.button.setAttribute("aria-label", `Nothing to keep yet. ${text}`);
    this.quiet = isQuiet ? QUIET : 0;
    this.button.classList.toggle("quiet", isQuiet);
  }

  /** What the next cut is worth. It falls off when the row is broken. */
  multiply(times: number, isLost = false): void {
    if (times === this.many) return;
    this.many = times;
    this.times.classList.toggle("shown", times > 1);
    if (times > 1) this.worth.replaceChildren(tubeLine(`×${times}`, 1.2, 10));
    if (isCalm()) return;
    if (times > 1) play(this.times, spring((p) => ({ transform: `scale(${1.5 - 0.5 * p})` }), 1.6), { duration: 520 });
    else if (isLost) play(this.times, [{ transform: "none", visibility: "visible" }, { transform: "translateY(-10px) rotate(-6deg)", offset: 0.2, easing: "ease-in" }, { transform: "translateY(90px) rotate(38deg)", opacity: 0, visibility: "visible" }], { duration: 620 });
  }

  /** Asks to be pressed. */
  call(on: boolean): void {
    this.button.classList.toggle("calls", on);
  }

  /** Nothing can be kept yet: it shakes its head and says what to do. */
  refuse(order: string): void {
    this.order(order);
    play(this.told, isCalm() ? [{ opacity: 0.4 }, { opacity: 1 }] : [{ color: "#fff", transform: "scale(1.14)" }, { color: "#fff", transform: "scale(1)", offset: 0.6 }, {}], { duration: 1300 });
    play(this.button, isCalm() ? [{ opacity: 0.4 }, { opacity: 1 }] : [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320 });
  }

  /** All of it is gone: into the score, or on the floor. */
  empty(): void {
    this.can = false;
    this.button.classList.remove("can", "calls");
    this.told.textContent = "";
    this.multiply(1);
  }

  frame(dt: number): void {
    this.value.frame(dt);
    if (this.quiet > 0 && (this.quiet -= dt) <= 0) this.button.classList.remove("quiet");
  }
}
