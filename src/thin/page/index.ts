/** Everything on the page but the jelly. It only listens, and says when somebody presses something. */
import type { GameEvent, Order, Spot } from "../contract";
import { dayOf } from "../rules/day";
import { newIn } from "../rules/levels";
import type { Best, Records, Tally } from "../rules/records";
import { Chip } from "./chip";
import { Digits } from "./digits";
import { add } from "./dom";
import { Hud } from "./hud";
import { isCalm, play, setCalm, spring } from "./motion";
import { Panel } from "./panel";
import { Photo } from "./photo";
import { pixelsOf, shapeOf, zoomOf, type Point } from "./places";
import type { Keep, Settings } from "./settings";
import { Shelf } from "./shelf";
import { tubeLine } from "./tubes";
import { begin, Help, inMillimetres, missed, number } from "./words";
import "./page.css";

/** Change it here, in index.html and in public/manifest.webmanifest. How thick the skin of each word is says what it says. */
const NAME = [["thin", 0.8, 8], ["skin", 13, 8]] as const;
/** Seconds in which the points of a run are counted. A new best takes longer: first up to the old one, and then on from there. */
const COUNTS = { usual: 0.7, old: 0.54, on: 1.06 } as const;
/** Seconds after which it is shown how to begin: on the title or where there is something to say, and after a run, where one knows. */
const HINTS = { title: 1, again: 3 } as const;

export interface PageHooks {
  /** Whether it is a finger that cuts, and not a mouse. */
  isFinger(): boolean;
  onKeep(): void;
  onPause(): void;
  onResume(): void;
  onSettings(settings: Settings): void;
  onPress(): void;
  /** Goes over to the run of the day, or back to any others. */
  onDay(): void;
  /** The points of a run go past the best of all before it. */
  onBest(): void;
  /** Where one can swipe off a slice of what hangs there now, from one place of the bench to another. */
  swipe(): readonly [Spot, Spot];
}

/** `title` and `ready` are the same but for what is written there: a jelly hangs, and the first cut begins a run. */
export type Showing = "title" | "ready" | "play" | "burst";

export interface Page {
  hear(events: readonly GameEvent[]): void;
  frame(real: number): void;
  show(showing: Showing): void;
  /** What comes is the run of this day, or with null any other. Call it before `show`. */
  begin(day: string | null): void;
  /** What hangs there from now on. `grip` is how much farther out lines are here than for a mouse. */
  hang(order: Order, grip: number): void;
  /** Call it right after the game was drawn. */
  look(real: number): void;
  /** A run is over: what one reads about it. `before` are the records that it had to beat. */
  tell(tally: Tally, before: Best): void;
  /** Nothing can be kept yet. */
  refuse(): void;
  /** The jelly was only tapped: shows where it can be kept, or how it is cut. */
  nudge(can: boolean): void;
  /** What hung there burst, and it cost nothing. */
  forgive(): void;
  halt(on: boolean): void;
  /** Nothing goes on any more. Offers to load the page again. */
  giveUp(): void;
  /** The window has another size. */
  place(): void;
  readonly isHalted: boolean;
  readonly showing: Showing;
  /** Whether somebody plays who has to be told more. */
  readonly isNew: boolean;
}

const GEAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h7M17 7h3M4 17h3M13 17h7"/><circle cx="14" cy="7" r="2.6"/><circle cx="10" cy="17" r="2.6"/></svg>`;
const BARS = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 6v12M15.5 6v12"/></svg>`;

