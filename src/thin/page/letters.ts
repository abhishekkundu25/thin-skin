/**
 * Our own letters, each of one thin round line, so that they can be a thread of honey. They stand on 100. Digits and high
 * letters begin at 0, small ones at 40, and low ones end at 131.
 */
const ROUND = "A30 30 0 1 1 ";
const LEFT = `M60 70${ROUND}0 70${ROUND}60 70`, RIGHT = `M0 70${ROUND}60 70${ROUND}0 70`, ARCH = "M0 68C0 50 12 40 27 40S54 50 54 68V100";
const GLYPHS: Record<string, readonly [path: string, width: number]> = {
  a: [`${LEFT}M60 40V100`, 60],
  b: [`M0 0V100${RIGHT}`, 60],
  c: ["M52 49A30 30 0 1 0 52 91", 54],
  d: [`M60 0V100${LEFT}`, 60],
  e: ["M1 71H60A30 30 0 1 0 51 92", 60],
  g: [`${LEFT}M60 40V104C60 122 48 131 31 131C20 131 11 128 5 121`, 60],
  h: [`M0 0V100${ARCH}`, 54],
  i: ["M0 40V100M0 16V16.4", 0],
  k: ["M0 0V100M46 40L3 77M17 65L49 100", 49],
  l: ["M0 0V100", 0],
  m: ["M0 40V100M0 66C0 50 10 40 23 40S46 50 46 66V100M46 66C46 50 56 40 69 40S92 50 92 66V100", 92],
  n: [`M0 40V100${ARCH}`, 54],
  o: [LEFT, 60],
  p: [`M0 40V131${RIGHT}`, 60],
  r: ["M0 40V100M0 67C0 50 11 40 30 41", 30],
  s: ["M45 51C41 44 34 40 24 40C11 40 2 46 2 55C2 76 47 63 47 84C47 94 37 100 24 100C13 100 4 96 0 88", 47],
  t: ["M12 12V82C12 95 19 101 34 99M0 40H32", 34],
  u: ["M0 40V72C0 90 12 100 27 100S54 90 54 72M54 40V100", 54],
  w: ["M0 40L21 100L42 46L63 100L84 40", 84],
  y: ["M0 40L30 98M59 40L25 119C19 133 12 132 3 131", 59],
  "0": ["M30 0C49 0 60 20 60 50S49 100 30 100S0 80 0 50S11 0 30 0Z", 60],
  "1": ["M8 19L33 0V100", 44],
  "2": ["M3 28C3 10 14 0 30 0C47 0 57 11 57 27C57 50 9 70 2 100H59", 60],
  "3": ["M5 16C10 5 19 0 30 0C46 0 55 10 55 24C55 39 44 47 27 47C46 47 59 57 59 73C59 90 46 100 29 100C14 100 5 92 1 80", 60],
  "4": ["M45 100V0L0 70H63", 63],
  "5": ["M54 0H12L7 44C13 38 21 35 30 35C48 35 59 49 59 67C59 87 46 100 28 100C14 100 5 93 0 81", 60],
  "6": ["M49 3C21 15 1 40 1 68C1 88 13 100 30 100S59 87 59 69S47 40 30 40S3 51 1 66", 60],
  "7": ["M1 0H58C38 30 25 62 21 100", 58],
  "8": ["M30 47C15 47 6 37 6 24S15 0 30 0S54 10 54 24S45 47 30 47C13 47 1 58 1 74S13 100 30 100S59 90 59 74S47 47 30 47Z", 60],
  "9": ["M11 97C39 85 59 60 59 32C59 12 47 0 30 0S1 13 1 31S13 60 30 60S57 49 59 34", 60],
  ".": ["M0 99.6V100", 0],
  "+": ["M0 55H44M22 33V77", 44],
  "×": ["M0 36L40 76M40 36L0 76", 40],
};

/** From one letter to the next, less beside a point, and between two words. */
const GAP = 30, POINT = 21, SPACE = 34;
/** The highest and the lowest point of any letter. */
export const TOP = 0, BOTTOM = 131;

export interface Letter {
  readonly sign: string;
  readonly path: string;
  /** Where it begins, seen from the first one. */
  readonly x: number;
  readonly width: number;
}

/** Puts a line of text. Signs that it does not know are left out. `gap` is more room for a thick skin. */
export function setLine(text: string, gap = 0): { readonly letters: readonly Letter[]; readonly width: number } {
  const letters: Letter[] = [], signs = [...text.toLowerCase()];
  let x = 0, room = 0;
  signs.forEach((sign, i) => {
    const glyph = GLYPHS[sign];
    if (glyph) {
      letters.push({ sign, path: glyph[0], x, width: glyph[1] });
      room = (sign === "." || signs[i + 1] === "." ? POINT : GAP) + gap;
      x += glyph[1] + room;
    } else if (sign === " ") x += SPACE + gap;
  });
  return { letters, width: Math.max(0, x - room) };
}
