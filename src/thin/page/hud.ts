import type { MouldId } from "../../core/types";
import { MM, type GameEvent, type Order, type Spot } from "../contract";
import type { Records } from "../rules/records";
import { boxOf } from "../rules/levels";
import { Digits } from "./digits";
import { add } from "./dom";
import { setLine } from "./letters";
import { isCalm, play, spring } from "./motion";
import { nextTo, pixelsOf, shapeOf, zoomOf, type Area, type Oval, type Point } from "./places";
import { Beads } from "./beads";
import { Pot } from "./pot";
import { Tag } from "./tag";
import { drawTubes, skinOf, tubeLine, type Tone } from "./tubes";
import { inMillimetres, newsOf, number, peeling, stakes, type Help, type Say } from "./words";

/** Milliseconds: a gain waits beside its number, and flies to the pot. What was kept takes as long to the score. */
const READ = 330, FLY = 300;
/** Seconds for which it is told that something was better than ever, and for which a word stands there that hardly ever comes. */
const GOLDEN = 2.6, SHOUT = 2.3;
/** Of the canvas of a gain, in pixels of a phone. */
const WIDE = 130, HIGH = 44;

/** What one sees while one plays: the score, the number of the last cut, and the pot. */
export class Hud {
  readonly pot: Pot;
  private readonly root: HTMLElement;
  private readonly score: Digits;
  private readonly best: HTMLElement;
  private readonly beads: Beads;
  private readonly tag: Tag;
  private readonly gain: HTMLCanvasElement;
  private readonly thread: HTMLElement;
  private readonly word: HTMLElement;
  /** Half the width and height of what hangs there, in metres. */
  private box: Spot = { x: 2.6, y: 2 };
  private mould: MouldId = "dome";
  private grip = 1;
  private shave: Extract<GameEvent, { kind: "shave" }> | null = null;
  private burst: Extract<GameEvent, { kind: "burst" }> | null = null;
  /** Where numbers may stand, and what stands there already: the score, the button and what the next cut is worth. */
  private area: Area = { left: 0, right: 0, top: 0, bottom: 0 };
  private taken: readonly Area[] = [];
  /** What is on its way to the pot and to its ring, and the seconds until it is there. */
  private coming: { pot: number; ring: number; wait: number } | null = null;
  private isBest = false;
  /** The thinnest skin of the jelly at hand, and that of all that were kept in this run. */
  private thinnest = Infinity;
  private keptThin = Infinity;
  /** The first jelly that somebody ever sees hangs there. */
  private isFirst = false;
  /** The day of which it is the run, or null. */
  day: string | null = null;
  private hasKept = false;
  /** The burst at hand costs nothing. */
  private isFree = false;
  /** Seconds for which something else stands below the score, and for which there is a word to read. */
  private golden = 0;
  private loud = 0;

  constructor(parent: Element, private readonly half: () => Spot, private readonly records: Records, private readonly help: Help, isFinger: () => boolean, onKeep: () => void) {
    this.root = add(parent, "hud");
    this.score = new Digits(this.root, "score", "tube", "centre");
    this.best = add(this.root, "best");
    this.beads = new Beads(this.root);
    this.thread = add(this.root, "thread");
    this.pot = new Pot(this.root, isFinger, onKeep);
    this.tag = new Tag(this.root);
    this.gain = add(this.root, "gain", "canvas");
    Object.assign(this.gain, { width: 2.5 * WIDE, height: 2.5 * HIGH });
    Object.assign(this.gain.style, { width: `${WIDE}px`, height: `${HIGH}px`, margin: `${-HIGH / 2}px 0 0 ${-WIDE / 2}px` });
    this.gain.getContext("2d")!.scale(2.5, 2.5);
    this.word = add(this.root, "word");
    this.word.setAttribute("aria-hidden", "true");
  }

  /** What hangs there from now on, and how much farther out lines are here. */
  hang({ mould, size, swing }: Order, grip: number): void {
    const [wide, high] = boxOf(mould);
    this.box = { x: (wide * size) / 2 + swing, y: (high * size) / 2 };
    this.mould = mould;
    this.grip = grip;
  }

