/**
 * Every number that makes the feel of the bench, to be tuned by hand. Lengths are metres of the bench, in which the picture
 * is about 9 high. Times are seconds of the simulation, unless it says real.
 */

/** How far away the eye is from the plane in which the blade moves and the jelly hangs. */
export const EYE = 18;

/** Of the jelly: 0 is hardly set and 1 a firm gummy, and how soon a wobble ends, 0 to 1. It is large, so it would be slow if it were as soft as one that flies. */
export const FIRMNESS = 0.5, DAMPING = 0.2;
/** The longest step of the jelly. */
export const STEP = 1 / 240;

/** The unseen thread: how hard it pulls the jelly to its place and turns it, in radians in a second, and how soon that comes to rest: 1 without going too far. */
export const HOLD = { pull: 15, rest: 0.55, turn: 13, still: 0.7 } as const;
/** How far the top of the jelly is tipped towards the eye, in radians, so that one sees how deep it is. */
export const TIP = 0.3;

/** It comes out of the dark: from so far behind, in so many seconds, and can be cut then. It turns this much faster at first. */
export const COME = { from: -34, over: 0.27, ready: 0.36, grows: 0.08, spins: 5 } as const;
/** The wobble with which it arrives: how fast its ends go apart, for each metre between them. */
export const JOY = 3.2;
/** It is whisked away upwards: out of the picture in so many seconds, with its top pulled so much harder. */
export const WHISK = { over: 0.3, stretch: 0.5 } as const;

/** The inside of a jelly that moves this fast, in metres in a second, counts as wild. */
export const WILD = 2.5;

/** Gravity for all that falls, in halves of the picture's height for a second squared. */
export const FALL = 5.5;
/** How a slice flies off: away from the cut, along with the blade as a part of its speed, away from the eye, and how fast it tumbles. */
export const SLICE = { away: 4.6, along: 0.12, back: 7, lift: 2.2, tumble: 5 } as const;
/** What a cut does to the jelly: how it is pushed back, how the blade drags it, and the same once more for what is next to the cut, fading over this depth. */
export const SHOVE = { back: 1.4, along: 0.02, ripple: 3.4, deep: 0.35 } as const;
/** No more slices than this. The oldest shrink away in `fades` seconds. */
export const SLICES = { most: 6, fades: 0.25 } as const;

/**
 * A skin of less than `from` millimetres lives: the honey pushes it out and it trembles, by so many metres in a second for a
 * second, and most of all where nothing is left. That goes so far around the place for a jelly of size 1, and beats so often in a second.
 */
export const QUIVER = { from: 2, press: 22, shake: 26, reach: 0.42, beats: [6.1, 0.9, 0.37] } as const;

/** Slower than this a finger only strokes the jelly, in metres in a real second on its way through it. */
export const SLOWEST = 1.2;
/** Real seconds over which the speed of the blade is taken. */
export const BLADE_MEMORY = 0.05;
/** The cut is made when the blade will be out of the jelly in so many real seconds, or has been in the honey for so many. */
export const SOON = 0.035, TOUCH = 0.07;
/** A cut that begins or ends inside of the jelly counts when the blade has made this part of the way through it, and is this fast when it is lifted. */
export const WITHIN = { part: 0.5, speed: 4 } as const;
/** A line can go through an ear of the jelly and on into the honey in its head. It only bursts that if the blade itself has come so near. */
export const NEAR = 0.15;
/** So far beside the jelly a tap is still on it. */
export const FINGER = 0.25;

/** Liquid in the air is only so thick as on a table, or it would stay where it is. */
export const THIN = 0.35;

/**
 * The honey was hit. The rules slow time down about four times then, so half a second here lasts for two real ones. What the
 * blade has cut off is the `lid`, which goes that much faster than a slice. The skin around the wound comes off, to a part of
 * the honey that is as deep as `deeper` says, and its halves fly to both sides. In the first `presses` seconds honey is pressed
 * out, by up to `press` metres in a second. The jelly turns its wound towards the eye and down (`shows`), hangs by its upper
 * half and `sags`, is only so `soft` and held with so much `force`, and falls after `holds` seconds.
 */
export const BURST = {
  deeper: 0.2, rough: 0.09, lid: 9, torn: { fling: 9, opens: 14, along: 9 },
  press: 20, presses: 0.03,
  shows: { y: -0.6, z: 0.85, over: 0.24 }, force: 1.6, soft: 0.6, sags: 0.6, holds: 1.2,
} as const;
