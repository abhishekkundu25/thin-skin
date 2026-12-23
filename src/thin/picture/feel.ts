/** Every number that makes how the picture answers, to be tuned by hand. Seconds are real, lengths are metres of the bench. */

/** How soon the line of the aim is there, and gone. */
export const AIM = { comes: 40, goes: 16 } as const;
/** How strongly the line of the goal shows by itself and while a finger is down, how soon it moves to where a cut has brought it, and how long it shines when it was met. */
export const GOAL = { rests: 0.62, aims: 1, moves: 7, shines: 0.55 } as const;

/** How far the eye drifts by itself, and how far the finger pulls it. Only what is behind the jelly moves. */
export const DRIFT = 0.30, PULL = 0.10, FOLLOW = 2.5;
/** How far the eye is thrown by a burst, and how soon that is over. */
export const SHAKE = { burst: 0.8, calms: 5 } as const;

/** The heart that beats while much is at stake: beats in a second at the least and at the most, and how much the lamp on the jelly and the honey follow it. */
export const HEART = { slow: 0.85, fast: 1.75, lamp: 0.05, honey: 0.45 } as const;
/** The part of the beat that is left while a finger is down, so that nothing moves while one aims. */
export const STEADY = 0.25;
/** How soon the lamp draws in, and out again. */
export const DARE = { comes: 2.2, goes: 6 } as const;

/** Under this many millimetres a cut is a very thin one, where a line is as easy to hit as with a mouse, and the picture holds its breath for so long. */
export const THIN = 1, BREATH = 0.55;
/** Light on the face of a cut: seconds in which it runs over it, and in which a glint goes once around its rim. */
export const RUN = 0.42, ROUND = 0.75;

/** The lamp after a burst: how dark it gets, how long the flood of light is held first, how soon it is dark then, and light again for the next. */
export const DARK = { lamp: 0.16, held: 0.30, falls: 3.2, comes: 9 } as const;
/** When the end of a run tells of a new best: the lamp comes half way back, a flood of light goes over the room, and so many pieces of gold come down, so much larger than dust. */
export const FEAST = { lamp: 0.6, flood: 0.42, gold: 150, size: 2.1 } as const;
/** How strong the light is that floods the room, for a burst and for a peeled jelly, how soon it is gone, and how long honey that runs out still shines. */
export const FLOOD = { power: 0.62, peeled: 0.30, fades: 2.1, molten: 0.9 } as const;
/** How long the light stands still around a jelly that is peeled. */
export const PEELED = 0.45;
/** How much brighter the lamp gets for a moment: for a jelly that is kept, one that is peeled, and a record. */
export const SWELL = { kept: 0.35, peeled: 0.45, record: 0.45, fades: 2.0 } as const;