  hear(events: readonly GameEvent[]): void {
    // One keep can bring several records, and only the greatest is told.
    let told = "", much = 0;
    const tell = (text: string, rank: number) => rank > much && ([told, much] = [text, rank]);
    for (const event of events) {
      switch (event.kind) {
        case "run":
          if (event.phase === "ready") this.reset();
          break;
        case "goal":
          this.isFirst = event.number === 1 && this.records.runs === 0;
          this.isFree = false;
          this.pot.open(this.help.order(this.isFirst), event.times ?? 1, this.loud > 0);
          this.thinnest = Infinity;
          this.beads.go(event.number);
          break;
        case "stroke":
          if (event.phase === "start") this.tag.leave();
          break;
        case "shave":
          this.shave = event;
          break;
        case "pot":
          this.count(event);
          break;
        case "burst":
          this.shave = null;
          this.burst = event;
          break;
        case "lost":
          // Above it, because everything falls and flies to the sides.
          if (this.burst) this.say({ above: "", millimetres: event.deep, below: "into the honey" }, 0.6, "red", this.pixels(this.burst.at), { x: 0, y: -1 });
          this.spill(event.pot);
          if (this.isFree) this.shout("", `Keep would have saved<br>${number(event.pot)} points`, 320);
          break;
        case "kept":
          this.keep(event);
          // Somebody who plays for the first time has enough to read, and that one was peeled stands there already.
          if (event.shapeRecord && event.news && event.news !== "peeled" && this.records.runs) tell(newsOf({ mould: event.shapeRecord, what: event.news, value: event.news === "pot" ? event.gain : event.thinnest }), 1);
          break;
        case "record":
          if (event.what === "score") this.isBest = true;
          if (event.what !== "pot") tell(event.what === "skin" ? `your thinnest, ${inMillimetres(event.value)} mm` : "new best", event.what === "skin" ? 2 : 4);
          break;
      }
    }
    if (told) this.gold(told);
  }

  /**
   * Somebody who learns the game has burst one, which costs nothing. If something was in the pot, that is what one learns from it.
   * The name of the game has to be gone before one can read.
   */
  forgive(): void {
    this.isFree = true;
    this.tag.leave();
    this.shout("", "Cut beside the honey,<br>not into it", 320);
  }

  /** A stroke has cut nothing: what to do instead. */
  advise(text: string): void {
    this.shout("", text);
  }

  /** Nothing can be kept yet. */
  refuse(): void {
    this.pot.refuse(this.help.order(this.isFirst));
  }

  frame(dt: number): void {
    if (this.coming && (this.coming.wait -= dt) <= 0) {
      this.fill(this.coming);
      this.coming = null;
      // Who has never kept one may not know that one can.
      this.pot.call(this.records.runs === 0 && !this.hasKept);
    }
    this.pot.frame(dt);
    this.score.frame(dt);
    if (this.golden > 0 && (this.golden -= dt) <= 0) this.plain();
    this.loud = Math.max(0, this.loud - dt);
  }

  /** The window has another size: where numbers may stand is between the score and the pot. */
  fit(): void {
    const zoom = zoomOf(innerWidth, innerHeight), low = shapeOf(innerWidth, innerHeight) === "low", line = this.best.getBoundingClientRect(), pot = this.pot.button.getBoundingClientRect(), room = 10 * zoom;
    this.area = { left: 10, right: innerWidth - 10, top: low ? 6 : line.top + 38 * zoom, bottom: low ? innerHeight - 6 : pot.top - 12 };
    this.taken = [line, pot, this.pot.worthAt].map(({ left, right, top, bottom }) => ({ left: left - room, right: right + room, top: top - room, bottom: bottom + room }));
    this.pot.fit(zoom);
  }

  private get room(): { width: number; height: number } {
    return { width: innerWidth, height: innerHeight };
  }

  /** Pixels in a metre of the bench. */
  private get metre(): number {
    return innerHeight / (2 * this.half().y);
  }
  private pixels(at: Spot): Point {
    return pixelsOf(at, this.half(), this.room);
  }

  private get jelly(): Oval {
    const { metre, box } = this;
    return { ...this.pixels({ x: 0, y: 0 }), wide: box.x * metre, high: box.y * metre };
  }

