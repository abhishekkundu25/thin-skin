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

Two rulers measure it, in millimetres of the game. A jelly is about 50 mm wide, and a pixel is 0.056 mm there.

| | Middle | 95% | Worst |
|---|---|---|---|
| `scripts/bench-sight.mjs`: pixels taken for honey, against where a cut turns from a shave into a burst. On the bench while the jelly turns, leans, swings and wobbles, whole and cut, 42900 lines | 0.028 | 0.056 | 0.32 |
| The same with the renderer of Jelly Slice | | 5.4 | 9.8 |
| `scripts/outline.mjs`: the edge in the finished picture, where the light and colour of the honey change most. 13 moulds, whole and with six cuts, 16 poses, 48 directions, 19968 places. 88% are within 0.1 mm and 97% within 0.2 | 0.019 | 0.12 | 0.95 |

What is left in the last row are mostly places where that ruler finds something sharper than the honey within a millimetre, such as a bubble or an edge behind it.

**Nothing in the plane of the blade moves by itself.** The eye that drifts, shakes and comes nearer moves only what is behind the jelly.

## Thin glows
`shineOf` in `jelly.frag.glsl` turns millimetres of skin into light: deep amber from about 5 mm on, gold at 1, white hot at 0.1, more with every halving. Behind a cut, `grip` makes it hotter where nobody can cut as finely, but not wider. The honey itself is kept deep, so that there is room above it. The light is used in three places:

- on every face, for the skin behind it there, which `faces.frag.glsl` finds from the formula of the pocket with full precision
- on the far side, seen through everything
- from the side, where a cut shows no face. A line of sight that goes by the honey knows how far that is, and how far it is from there to the nearest cut. The sum is the skin. The cuts are found in the mesh (`faces.ts`)

The gap between the honey and a cut stays dark, or 0.4 mm would look like nothing.

## The line of the goal
A cut counts when it gets inside of a line around the honey (`need`). For straight cuts that is the outline of the honey as the eye has it, moved outwards by `need`: `goal.ts` finds it for every picture, as the farthest of all places of the honey with the skin on top of each, so that it never folds where two parts of the honey at different depths take turns. It is dashed and cool so that nobody takes it for honey, and gold for a moment when it was met. `overlay.whole` says how much of it there is beside the jelly, where one learns that it is a ring around the honey. It is never drawn on a slice that flies by.

## The blade
`overlay.ts` draws over the finished picture at the full size of the screen: the way of the finger as a hair of light, and the straight cut as `bench.aim` tells it, bright where the blade has been and dotted to where it will come out and a little beyond, so that it shows on both sides of a thumb. The finger is in the picture of the frame in which it moved.

## Flavours
Any flavour of `flavours.ts` can be hung up. `clear.ts` thins it so far that one sees the honey through it. Made for this game are `glass`, `rose`, `mint`, `lilac`, `sea` and `smoke`. What is cool sets honey off best.

## Moments
Everything that answers to an event is in `src/thin/picture/index.ts`, and its numbers are in `feel.ts`.

- **A cut**: the line flashes, a glint runs along the fresh edge, and light runs over the face, on the jelly as on the slice. The goal shines gold if it was met.
- **Under a millimetre** (times `grip`): the room goes back for half a second, a star opens at the thin place, larger the thinner it is, and a glint goes around the rim of the face.
- **`dare`**: the lamp draws in and gets redder, and a heart beats in the light behind the jelly. The jelly itself hardly takes part, and while a finger is down only a quarter of the beat is left.
- **Kept**: a star, gold dust that goes up after it, the lamp swells. **Peeled**: the honey lights the whole room, and the light stands still for 0.45 seconds.
- **A record**: gold dust comes down. `picture.celebrate()` is for the end of a run that is a new best: the lamp comes half way back, a flood of gold light goes over the room, and larger gold falls.
- **Burst**: the light goes out with the honey. It floods the room for 0.3 seconds, honey that runs out glows by itself, and then the lamp is dark until `run` or `goal` tells of the next one.

Times are real seconds, but dust and drops follow the time of the bench and hang still when it does.

## A frame
1. **Faces**: front and back of what a line of sight meets first, then the same for what lies behind that at half the size. Slices always count as behind the jelly that holds the honey, so that they never hide it, wherever they tumble.
2. **The room** at an eighth of the size, since nothing in it is sharp, and over it dust and jewels.
3. **Jelly**, only in the part of the picture where there is some.
4. **Bloom**, one pass that smooths edges and enlarges, and the overlay at full size.

`DETAILS` in `stage.ts` has five steps for slow machines. They take away resolution and bubbles, never the edge of the honey, the glow, the goal or the blade. The simple jelly (`PLAIN`), which slow compilers begin with, has all of these as well.

## What it costs
`scripts/picture-load.mjs` plays by itself, paced at 60 in a second, on an M6 with other programs at work. Milliseconds of script, mean / 95% / worst, 721 frames each, none of them late:

| | The picture | With the bench |
|---|---|---|
| 1280 x 800, double | 1.1 / 2.4 / 7.9 | 2.7 / 5.2 / 16.6 |
| 390 x 844, triple | 0.6 / 1.1 / 3.6 | 1.2 / 2.3 / 8.9 |
| 390 x 844, triple, processor four times slower | 1.1 / 2.0 / 6.1 | 2.3 / 3.5 / 15.1 |

The GPU at full clock, one cut jelly with honey, least of nine batches of 24 pictures, against the renderer of Jelly Slice with the same jelly:

| | 1280 x 800, double | before | 390 x 844, triple | before |
|---|---|---|---|---|
| Best | 1.5 ms | 1.6 ms | 0.6 ms | 0.6 ms |
| Middle | 0.8 ms | 0.8 ms | 0.4 ms | 0.3 ms |
| Fastest | 0.5 ms | 0.5 ms | 0.3 ms | 0.4 ms |

## Look at it
`node scripts/picture.mjs play.mjs` opens `picture.html` in a headless browser. Its script gets a jelly that hangs still in any pose with any cuts, without physics (`src/thin/picture/still.ts`), or with `--bench` the real bench, frame by frame.
