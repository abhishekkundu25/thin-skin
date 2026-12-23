import type { MouldId } from "../../core/types";
import { SHAPES } from "../rules/levels";
import type { News, Records } from "../rules/records";
import { add } from "./dom";
import { isCalm, play, spring } from "./motion";
import { OUTLINES } from "./outlines";
import { inMillimetres, nameOf } from "./words";

/** All shapes in a row. One that was never kept is faint, one that was has honey in it, and one that was peeled is gold. */
export class Shelf {
  private readonly root: HTMLElement;
  private readonly all = new Map<MouldId, HTMLButtonElement>();

  constructor(parent: Element, private readonly records: Records, onPick: (mould: MouldId) => void) {
    this.root = add(parent, "shelf");
    this.root.setAttribute("role", "group");
    this.root.setAttribute("aria-label", "Your shelf");
    for (const mould of SHAPES) {
      const [jelly, honey] = OUTLINES[mould]!, one = add(this.root, "", "button", `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="${jelly}"/><path class="honey" d="${honey}"/></svg>`);
      one.type = "button";
      one.onclick = () => onPick(mould);
      this.all.set(mould, one);
    }
    this.fill();
  }

  /** Shows what was reached by now, and what of that is new. */
  fill(news: readonly News[] = []): void {
    const { runs, shapes } = this.records;
    // Nobody misses it before there is something to put there.
    this.root.hidden = runs === 0 && Object.keys(shapes).length === 0;
    for (const [mould, one] of this.all) {
      const best = shapes[mould];
      one.dataset.is = best ? (best.peeled ? "peeled" : "kept") : "missing";
      one.setAttribute("aria-label", `${nameOf(mould)}, ${best ? `thinnest ${inMillimetres(best.skin)} millimetres${best.peeled ? ", peeled" : ""}` : "not kept yet"}`);
      if (!isCalm() && news.some((new_) => new_.mould === mould)) play(one, spring((p) => ({ transform: `scale(${1.9 - 0.9 * p})` }), 1.6), { duration: 760, delay: 420 });
    }
  }

  /** The one that the loupe shows, or none of them. */
  mark(mould: MouldId | null): void {
    for (const [each, one] of this.all) one.classList.toggle("seen", each === mould);
  }
}
