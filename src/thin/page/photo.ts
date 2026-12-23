import type { MouldId } from "../../core/types.ts";
import type { GameEvent, Spot } from "../contract.ts";
import { sayDay } from "../rules/day.ts";
import type { Records, Tally } from "../rules/records.ts";
import { add } from "./dom";
import { isCalm, play, spring } from "./motion";
import { OUTLINES } from "./outlines.ts";
import type { Keep } from "./settings.ts";
import { drawTubes, tubeLine } from "./tubes";
import { setLine } from "./letters";
import { inMillimetres, nameOf, number } from "./words";

/** Seconds after a cut: the slice has just come off, and the light still runs along the face. */
const WAIT = 0.1;
/** Of the picture that is kept, in pixels, and how much of the bench it shows, in metres. */
const SIDE = 640, METRES = 2.6;
/** Where the thinnest skin of each shape stays, how large it is there in pixels, and how good. That is about 15 kilobytes. */
const KEPT = { key: "thin-skin.skin.", side: 320, quality: 0.85 } as const;
/** Milliseconds for which it cannot be pressed at first, because a second tap on the way to the next jelly lands on it easily. */
const DEAF = 800;
/** Of the picture that is sent. */
const CARD = { width: 1080, height: 1350 } as const;
const FONT = 'ui-rounded, "SF Pro Rounded", "Avenir Next", system-ui, sans-serif';

/** What a friend is sent of the run of a day. */
export interface Result {
  readonly day: string;
  readonly score: number;
  /** Which go it was, from 1 on. */
  readonly go: number;
  readonly row: Tally["row"];
  readonly burst: MouldId | null;
}

/** The square of the game that a loupe over a place shows, in pixels, all of it inside. */
export function squareAt(at: Spot, half: Spot, width: number, height: number): readonly [x: number, y: number, side: number] {
  const side = Math.min(width, height, (METRES * height) / (2 * half.y)), inside = (middle: number, all: number) => Math.max(0, Math.min(all - side, middle - side / 2));
  return [inside((width * (1 + at.x / half.x)) / 2, width), inside((height * (1 - at.y / half.y)) / 2, height), side];
}

const canvasOf = (width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  return [canvas, canvas.getContext("2d")!];
};

/** Looks through a loupe at the thinnest skin of a run, and keeps that of each shape. It counts only when the jelly was kept. */
export class Photo {
  private readonly button: HTMLButtonElement;
  private readonly number: HTMLElement;
  /** What the loupe shows, the thinnest of the run, that of the jelly at hand, and how thin each of them is, in millimetres. */
  private readonly shown = canvasOf(SIDE, SIDE);
  private readonly best = canvasOf(SIDE, SIDE);
  private readonly taken = canvasOf(SIDE, SIDE);
  private seen = Infinity;
  /** When it came. */
  private since = 0;
  /** What came of the run of a day, while the loupe shows that. */
  private result: Result | null = null;
  private skin = Infinity;
  private newest = Infinity;
  private coming: { readonly at: Spot; readonly skin: number; wait: number } | null = null;
  /** The jelly that was kept last, until its picture is there. */
  private kept: Extract<GameEvent, { kind: "kept" }> | null = null;

  constructor(parent: Element, private readonly game: HTMLCanvasElement, private readonly half: () => Spot, private readonly records: Records, private readonly keep: Keep, onPress: () => void) {
    this.button = add(parent, "loupe", "button");
    this.button.type = "button";
    this.button.append(this.shown[0]);
    this.number = add(this.button, "engraved");
    add(this.button, "send", "span", `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.5L12 3.5L16 7.5M6 12v6.5a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5V12"/></svg><b>Send</b>`);
    this.button.onclick = () => {
      if (this.seen === Infinity || performance.now() - this.since < DEAF) return;
      onPress();
      void this.send();
    };
  }

