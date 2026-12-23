import { TUNING } from "../rules/tuning";
import { add } from "./dom";
import { isCalm, play, spring } from "./motion";

/** One bead for each jelly of a set, and the last one is a gem: so one sees how far it is to the next gift. */
export class Beads {
  private readonly all: readonly HTMLElement[];
  private readonly root: HTMLElement;

  constructor(parent: Element) {
    this.root = add(parent, "beads");
    this.all = TUNING.set.map(() => add(this.root, "", "i"));
  }

  /** The jelly with this number of the run hangs there now. */
  go(number: number): void {
    const { length } = this.all, at = (number - 1) % length, set = Math.floor((number - 1) / length);
    this.root.dataset.gift = set % 2 ? "blue" : "red";
    this.all.forEach((bead, i) => {
      bead.className = i < at ? "done" : i === at ? "now" : "";
      if (i === at - 1 && !isCalm()) play(bead, spring((p) => ({ transform: `scale(${1.9 - 0.9 * p})` }), 1.5), { duration: 520 });
    });
  }
}
