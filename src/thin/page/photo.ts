import type { MouldId } from "../../core/types.ts";
import type { GameEvent, Spot } from "../contract.ts";
import type { Records } from "../rules/records.ts";
import { add } from "./dom";
import { isCalm, play, spring } from "./motion";
import { OUTLINES } from "./outlines.ts";
import type { Keep } from "./settings.ts";
import { drawTubes, tubeLine } from "./tubes";
import { setLine } from "./letters";
import { inMillimetres, nameOf } from "./words";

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
    add(this.button, "send", "span", `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.5L12 3.5L16 7.5M6 12v6.5a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5V12"/></svg>`);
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

  /** The thinnest skin of the run. Without one the loupe stays away. */
  show(): void {
    if (this.skin === Infinity) return;
    this.shown[1].drawImage(this.best[0], 0, 0);
    this.say("thinnest", this.skin);
    this.come();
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

  private come(): void {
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

  /** As something that one can send to somebody. */
  private draw(): HTMLCanvasElement {
    const [canvas, c] = canvasOf(CARD.width, CARD.height), { width, height } = CARD, middle = { x: width / 2, y: 560 }, reach = 430;
    const night = c.createRadialGradient(middle.x, middle.y, 0, middle.x, middle.y, 900);
    night.addColorStop(0, "#4a2913");
    night.addColorStop(0.55, "#1d0f07");
    night.addColorStop(1, "#0a0605");
    c.fillStyle = night;
    c.fillRect(0, 0, width, height);
    c.save();
    c.beginPath();
    c.arc(middle.x, middle.y, reach, 0, 2 * Math.PI);
    c.clip();
    c.imageSmoothingQuality = "high";
    c.drawImage(this.shown[0], middle.x - reach, middle.y - reach, 2 * reach, 2 * reach);
    c.restore();
    const brass = c.createLinearGradient(0, middle.y - reach, 0, middle.y + reach);
    ["#fff0c4", "#c98a34", "#7a4513", "#f3c877"].forEach((stop, i) => brass.addColorStop(i / 3, stop));
    c.lineWidth = 20;
    c.strokeStyle = brass;
    c.beginPath();
    c.arc(middle.x, middle.y, reach + 8, 0, 2 * Math.PI);
    c.stroke();
    const text = inMillimetres(this.seen), size = 1.5, wide = setLine(text, 1.4).width * size;
    drawTubes(c, text, middle.x - wide / 2 - 50, 1220, size, 1);
    c.textAlign = "left";
    c.fillStyle = "#ffe2bc";
    c.font = '500 54px ui-rounded, "SF Pro Rounded", "Avenir Next", system-ui, sans-serif';
    c.fillText("mm", middle.x + wide / 2 - 14, 1220);
    c.textAlign = "center";
    c.fillStyle = "rgb(255 226 188 / 0.6)";
    c.font = '500 34px ui-rounded, "SF Pro Rounded", "Avenir Next", system-ui, sans-serif';
    c.fillText("Thin Skin", middle.x, 1302);
    return canvas;
  }

  private async send(): Promise<void> {
    const blob = await new Promise<Blob | null>((done) => this.draw().toBlob(done, "image/png"));
    if (!blob) return;
    const file = new File([blob], `thin-skin-${inMillimetres(this.seen)}mm.png`, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] });
    } catch (error) {
      // Somebody has thought better of it. Anything else is a browser that cannot do what it says.
      if ((error as Error).name === "AbortError") return;
    }
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }
}