  /** `from` is the place in the picture that it is about, and `out` the way out of the jelly there. */
  private say(said: Say, skin: number, tone: Tone, from: Point, out: Point): void {
    this.tag.show(said, skin, tone, from, out, this.area, this.jelly, this.taken, zoomOf(innerWidth, innerHeight));
  }

  private count({ gain, pot, times, skin, word, need = 0, ring = 0 }: Extract<GameEvent, { kind: "pot" }>): void {
    const { shave, help } = this, said = gain ? help.counts(skin, word, ring) : help.tooThick(skin, need);
    if (shave) {
      const { at, from, to } = shave, dx = to.x - from.x, dy = to.y - from.y, side = Math.sign(from.x * dy - from.y * dx) || 1;
      // Out of the jelly is to the side of the blade on which its middle is not. The page counts downwards.
      const out = { x: (side * dy) / Math.hypot(dx, dy), y: (side * dx) / Math.hypot(dx, dy) }, thin = this.pixels(at);
      if (gain) this.say(said, skinOf(skin, this.grip), "honey", thin, out);
      else {
        // The hair ends at the cut, and from there an arrow goes to the line.
        const far = (much: number): Point => ({ x: thin.x + (out.x * much * this.metre) / MM, y: thin.y + (out.y * much * this.metre) / MM });
        this.say(said, skinOf(skin, this.grip), "dull", far(skin), out);
        this.tag.point(far(skin), far(need));
      }
    }
    this.shave = null;
    this.pot.multiply(times, gain === 0);
    if (said.isRing) this.pot.flash();
    if (!gain) {
      // What the cut before has brought may still be on its way.
      if (this.coming) this.fill(this.coming);
      this.stay();
      this.pot.close(ring);
      // The number says already what to do.
      return this.pot.order(help.order(this.isFirst), true);
    }
    // That was done. What is in the pot now comes with the gain.
    this.pot.order("");
    this.fly(gain, pot, ring);
    this.thinnest = Math.min(this.thinnest, skin);
    // As long as it is true, which is until the jelly is gone.
    const told = stakes({ score: this.score.value, pot, skin: this.thinnest, mould: this.mould, thinnest: this.keptThin, today: this.today }, this.records);
    if (told) this.gold(told, Infinity);
  }

  /** What a cut has brought goes from its number to the pot. */
  private fly(gain: number, pot: number, ring: number): void {
    const { gain: board, area } = this, zoom = zoomOf(innerWidth, innerHeight), text = `+${gain}`, to = this.write(text, "honey"), all = READ + FLY;
    if (this.coming) this.fill(this.coming);
    const from = nextTo(this.tag.box, { width: zoom * (0.25 * setLine(text).width + 18), height: 38 * zoom }, { ...area, bottom: innerHeight }, this.taken, this.jelly);
    const place = ({ x, y }: Point, size: number) => `translate(${x}px, ${y}px) scale(${size * zoom})`, bend = { x: (from.x + to.x) / 2 + 0.2 * (from.x - to.x), y: Math.min(from.y, to.y) + 0.35 * Math.abs(to.y - from.y) };
    play(board, [
      { transform: place(from, 0.6), opacity: 0 }, { transform: place(from, 1), opacity: 1, offset: 90 / all }, { transform: place(from, 1), opacity: 1, offset: READ / all, easing: "ease-in" },
      { transform: place(bend, 0.95), opacity: 1, offset: (READ + 0.62 * FLY) / all }, { transform: place(to, 0.6), opacity: 0.2 },
    ], { duration: all });
    this.coming = { pot, ring, wait: all / 1000 };
  }

  /** What is on its way to the pot does not get there. */
  private stay(): void {
    this.coming = null;
    play(this.gain, [{ opacity: 0 }], { duration: 1 });
  }

  private fill({ pot, ring }: { readonly pot: number; readonly ring: number }): void {
    this.pot.fill(pot);
    this.pot.close(ring);
  }

