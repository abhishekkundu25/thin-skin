/** Letters that are a thread of honey in a skin of jelly. How thick the skin is says something: see `skinOf`. */
import { BOTTOM, setLine, TOP, type Letter } from "./letters";

/** How thick the honey is, in units of the letters, of which a digit is 100 high. */
export const CORE = 7;
const HONEY = ["#ffe9a8", "#ffbe45", "#ff9d1e", "#f08410"] as const, GLOW = "#ff9a1c";
/** Honey that has run out: what was lost and what went wrong. */
const RED = ["#ffd9c4", "#ff8f66", "#ff5a3c", "#d93a26"] as const, EMBER = "#ff4a2a";
export type Tone = "honey" | "red" | "dull";
const DULL = ["#cdb79c", "#b39a7c", "#9c8264", "#8a7052"] as const;
const stopsOf = (tone: Tone) => (tone === "honey" ? HONEY : tone === "red" ? RED : DULL);

/** The skin of a letter, in its units, for a skin of the jelly in millimetres: the number that says 0.2 mm has nearly none. */
export const skinOf = (skin: number, grip: number): number => 11 * (1 - Math.exp(-(0.9 * skin) / grip)) + 0.4;

const paths = new Map<string, Path2D>();
function pathOf({ path }: Letter): Path2D {
  let known = paths.get(path);
  if (!known) paths.set(path, (known = new Path2D(path)));
  return known;
}

/** Draws a line of text on a canvas, `size` pixels for a unit, so that its first letter begins at `x` and it stands on `y`. */
export function drawTubes(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, skin: number, tone: Tone = "honey", core = CORE): void {
  const { letters } = setLine(text, 1.4 * skin), each = (what: (path: Path2D) => void) => {
    for (const letter of letters) {
      c.save();
      c.translate(letter.x, 0);
      what(pathOf(letter));
      c.restore();
    }
  };
  const line = (width: number, style: string | CanvasGradient) => {
    c.lineWidth = width;
    c.strokeStyle = style;
    each((path) => c.stroke(path));
  };
  c.save();
  c.translate(x, y - 100 * size);
  c.scale(size, size);
  c.lineCap = c.lineJoin = "round";
  const wide = core + 2 * skin;
  if (skin > 1) {
    // The rim of the jelly is brighter than its middle, so that is taken out again.
    const rim = c.createLinearGradient(0, -10, 0, 110);
    rim.addColorStop(0, "rgb(255 246 230 / 0.75)");
    rim.addColorStop(0.5, "rgb(255 226 190 / 0.3)");
    rim.addColorStop(1, "rgb(255 236 210 / 0.55)");
    line(wide, rim);
    c.globalCompositeOperation = "destination-out";
    line(wide - 2.4, "#000");
    c.globalCompositeOperation = "source-over";
    line(wide - 2.2, "rgb(255 222 184 / 0.13)");
  }
  const honey = c.createLinearGradient(0, 0, 0, 100);
  stopsOf(tone).forEach((stop, i) => honey.addColorStop(i / 3, stop));
  if (tone !== "dull") {
    c.shadowColor = tone === "red" ? EMBER : GLOW;
    // The thinner the skin, the more light comes through.
    c.shadowBlur = (10 + 26 * Math.exp(-skin / 3)) * size * devicePixelRatioOf(c);
  }
  line(core, honey);
  c.shadowColor = "transparent";
  c.translate(-0.13 * core, -0.2 * core);
  line(0.24 * core, "rgb(255 255 255 / 0.75)");
  c.restore();
}

/** Shadows do not know of the scale of a canvas. */
const devicePixelRatioOf = (c: CanvasRenderingContext2D): number => c.canvas.width / (parseFloat(c.canvas.style.width) || c.canvas.width);

let made = 0;
const STROKE = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';

/** One letter as a picture of its own, in units of the letters. */
function tube({ path }: Letter, skin: number, core: number, tone: Tone): string {
  const id = `t${made++}`, wide = core + 2 * skin, line = (width: number, stroke: string, more = "") => `<path d="${path}" stroke="${stroke}" stroke-width="${width}" ${more}/>`;
  const stops = stopsOf(tone).map((stop, i) => `<stop offset="${i / 3}" stop-color="${stop}"/>`).join(""), box = 'x="-40" y="-40" width="220" height="230"';
  return `<defs><linearGradient id="${id}h" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="100">${stops}</linearGradient>
    <linearGradient id="${id}r" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-10" y2="110"><stop offset="0" stop-color="#fff6e6" stop-opacity="0.8"/><stop offset="0.5" stop-color="#ffe2be" stop-opacity="0.3"/><stop offset="1" stop-color="#ffecd2" stop-opacity="0.6"/></linearGradient>
    <mask id="${id}m" maskUnits="userSpaceOnUse" ${box}>${line(wide, "#fff")}${line(wide - 2.4, "#000")}</mask></defs>
    ${skin > 1 ? line(wide, `url(#${id}r)`, `mask="url(#${id}m)"`) + line(wide - 2.2, "#ffdeb8", 'stroke-opacity="0.12"') : ""}
    ${line(core, `url(#${id}h)`)}${line(0.24 * core, "#fff", `stroke-opacity="0.75" transform="translate(${-0.13 * core} ${-0.2 * core})"`)}`;
}

/** `--s` of the page is how long a unit of the letters is. */
const scaled = (units: number): string => `calc(${units.toFixed(1)} * var(--s))`;

/** A line of such letters on the page, each of which can move by itself. */
export function tubeLine(text: string, skin: number, core = CORE): HTMLElement {
  const { letters, width } = setLine(text, 1.4 * skin), line = document.createElement("span"), room = core / 2 + skin + 2;
  line.className = "tubes";
  Object.assign(line.style, { width: scaled(width), height: scaled(BOTTOM - TOP) });
  for (const letter of letters) {
    const place = document.createElement("span"), wide = letter.width + 2 * room, high = BOTTOM - TOP + 2 * room;
    place.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-room} ${TOP - room} ${wide} ${high}" ${STROKE} style="width:${scaled(wide)};height:${scaled(high)}">${tube(letter, skin, core, "honey")}</svg>`;
    place.style.left = scaled(letter.x - room);
    place.style.top = scaled(-room);
    line.append(place);
  }
  return line;
}

/** Of a digit in a strip: how wide its place is, how high, and how much of that is above it. */
export const CELL = { width: 84, height: 140, above: 20 } as const;

/** The digits from 0 to 9 and 0 again, one below the other, as a picture for `background-image`. */
const stripWith = (draw: (letter: Letter) => string): string => {
  const cells = [..."01234567890"].map((sign, i) => {
    const { letters: [letter] } = setLine(sign);
    return `<g transform="translate(${(CELL.width - letter!.width) / 2} ${i * CELL.height + CELL.above})">${draw(letter!)}</g>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CELL.width} ${11 * CELL.height}" ${STROKE}>${cells.join("")}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};
export const digitStrip = (skin: number, core: number): string => stripWith((letter) => tube(letter, skin, core, "honey"));
export const plainStrip = (colour: string, wide: number): string => stripWith(({ path }) => `<path d="${path}" stroke="${colour}" stroke-width="${wide}"/>`);