/** `game` is what the jelly is drawn on, and `keep` where pictures stay. */
export function createPage(root: HTMLElement, game: HTMLCanvasElement, settings: Settings, half: () => Spot, records: Records, keep: Keep, hooks: PageHooks): Page {
  const help = new Help(() => records.runs, () => Object.values(records.shapes).some(({ peeled }) => peeled)), hud = new Hud(root, half, records, help, hooks.isFinger, hooks.onKeep), photo = new Photo(root, game, half, records, keep, hooks.onPress);
  const shelf = new Shelf(root, records, (mould) => {
    hooks.onPress();
    photo.view(mould);
    shelf.mark(mould);
  });

  const title = add(root, "title", "h1");
  title.setAttribute("aria-label", NAME.map(([word]) => word).join(" "));
  for (const [word, skin, core] of NAME) title.append(tubeLine(word, skin, core));
  const letters = [...title.querySelectorAll<HTMLElement>(".tubes > span")];
  const goal = add(root, "goal", "p"), kept = add(root, "kept", "p");
  const chip = new Chip(root, () => {
    hooks.onPress();
    hooks.onDay();
  });

  const end = add(root, "end"), total = new Digits(end, "total", "tube", "centre"), judged = add(end, "judged", "p"), better = add(end, "better", "p");
  const hint = add(root, "hint", "div", "<span><i></i></span><b></b>"), [light, hinted] = [...hint.children] as [HTMLElement, HTMLElement];
  hint.setAttribute("aria-hidden", "true");
  const says = add(root, "says", "p");
  says.setAttribute("role", "status");

  const button = add(root, "menu", "button", GEAR + BARS);
  button.type = "button";
  button.onclick = () => {
    hooks.onPress();
    hooks.onPause();
  };

  const calm = (): void => {
    setCalm(settings.calm);
    document.documentElement.dataset.motion = settings.calm ? "less" : "full";
  };
  calm();
  const panel = new Panel(root, settings, {
    onPress: hooks.onPress,
    onClose: hooks.onResume,
    onChange(changed) {
      calm();
      hooks.onSettings(changed);
    },
  });

  let showing: Showing = "title", waits = Infinity;
  /** The day of which it is the run, and the best of that day before it. */
  let day: string | null = null, today: number | null = null;
  /** The points of a new best, until they are counted past the old one. */
  let best: number | null = null;
  const isWaiting = () => showing === "title" || showing === "ready";

  /** The light goes where the jelly is now. While it is out of sight it can go somewhere else. */
  function aim(): void {
    const room = { width: innerWidth, height: innerHeight }, [a, b] = hooks.swipe().map((at) => pixelsOf(at, half(), room)) as [Point, Point];
    hint.style.setProperty("--long", `${Math.hypot(b.x - a.x, b.y - a.y)}px`);
    light.style.transform = `translate(${a.x}px, ${a.y}px) rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad)`;
    hinted.style.transform = `translate(${room.width / 2}px, ${b.y + 20 * zoomOf(innerWidth, innerHeight)}px) translateX(-50%)`;
  }

  hint.addEventListener("animationiteration", aim);

  /** Says what to do instead of a stroke that has cut nothing: below the jelly before a run, where it was told how to begin. */
  function advise(text: string): void {
    if (!text || showing === "burst") return;
    if (!isWaiting()) return hud.advise(text);
    hinted.textContent = text;
    waits = 0;
  }

  return {
    get isHalted() {
      return panel.isOpen;
    },
    get showing() {
      return showing;
    },
    get isNew() {
      return help.isNew;
    },
    hear(events) {
      hud.hear(events);
      photo.hear(events);
      for (const event of events) {
        if (event.kind === "past" && event.why) advise(missed(event.why, help.isNew));
        else if (event.kind === "stroke") hint.classList.toggle("busy", event.phase === "start");
      }
    },
    look: (real) => photo.look(real),
    frame(real) {
      hud.frame(real);
      total.frame(real);
      if (best !== null && !total.isRolling) {
        total.roll(best, COUNTS.on, true);
        best = null;
        if (!isCalm()) for (const [what, more] of [[total.root, 0.22], [judged, 0.3]] as const) play(what, spring((p) => ({ transform: `scale(${1 + more * (1 - p)})` }), 1.6), { duration: 800 });
        hooks.onBest();
      }
      if ((waits -= real) > 0) return;
      waits = Infinity;
      if (!isWaiting()) return;
      aim();
      hint.classList.add("shown");
      // Never more than two sentences at once.
      root.classList.toggle("hinted", hinted.textContent !== "");
    },
    begin(newDay) {
      hud.day = day = newDay;
      today = hud.today;
      chip.show(day, !records.days[dayOf(new Date())]);
      chip.allow(records.runs > 0 || day !== null);
    },
    show(now) {
      const was = showing;
      showing = now;
      root.dataset.showing = now;
      button.setAttribute("aria-label", isWaiting() ? "Settings" : "Pause");
      hint.classList.remove("shown");
      root.classList.remove("hinted");
      const { isNew } = help;
      hinted.textContent = begin({ isFirst: records.runs === 0, isNew, isTitle: now === "title", isFinger: hooks.isFinger(), coming: day ? null : newIn(records.runs) });
      waits = !isWaiting() ? Infinity : now === "title" || hinted.textContent ? HINTS.title : HINTS.again;
      goal.hidden = !isNew && !day;
      goal.textContent = isNew ? "Shave off jelly, spare the honey" : "The same jellies for everybody";
      if (now === "play") {
        root.classList.remove("told");
        photo.hide();
      }
      if (now === "title") {
        root.classList.remove("told");
        shelf.fill();
        shelf.mark(null);
        const { score, skin } = records.best, isSeen = photo.open();
        // What stands below the loupe need not be said twice.
        kept.classList.toggle("alone", !photo.isShown);
        kept.innerHTML = today ? `<span>Best today <b>${number(today)}</b></span>` : score ? `<span>Best <b>${number(score)}</b></span>${skin === null || isSeen ? "" : `<span>Thinnest <b>${inMillimetres(skin)} mm</b></span>`}` : "";
        if (!isCalm() && was !== now) letters.forEach((letter, i) => play(letter, spring((p) => ({ transform: `translateY(${-50 * (1 - p)}%)`, opacity: Math.min(1, 2 * p) }), 1.3), { duration: 900, delay: 45 * i, fill: "backwards" }));
      }
      // The letters drip away, as thick as honey does.
      if (was === "title" && now !== "title" && !isCalm()) letters.forEach((letter, i) => play(letter, [{ transform: "none", opacity: 1 }, { transform: "translateY(26%) scaleY(1.35)", opacity: 0 }], now === "play" ? { duration: 420, delay: ((i * 5) % 8) * 22, easing: "ease-in", fill: "both" } : { duration: 200, easing: "ease-in", fill: "both" }));
    },
    hang: (order, grip) => hud.hang(order, grip),
    tell(tally, before) {
      const { goal: near, isReached, how } = help.end(tally, before, records.shapes, today);
      total.set(0);
      best = before.score && tally.score > before.score ? tally.score : null;
      if (best) total.roll(before.score, COUNTS.old, true);
      else total.roll(tally.score, COUNTS.usual);
      // Nobody has to see a large 0. What to do about it is large then.
      end.classList.toggle("nothing", tally.score === 0);
      judged.textContent = near;
      judged.classList.toggle("gold", isReached);
      better.innerHTML = `<span>${how[0]}</span> <span>${how[1]}</span>`;
      says.textContent = `${tally.score} points. ${near}. ${how.join(" ")}`;
      root.classList.add("told");
      shelf.fill(tally.news);
      shelf.mark(null);
      photo.show(day ? { day, score: tally.score, go: records.days[day]?.goes ?? 1, row: tally.row, burst: tally.burst } : null);
      if (!isCalm()) play(end, spring((p) => ({ transform: `translateY(${-26 * (1 - p)}px) scale(${0.9 + 0.1 * p})` }), 1.2), { duration: 620 });
    },
    refuse: () => hud.refuse(),
    nudge(can) {
      if (can) hud.pot.nudge();
      else advise(missed("short", help.isNew));
    },
    forgive: () => hud.forgive(),
    halt(on) {
      root.classList.toggle("halted", on);
      // What moves on the page stands still with the jelly.
      for (const one of root.getAnimations({ subtree: true })) {
        if (on && one.playState === "running") one.pause();
        else if (!on && one.playState === "paused") one.play();
      }
      if (on) panel.open(!isWaiting());
    },
    giveUp() {
      const again = add(root, "sorry", "button", "<b>The jelly got stuck</b><span>Start again</span>");
      again.onclick = () => location.reload();
      again.focus();
    },
    place() {
      root.dataset.shape = shapeOf(innerWidth, innerHeight);
      document.documentElement.style.setProperty("--k", String(zoomOf(innerWidth, innerHeight)));
      hud.fit();
      if (hint.classList.contains("shown")) aim();
    },
  };
}