  private keep({ gain, score, peeled, thinnest, news, shapeRecord }: Extract<GameEvent, { kind: "kept" }>): void {
    this.stay();
    this.keptThin = Math.min(this.keptThin, thinnest);
    this.hasKept = true;
    this.plain();
    this.tag.leave();
    this.pot.empty();
    // Closed, it can be seen for as long as the peeled jelly hangs there.
    this.pot.close(peeled ? 1 : 0);
    // A thread of honey is drawn up from the pot to the score, and lets go below.
    if (!isCalm()) play(this.thread, [{ transform: "translateY(100%) scaleY(0)" }, { transform: "none", offset: 0.45, easing: "ease-out" }, { transform: "scaleY(0)" }], { duration: 460 });
    this.score.roll(score, 0.5);
    if (!isCalm()) play(this.score.root, spring((p) => ({ transform: `scale(${1 + (0.12 + 0.1 * Math.min(1, gain / 2000)) * (1 - p)})` }), 1.8), { duration: 700, delay: 190 });
    if (peeled) this.shout("peeled", peeling(news === "peeled" ? shapeRecord! : null));
  }

  /** For what hardly ever happens: a word in our letters, or none, and below it what it means. */
  private shout(word: string, text: string, delay = 0): void {
    this.word.replaceChildren(...(word ? [tubeLine(word, 1.4, 8)] : []));
    add(this.word, "", "p", text);
    play(this.word, [{ opacity: 0, transform: isCalm() ? "none" : "scale(0.7)" }, { opacity: 1, transform: "none", offset: 0.1 }, { opacity: 1, transform: "none", offset: 0.85 }, { opacity: 0, transform: "none" }], { duration: 1000 * SHOUT, delay });
    this.loud = SHOUT + delay / 1000;
  }

  /** What was in the pot falls out of it. */
  private spill(pot: number): void {
    this.stay();
    this.pot.empty();
    this.pot.close(0);
    if (!pot || isCalm()) return;
    const zoom = zoomOf(innerWidth, innerHeight), { x, y } = this.write(number(pot).replace("\u2009", ""), "red"), away = innerHeight - y + HIGH * zoom;
    play(this.gain, Array.from({ length: 13 }, (_, i): Keyframe => {
      // It jumps up a little, and then goes down as everything does.
      const t = i / 12;
      return { transform: `translate(${x + 34 * t * zoom}px, ${y + away * (1.5 * t * t - 0.5 * t)}px) rotate(${26 * t * t}deg) scale(${1.35 * zoom})`, opacity: t < 0.7 ? 1 : (1 - t) / 0.3 };
    }), { duration: 1000 });
  }

  /** Writes a number that flies. Returns where the middle of the pot is. */
  private write(text: string, tone: "honey" | "red"): Point {
    const c = this.gain.getContext("2d")!, { left, top, width, height } = this.pot.button.getBoundingClientRect(), wide = 0.25 * setLine(text).width;
    c.clearRect(0, 0, WIDE, HIGH);
    drawTubes(c, text, (WIDE - wide) / 2, 34, 0.25, 0, tone, 10);
    return { x: left + width / 2, y: top + height / 2 };
  }

  /** Says for a moment what was reached, below the score. */
  private gold(text: string, seconds = GOLDEN): void {
    if (this.best.textContent === text) return;
    this.best.textContent = text;
    this.best.classList.add("gold");
    this.golden = seconds;
    if (!isCalm()) play(this.best, spring((p) => ({ transform: `scale(${1.25 - 0.25 * p})` }), 1.5), { duration: 600 });
  }

  /** The best of the day by now, or null if it is not the run of a day. */
  get today(): number | null {
    return this.day ? (this.records.days[this.day]?.score ?? 0) : null;
  }

  /** What has to be beaten, or that it is. */
  private plain(): void {
    this.golden = 0;
    const { today, records: { best: { score } } } = this;
    this.best.classList.toggle("gold", this.isBest);
    this.best.textContent = this.isBest ? "new best" : today ? `best today ${number(today)}` : score ? `best ${number(score)}` : "";
  }

  private reset(): void {
    this.coming = null;
    this.tag.leave();
    this.score.set(0);
    this.keptThin = Infinity;
    this.isBest = false;
    this.plain();
  }
}
