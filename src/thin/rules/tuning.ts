/** Every number of the rules. docs/rules.md says why they are so, and `node src/thin/rules/tune.ts` what they do. */

/** Millimetres are easy to hit where the picture is large. On a phone lines are farther out by this much, and pay as much more. */
export const GRIP = { most: 1.85, metre: 89 } as const;

export const TUNING = {
  /** Points for a skin of one millimetre. They double when the skin halves, down to the thinnest that pays more. */
  worth: 50, thinnest: 0.05,
  /** Every cut brings the line nearer to the honey: to this part of what it was. */
  closer: 0.8,
  /** The line of a new jelly in millimetres: of the first, where it goes to, and after how many it has gone two thirds of the way. */
  need: { first: 5, last: 1, over: 9 },
  /** Jellies come in sets. How much farther out the line is than it would be, for each of a set. */
  set: [1, 0.96, 0.92, 0.88, 1.25] as readonly number[],
  /** Peeled when so much of the honey is under a skin that is hardly there. */
  peeled: 0.6,
  /** What a peeled jelly pays: so many times its pot. */
  prize: 2,
  /** A cut into a jelly that still moves pays so much more. */
  moving: 0.5,
};
export type Tuning = typeof TUNING;

/** Seconds: from a jelly that was kept to the next, and from a burst that costs nothing to the next try. */
export const NEXT = 0.12, AGAIN = 1.1;

/** Names for a skin, from this many millimetres down. Each is half as thick as the one before. */
export const NAMES = [
  { below: 0.1, name: "Ghost" },
  { below: 0.2, name: "Breath" },
  { below: 0.4, name: "Silk" },
  { below: 0.8, name: "Petal" },
] as const;
