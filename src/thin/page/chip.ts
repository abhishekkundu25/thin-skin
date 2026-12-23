import { sayDay } from "../rules/day";
import { add } from "./dom";

const SUN = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.8"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M5.6 18.4l1.7-1.7M16.7 7.3l1.7-1.7"/></svg>`;
const LEAVE = `<svg class="leave" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>`;

/** The small button in the corner that goes over to the run of the day. While that is on it says which day it is, and leaves it. */
export class Chip {
  private readonly button: HTMLButtonElement;

  constructor(parent: Element, onPress: () => void) {
    this.button = add(parent, "chip", "button");
    this.button.type = "button";
    this.button.onclick = onPress;
  }

  /** `day` is the one that is played now, or null. A dot says that nobody has played today's yet. */
  show(day: string | null, isFresh: boolean): void {
    this.button.innerHTML = `${SUN}<span>${day ? sayDay(day) : "Today's run"}</span>${day ? LEAVE : ""}`;
    this.button.classList.toggle("on", day !== null);
    this.button.classList.toggle("fresh", !day && isFresh);
    this.button.setAttribute("aria-label", day ? `Leave the run of ${sayDay(day)}` : "Play today's run");
  }

  /** Whether it can be seen at all. Somebody who has never played has enough to learn. */
  allow(on: boolean): void {
    this.button.hidden = !on;
  }
}
