/** Every number of the rules. docs/rules.md says why they are so, and `node src/thin/rules/tune.ts` what they do. */

/**
 * What a millimetre is for a hand depends on how large the picture is, and a finger is not as fine as a mouse. So lines are
 * farther out where they are harder to hit, and pay as much more: by one for a mouse and so many pixels in a metre of the
 * bench, and by `finger` more for a finger.
 */
export const GRIP = { metre: 89, finger: 1.45, least: 0.6, most: 3 } as const;

export const TUNING = {
  /** Points for a skin of one millimetre. They double when the skin halves, until it is hardly more than `least`. */
  worth: 50, least: 0.08,
  /** But a cut that counts never pays less than this, times what multiplies it. */
  floor: 10,
  /**
   * Every cut that counts brings the line nearer to the honey: to this part of what it was. One that was too thick leaves it
   * where it is, so that a jelly can always be won, but begins the row again: it is ×1 then.
   */
  closer: 0.75,
  /** The line of a new jelly in millimetres: of the first, and where it has come to at full heat. After that it hardly moves. */
  line: { first: 4.4, hot: 1, last: 0.7 },
  /** The heat of a run rises with every cut, much more with one that was too thick, and with every jelly that is kept. It is full at `full`. */
  heat: { cut: 1, rough: 10, keep: 2, full: 150 },
  /** Jellies come in sets. How much farther out the line is than it would be, for each of a set. The last one is a gift: it hangs still, and its first cut counts double. */
  set: [1, 0.94, 1.25] as readonly number[],
  /**
   * Peeled when so much of the honey is under a skin that is hardly there. About seven good cuts do it. Where lines are farther
   * out the same cuts bare less, so it is less by `wide` for each step of the grip. `evenly` makes a ring of it that grows by
   * about as much with each cut, though the late ones bare much more than the first.
   */
  peeled: 0.64, wide: 0.14, evenly: 0.6,
  /** What a peeled jelly pays: so many times its pot. */
  prize: 1.5,
  /** A cut into a jelly that still moves pays so much more. */
  moving: 0.5,
};
export type Tuning = typeof TUNING;

/**
 * How a jelly moves, see `Order`: at first, when it begins to do more of that, which one has to see at once, and at the most. Only
 * swinging asks something else of the hand, so that comes first: most pockets look the same from all sides.
 */
export const MOVES = { swing: [0, 0.2, 0.7], turn: [0.07, 0.1, 0.2], lean: [0, 0.16, 0.45], beat: [0.22, 0.26, 0.38] } as const;

/** How much farther out the line is on the first jellies that somebody ever sees. On the first one every slice counts. */
export const LESSON = [5, 1.6] as const;

/**
 * Seconds: from a jelly that leaves to the next, for which a peeled one still hangs there to be looked at, and from a burst
 * that costs nothing to the next try, which is later if something was in the pot, because one has to read what that means.
 */
export const NEXT = 0.12, ADMIRED = 0.8, AGAIN = { empty: 1.1, lost: 2 } as const;

/** How fast time runs in a burst: nearly not at first, for so many real seconds, and then as slowly as thick honey. */
export const BURST = { held: 0.14, seconds: 0.3, then: 0.26 } as const;

/**
 * After a burst it is told what the same cut just beside the honey would have paid. It would have left as much skin as the blade
 * was too deep, but at least and at most so many millimetres for each step of the grip: a cut that this hand can make.
 */
export const BESIDE = { least: 0.08, most: 0.25 } as const;

/** What a skin is called, from this many millimetres down. Each is half as thick as the one before. */
export const NAMES = [
  { below: 0.1, name: "thin as a ghost" },
  { below: 0.2, name: "thin as breath" },
  { below: 0.4, name: "thin as silk" },
  { below: 0.8, name: "thin as a petal" },
] as const;
