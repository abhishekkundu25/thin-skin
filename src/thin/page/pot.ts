import { Digits, widthOf } from "./digits";
import { add } from "./dom";
import { isCalm, play, spring } from "./motion";
import { tubeLine } from "./tubes";

/** Seconds for which the button is quiet while a number says what to do. */
const QUIET = 1.7;
/** Pixels of a phone between the button and the ring around it, and how much of that picture there is around the button. */
const AROUND = 6, BESIDE = 14;

/** The button below, which is the pot: dark glass that says what to do while there is nothing to keep, and full of honey when there is. */
export class Pot {
  readonly button: HTMLButtonElement;
  private readonly value: Digits;
  private readonly told: HTMLElement;
  private readonly times: HTMLElement;
  private readonly worth: HTMLElement;
  private readonly inside: HTMLElement;
  private readonly rings: SVGSVGElement;
  private many = 1;
  private can = false;
  private quiet = 0;

  constructor(parent: Element, private readonly isFinger: () => boolean, onKeep: () => void) {
    this.button = add(parent, "pot", "button", `<span class="glass"></span><span class="gold"></span><svg class="ring" aria-hidden="true"><path/><path class="glow"/><path class="full"/></svg><span class="told"></span><span class="inside"><b>Keep</b></span><small class="key">space</small>`);
    this.button.type = "button";
    this.button.onclick = onKeep;
    this.told = this.button.querySelector(".told")!;
    this.inside = this.button.querySelector(".inside")!;
    this.rings = this.button.querySelector("svg")!;
    this.value = new Digits(this.inside, "value", "ink", "left");
    this.times = add(parent, "times", "span", "<small>next cut</small><b></b>");
    this.worth = this.times.querySelector("b")!;
  }

  /** Where it stands what the next cut is worth. */
  get worthAt(): DOMRect {
    return this.times.getBoundingClientRect();
  }

  /** The button has another size. The ring begins below it, goes up on both sides, and closes in the middle above. */
  fit(zoom: number): void {
    // Safari cuts it off at its own edge, so that has to be farther out than the ring.
    const { offsetWidth: w, offsetHeight: h } = this.button, far = AROUND * zoom, more = BESIDE * zoom, r = h / 2 + far, side = w / 2 - h / 2;
    const way = `M${more + w / 2} ${more + h + far}h${-side}a${r} ${r} 0 0 1 0 ${-2 * r}h${2 * side}a${r} ${r} 0 0 1 0 ${2 * r}z`;
    Object.assign(this.rings.style, { left: `${-more}px`, top: `${-more}px`, width: `${w + 2 * more}px`, height: `${h + 2 * more}px` });
    for (const path of this.rings.children) {
      path.setAttribute("d", way);
      path.setAttribute("pathLength", "100");
    }
  }

  /** How far the ring is closed, 0 to 1. When it closes the jelly is thin all around, and peeled. */
  close(much: number): void {
    const half = 50 * much;
    this.rings.style.strokeDasharray = `${half} ${100 - 2 * half} ${half} 0`;
    this.rings.classList.toggle("shown", much > 0);
    this.rings.classList.toggle("closed", much === 1);
  }

  /** It is told what the ring is for. */
  flash(): void {
    play(this.rings, isCalm() ? [{ opacity: 0.3 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0.2, offset: 0.2 }, { opacity: 1, offset: 0.4 }, { opacity: 0.2, offset: 0.6 }, { opacity: 1 }], { duration: 1100 });
  }

  /** A new jelly: nothing is in it. `order` is what to do, which waits while something else is to be read. */
  open(order: string, times: number, isQuiet = false): void {
    this.value.set(0);
    this.close(0);
    this.can = false;
    this.button.classList.remove("can");
    this.order(order, isQuiet);
    this.multiply(times);
  }

  /** What is in it after a cut that counted. */
  fill(pot: number): void {
    this.value.roll(pot, 0.35);
    // Who has a mouse has keys as well.
    this.button.classList.toggle("keyed", !this.isFinger());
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

  /** Shows that it is here. */
  nudge(): void {
    play(this.button, isCalm() ? [{ opacity: 0.5 }, { opacity: 1 }] : spring((p) => ({ transform: `scale(${1.12 - 0.12 * p})` }), 2), { duration: 620 });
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
