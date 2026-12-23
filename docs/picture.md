# The picture

`src/render` draws jelly and honey before a lamp at night, and `src/thin/picture` turns what happens in the game into light.

```ts
const page = openBench(canvas);                             // makes the stage, src/render/stage.ts
const picture = createPicture(page.stage, page.bench);      // src/thin/picture, a Listener of the contract
page.onStroke = picture.stroke;                             // the finger, at once
picture.still = isMotionReduced;                            // no drifting, shaking or beating
picture.grip = gripOf(pixels, isFinger);                    // skin that is worth as much shows as hot on every screen
// In every frame:
const events = page.step(dt), { commands, events: told } = rules.step(dt, events);
picture.hear([...events, ...told], dt);                     // also with an empty list, since it goes on by dt
page.draw(dt, gap);
```

`page.stage.change()` goes over to the full jelly where the simple one was shown first. Call it when nobody plays.

## What one sees is what counts
The hand cuts along lines of sight, in the plane through the eye and its line. So everything that has a place in the jelly is drawn just there, as if jelly did not bend light: the honey, the far faces, the edges between them. Only what has no place that matters is bent. The lamp and the room are looked up in the directions in which light would leave the jelly, which looks like glass all the same.

Whether a line of sight meets the honey is worked out from the formula of the pocket (`geometry/core.ts`) for every pixel. No mesh stands for the honey. Its edge is a bright hair just inside and a dark one just outside, so it shows on whatever is behind it, and where the two meet a cut begins to touch the honey.

A jelly that wobbles is bent inside as well. The bench says how (`setInterior`, a grid of places at rest), and lines of sight as well as the line of the goal follow that. Everything that does not hang there goes straight from its near face to its far one.

Two rulers measure it, in millimetres of the game. A jelly is about 50 mm wide.

| | Middle | 95% | Worst |
|---|---|---|---|
| `scripts/bench-sight.mjs`: pixels taken for honey, against where a cut turns from a shave into a burst. On the bench while the jelly turns, leans, swings and wobbles, whole and cut, 42900 lines | 0.035 | 0.059 | 0.76 |
| The same with the renderer of Jelly Slice | | 5.4 | 9.8 |
| `scripts/outline.mjs`: the edge in the finished picture, where the light and colour of the honey change most. 13 moulds, whole and with six cuts, 16 poses, 48 directions, 19968 places | 0.015 | 0.30 | 0.95 |

A pixel is 0.056 mm there. What is left in the last row are mostly places where that ruler finds something sharper than the honey within a millimetre, such as a bubble or an edge behind it.

**Nothing in the plane of the blade moves by itself.** The eye that drifts, shakes and comes nearer moves only what is behind the jelly.

## Thin glows
`shineOf` in `jelly.frag.glsl` turns millimetres of skin into light: deep amber from about 5 mm on, gold at 1, white hot at 0.1, more with every halving. It is used in three places:

- on every face, for the skin behind it there, which `faces.frag.glsl` finds from the formula of the pocket with full precision
- on the far side, seen through everything
- from the side, where a cut shows no face. A line of sight that goes by the honey knows how far that is, and how far it is from there to the nearest cut. The sum is the skin. The cuts are found in the mesh (`faces.ts`)

The gap between the honey and a cut stays dark, or 0.4 mm would look like nothing.

## The line of the goal
A cut counts when it gets inside of a line around the honey (`need`). For straight cuts that is the outline of the honey as the eye has it, moved outwards by `need`: `goal.ts` finds it for every picture. It is dashed and cool so that nobody takes it for honey, only drawn where there is jelly, and gold for a moment when it was met.

## The blade
`overlay.ts` draws over the finished picture at the full size of the screen: the way of the finger as a hair of light, and the straight cut as `bench.aim` tells it, bright where the blade has been and dotted to where it will come out and a little beyond, so that it shows on both sides of a thumb. The finger is in the picture of the frame in which it moved.

## Flavours
Any flavour of `flavours.ts` can be hung up. `clear.ts` thins it so far that one sees the honey through it. Made for this game are `glass`, `rose`, `mint`, `lilac`, `sea` and `smoke`. What is cool sets honey off best.

## Look at it
`node scripts/picture.mjs play.mjs` opens `picture.html` in a headless browser. Its script gets a jelly that hangs still in any pose with any cuts, without physics (`src/thin/picture/still.ts`), or with `--bench` the real bench, frame by frame.