  hear(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.kind === "goal") this.newest = Infinity;
      else if (event.kind === "run" && event.phase === "start") this.skin = Infinity;
      else if (event.kind === "pot" && event.gain > 0 && event.skin < Math.min(this.newest, this.skin)) this.coming = { at: event.at, skin: event.skin, wait: WAIT };
      else if (event.kind === "kept") {
        this.kept = event;
        // One that is peeled still hangs there, so that its last cut can be seen. Any other is gone.
        if (!event.peeled) this.coming = null;
        if (!this.coming) this.settle();
      }
    }
  }

  /** What was kept counts, for the run and for its shape. */
  private settle(): void {
    const { kept, newest } = this;
    this.kept = null;
    if (!kept || newest !== kept.thinnest) return;
    if (kept.shapeRecord && this.records.shapes[kept.shapeRecord]?.skin === newest) this.store(kept.shapeRecord);
    if (newest >= this.skin) return;
    this.skin = newest;
    this.best[1].drawImage(this.taken[0], 0, 0);
  }

  /** Puts a small copy where it is found again. The browser makes that on its own time. */
  private store(mould: MouldId): void {
    const { key, side, quality } = KEPT, [small, c] = canvasOf(side, side);
    c.imageSmoothingQuality = "high";
    c.drawImage(this.taken[0], 0, 0, side, side);
    small.toBlob((blob) => {
      if (!blob) return;
      const reader = new FileReader();
      reader.onload = () => this.keep.write(key + mould, String(reader.result));
      reader.readAsDataURL(blob);
    }, "image/jpeg", quality);
  }

  /** Call it right after the game was drawn, because its picture is gone when the frame is over. */
  look(real: number): void {
    if (!this.coming || (this.coming.wait -= real) > 0) return;
    const { at, skin } = this.coming, { game } = this, [x, y, side] = squareAt(at, this.half(), game.width, game.height);
    this.taken[1].drawImage(game, x, y, side, side, 0, 0, SIDE, SIDE);
    this.newest = skin;
    this.coming = null;
    this.settle();
  }

  /** The thinnest skin of the run, and what came of it if it was that of a day. Without a skin the loupe stays away. */
  show(result: Result | null): void {
    if (this.skin === Infinity) return;
    this.shown[1].drawImage(this.best[0], 0, 0);
    this.say("thinnest", this.skin);
    this.come(result);
  }

  /** On the title: the thinnest that there is a picture of. Returns whether nothing was ever thinner. */
  open(): boolean {
    const { shapes, best } = this.records, [mould] = (Object.keys(shapes) as MouldId[]).filter((mould) => this.keep.read(KEPT.key + mould)).sort((a, b) => shapes[a]!.skin - shapes[b]!.skin);
    if (!mould) return false;
    const isBest = shapes[mould]!.skin <= (best.skin ?? Infinity);
    this.view(mould, isBest ? "thinnest" : undefined);
    return isBest;
  }

  /** The thinnest skin that a shape ever had, or only its outline as long as there is no picture of that. */
  view(mould: MouldId, name = nameOf(mould)): void {
    const [, c] = this.shown, { skin } = this.records.shapes[mould] ?? {}, picture = this.keep.read(KEPT.key + mould), image = new Image();
    c.fillStyle = "#1d0f07";
    c.fillRect(0, 0, SIDE, SIDE);
    c.save();
    c.translate(0.2 * SIDE, 0.2 * SIDE);
    c.scale((0.6 * SIDE) / 40, (0.6 * SIDE) / 40);
    c.strokeStyle = "rgb(255 226 188 / 0.5)";
    c.stroke(new Path2D(OUTLINES[mould]![0]));
    c.restore();
    if (skin) this.say(name, skin);
    else this.ask(mould);
    if (!skin || !picture) this.seen = Infinity;
    this.button.classList.toggle("empty", this.seen === Infinity);
    image.onload = () => c.drawImage(image, 0, 0, SIDE, SIDE);
    if (skin && picture) image.src = picture;
    this.come();
  }

  /** What stands below it, and what a press does. */
  private say(name: string, skin: number): void {
    const text = inMillimetres(skin);
    this.seen = skin;
    this.number.replaceChildren(name, tubeLine(text, 0.6, 9), "mm");
    this.button.setAttribute("aria-label", `${name}, ${text} millimetres. Send the picture`);
    this.button.classList.remove("empty");
  }

  private ask(mould: MouldId): void {
    const name = nameOf(mould), text = `Keep ${/^[aeiou]/.test(name) ? "an" : "a"} ${name} to see it here`;
    this.number.replaceChildren(text);
    this.button.setAttribute("aria-label", text);
  }

  private come(result: Result | null = null): void {
    this.result = result;
    this.button.classList.toggle("daily", result !== null);
    const isThere = this.button.classList.contains("shown");
    this.button.classList.add("shown");
    if (!isThere) this.since = performance.now();
    play(this.button, isCalm() ? [{ opacity: 0 }, { opacity: 1 }] : isThere ? spring((p) => ({ transform: `scale(${0.92 + 0.08 * p})` }), 1.3) : spring((p) => ({ opacity: Math.min(1, 2 * p), transform: `scale(${0.6 + 0.4 * p}) rotate(${-24 * (1 - p)}deg)` }), 1.3), { duration: isThere ? 420 : 760, delay: isThere ? 0 : 260, fill: "backwards" });
  }

  hide(): void {
    this.button.classList.remove("shown");
  }
  get isShown(): boolean {
    return this.button.classList.contains("shown");
  }

  /** As something that one can send to somebody: the loupe, and below it how thin it is, or how far one got on that day. */
  private draw(): HTMLCanvasElement {
    const [canvas, c] = canvasOf(CARD.width, CARD.height), { result } = this, middle = CARD.width / 2;
    const night = c.createRadialGradient(middle, 560, 0, middle, 560, 900);
    night.addColorStop(0, "#4a2913");
    night.addColorStop(0.55, "#1d0f07");
    night.addColorStop(1, "#0a0605");
    c.fillStyle = night;
    c.fillRect(0, 0, CARD.width, CARD.height);
    const write = (text: string, y: number, size: number, colour: string) => {
      c.textAlign = "center";
      c.fillStyle = colour;
      c.font = `600 ${size}px ${FONT}`;
      c.fillText(text, middle, y);
    };
    if (!result) {
      this.glass(c, middle, 560, 430);
      const text = inMillimetres(this.seen), wide = setLine(text, 1.4).width * 1.5;
      drawTubes(c, text, middle - wide / 2 - 50, 1220, 1.5, 1);
      write("mm", 1220, 54, "#ffe2bc");
      write("Thin Skin", 1302, 34, "rgb(255 226 188 / 0.6)");
      return canvas;
    }
    const { day, score, go, row, burst } = result, points = String(score), size = Math.min(1.7, 900 / setLine(points, 3).width);
    write(`Thin Skin, ${sayDay(day)}`, 104, 46, "#fff3df");
    write(go === 1 ? "first go" : `go ${go}`, 158, 34, "rgb(255 226 188 / 0.7)");
    this.glass(c, middle, 520, 310);
    write(`thinnest ${inMillimetres(this.seen)} mm`, 912, 40, "#ffe2bc");
    drawTubes(c, points, middle - (size * setLine(points, 3).width) / 2, 1122, size, 2.2);
    // How far one got: each jelly that was kept, and the one that burst.
    const all = [...row.map(({ mould, peeled }) => ({ mould, how: peeled ? "peeled" : "kept" })), ...(burst ? [{ mould: burst, how: "burst" }] : [])], cell = Math.min(92, 940 / all.length);
    all.forEach(({ mould, how }, i) => {
      const [jelly, honey] = OUTLINES[mould]!;
      c.save();
      c.translate(middle + (i - all.length / 2) * cell + 0.07 * cell, 1172);
      c.scale((0.86 * cell) / 40, (0.86 * cell) / 40);
      c.lineWidth = 1.7;
      c.strokeStyle = how === "burst" ? "#ff8f66" : how === "peeled" ? "#ffe9b0" : "rgb(255 226 188 / 0.85)";
      c.fillStyle = how === "peeled" ? "#ffb233" : "rgb(255 226 188 / 0.1)";
      c.fill(new Path2D(jelly));
      c.stroke(new Path2D(jelly));
      c.fillStyle = how === "peeled" ? "#ffdc8c" : how === "burst" ? "rgb(255 90 60 / 0.35)" : "#f59a16";
      c.fill(new Path2D(honey));
      c.restore();
    });
    write(location.host + location.pathname.replace(/\/$/, ""), 1322, 28, "rgb(255 226 188 / 0.5)");
    return canvas;
  }

  /** What the loupe shows, in a ring of brass. */
  private glass(c: CanvasRenderingContext2D, x: number, y: number, reach: number): void {
    c.save();
    c.beginPath();
    c.arc(x, y, reach, 0, 2 * Math.PI);
    c.clip();
    c.imageSmoothingQuality = "high";
    c.drawImage(this.shown[0], x - reach, y - reach, 2 * reach, 2 * reach);
    c.restore();
    const brass = c.createLinearGradient(0, y - reach, 0, y + reach);
    ["#fff0c4", "#c98a34", "#7a4513", "#f3c877"].forEach((stop, i) => brass.addColorStop(i / 3, stop));
    c.lineWidth = reach / 21;
    c.strokeStyle = brass;
    c.beginPath();
    c.arc(x, y, reach * 1.02, 0, 2 * Math.PI);
    c.stroke();
  }

  /** The words that go with it. Whoever opens the address of a day gets the jellies of that day. */
  private get message(): string {
    const { result, seen } = this, page = location.origin + location.pathname, skin = `${inMillimetres(seen)} mm`;
    return result ? `Thin Skin, ${sayDay(result.day)}: ${number(result.score)} points, thinnest ${skin}. The same jellies for you: ${page}#${result.day}` : `Thin Skin, ${skin} over the honey: ${page}`;
  }

  private async send(): Promise<void> {
    const text = this.message, name = this.result?.day ?? `${inMillimetres(this.seen)}mm`, blob = await new Promise<Blob | null>((done) => this.draw().toBlob(done, "image/png"));
    if (!blob) return;
    const file = new File([blob], `thin-skin-${name}.png`, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text });
    } catch (error) {
      // Somebody has thought better of it. Anything else is a browser that cannot do what it says.
      if ((error as Error).name === "AbortError") return;
    }
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    const isCopied = await navigator.clipboard?.writeText(text).then(() => true, () => false);
    this.number.replaceChildren(isCopied ? "saved, now paste the link" : "saved");
  }
}
