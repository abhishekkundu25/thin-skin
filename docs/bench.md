# The bench

`src/thin/bench` hangs a jelly up, shaves it, measures the skin and bursts it. `JellyBench` implements `Bench` of `src/thin/contract.ts`. It works on the engine of Jelly Slice (`docs/engine/`). `openBench` puts it on a canvas and lets one finger at a time hold the blade. Every number that one feels is in `feel.ts`.

```ts
const page = openBench(canvas);           // moulds, honey and shaders get ready in the background
page.onStroke = (phase, at) => {};        // the way of the finger, at once, for whoever draws its light
await page.started;
const events = page.step(dt);             // tell rules, sound and picture
page.draw(dt, gap);                       // then draw
page.bench.do(command);
page.bench.aim;                           // { from, to } of the straight cut that the blade is about to make, or null
page.halt(true);                          // the world stands still, and the blade with it
page.sharpen(false);                      // a finger only strokes
```

`page.ready` settles about 0.6 seconds after the page has opened, when the first mould is made and a cut and a burst have been rehearsed where nobody sees them. One can play before that, but then a first cut may stutter. If the browser takes the GPU away, the stage gets all bodies again when it comes back, with every cut that was made in the meantime.

## Play a script without a window
`node scripts/bench.mjs play.mjs --shots 10-90/5 --sheet name` plays a script in a headless browser, frame by frame, puts the pictures of these frames in one, and prints the events. Without `--sheet` each picture is a file of its own. The script exports a function of `half`:

```js
export default (half) => ({
  frames: 90,
  at: (frame) => ({
    0: { commands: [{ kind: "hang", order: { id: 1, mould: "dome", flavour: "lime", liquid: "honey", size: 2.6, turn: 0.1, lean: 0, swing: 0, beat: 0.3 } }] },
    50: { strokes: [["start", { x: 2.2, y: 4 }], ["move", { x: 2.2, y: -4 }], ["end", { x: 2.2, y: -4 }]] },
    70: { run: (page) => page.bench.touches({ x: 0, y: 0 }) },
  })[frame],
});
```

`run` goes over to the browser as text, so it knows only its `page`.

By hand: open `/bench.html`, in which nothing happens by itself, and use `bench.do(...)`, `page.stroke(...)`, `page.step(1 / 60)` and `page.draw(1 / 60)`. Tests need no browser: `new JellyBench(scene)` takes anything with the four functions of `Scene`, see `tests/bench.test.ts`.

## Where the cut goes, and when
The cut is a straight line in the picture, in the plane through it and the eye. Its direction is that from where the blade came into the jelly to where it goes out. But it lies where the blade **passed the honey**, not on the two ends.

Nobody swipes straight. A thumb turns around its root and goes in a bow, which on a phone is four millimetres deep. Hands made of code (bows, shaking and events as mice and fingers have them, all within 3.5 mm of the honey) say what a line makes of that, compared with how near the trail was seen to pass the honey:

| Line | Mouse: off by, 50% / 95% | Thumb: off by, 50% / 95% | Thumb: bursts though the trail went past |
|---|---|---|---|
| Straight from in to out | 0.20 / 0.42 mm | 1.01 / 2.53 mm | 24.5% |
| The straight line that fits the way best | 0.07 / 0.18 | 0.36 / 0.91 | 7.7% |
| That direction, where the blade passed the honey | 0.02 / 0.06 | 0.01 / 0.05 | 0.0% |

Around that place the way is smoothed by a parabola, which takes the shaking out. All of it is seen from the jelly, and against the honey as it was drawn at that moment, so a jelly that swings and turns is cut where the blade has met it.

**When.** The number does not change any more once the blade has passed the honey (at 80% of the way by 0.01 mm, where a line from in to out still moves by 0.4 mm with a thumb). So the cut is made when the blade will be out of the jelly within 0.035 seconds, two frames early: the gap takes as long to open, and so it opens under the tip as that leaves. A slow blade cuts when it is out. One that has been in the honey for 0.07 seconds bursts it at once, and does not wait for the other side.

A stroke that begins or ends inside counts when the blade has gone through half of the jelly there, and when it was fast as the finger was lifted. So one can stop in the jelly and lift the finger, and nothing is cut. One can also stop there to think and then go on, for as long as one likes: what counts is how fast the blade is in the end or was all the way, whichever is more. Slower than `SLOWEST` in both a finger only strokes. A stroke that cuts nothing is told as `past`, once, with `why` if it was in the jelly: `slow`, or `short` if it did not go through.

**The plane has no end.** A swipe over one ear of the bunny that points at the other takes both off. `bench.aim` is the whole line for the way so far, so the picture can show that before it happens. Only the honey is safe from it: if the line goes on into honey that the blade itself was never near (`NEAR`), nothing is cut.

## The skin
`skin` is the way from the face of the cut to the honey, in the jelly as it is bent at that moment, which is how it is drawn. The honey is a formula (`geometry/core.ts`), of which `honey.ts` knows some two thousand points. The nearest of them is only where a search on the formula begins.

`tests/bench.test.ts` compares it with brute force, wild or calm: 65 jellies of all moulds and up to three cuts in each, against honey as points half a millimetre apart and the triangles of the face. What is told is never more than 0.02 mm above that, and never more than 0.06 mm below it, which is where the nearest place lies between two of those points. A blade that goes in by 0.005 mm bursts, and one that passes 0.03 mm outside never does. When the same jelly has come to rest its skin differs from what was told by 0.007 mm (50%) and 0.03 mm (95% of 2500 cuts).

`deep` of a burst is how far the plane went into the honey. For 1179 swipes of hands made of code that is within 0.03 mm (50%) and 0.2 mm (95%) of how deep one saw the trail go in, although most of them burst before the blade is through. None of these was told as a shave.

- The cutter used to move a plane by up to 0.45 mm when it could not close the face, and told nobody. Now it says so and the bench chooses the smallest move that helps. Of 3013 cuts 7 needed one, of 0.05 mm at most, and the number that is told has it in it.
- Where an earlier cut has taken the jelly away, a plane can pass the honey nearer than its face does. What is told is the face.
- `before` is how much jelly was there, straight out from the same place. It is never less than `skin`, and the same when a cut has taken nothing off the thin place. A burst tells it as well, from where the honey was hit farthest: the rules work out from it what the same cut a little farther out would have paid.
- `bench.reach(way)` is how far the honey and the whole jelly reach in a direction of the picture at this moment. The page shows by it where one can begin to cut, whatever shape hangs there.
- `thinnest` is the least of all that was told, and of the walls of the mould. `bare` counts the points of the honey by the area each stands for.
- A slice below a quarter of a millimetre on average is none, and the stroke is told as `past`.
- The pockets of bunny and duck were two balls that did not touch. A cut between them would have been a shave through the middle, so a neck joins them now.

## What one sees is what counts
The blade cuts in the plane through the eye and its line. So what counts is the outline of the honey as lines of sight meet it, as if jelly did not bend light. `node scripts/bench-sight.mjs` measures how far the honey as drawn is from there, on the bench as it is played: for 60 directions of a swipe it compares the outline of the pixels that the shader takes for honey with the line at which a cut turns from a shave into a burst.

| Millimetres, 95% of all lines / the worst | A jelly that hangs still | One that still wobbles |
|---|---|---|
| The renderer of Jelly Slice, which bends the honey as well: it looks 3 mm larger than it is, up to 10 | 5.4 / 9.8 | 5.8 / 7.5 |
| Straight lines of sight, on which places at rest go straight from the near face to the far one | 0.07 / 0.2 | 1.0 / 2.5 |
| The same with `Interior` below, which is how it is drawn now | 0.05 / 0.2 | 0.07 / 0.3 |

Over all 13 moulds, whole and after cuts, that is 0.028 mm in the middle of 42900 lines, 0.056 at 95%, 0.086 at 99% and 0.32 at the worst. A pixel is 0.056 mm there.

| 95% / the worst, by mould | Whole | After cuts |
|---|---|---|
| dome | 0.05 / 0.10 | 0.06 / 0.27 |
| cube | 0.05 / 0.07 | 0.07 / 0.21 |
| pudding | 0.05 / 0.08 | 0.06 / 0.32 |
| egg | 0.04 / 0.05 | 0.05 / 0.16 |
| heart | 0.05 / 0.07 | 0.05 / 0.12 |
| star | 0.04 / 0.06 | 0.05 / 0.14 |
| wheel | 0.07 / 0.18 | 0.08 / 0.14 |
| wedge | 0.06 / 0.13 | 0.06 / 0.13 |
| ring | 0.08 / 0.13 | 0.06 / 0.25 |
| bear | 0.05 / 0.07 | 0.05 / 0.10 |
| bunny | 0.05 / 0.07 | 0.05 / 0.09 |
| duck | 0.06 / 0.09 | 0.06 / 0.09 |
| octopus | 0.05 / 0.06 | 0.05 / 0.11 |

### `Interior`, for the picture
A jelly that wobbles is also bent inside. Whoever goes straight from the place at rest of the near face to that of the far one draws the honey up to 2.5 mm beside its place in the first half second, and again after a cut, which is when a quick hand cuts. The faces do not tell what is between them.

The bench knows it, and calls `scene.setInterior(id, interior)` in every step, if the scene has that function, for the body that hangs there: `{ from, size, count, rest }` is a grid of 8 x 8 x 8 points in a box of the world around the honey, with the place at rest of each as x, y, z and a 1 (`src/thin/bench/interior.ts`). It takes 0.13 ms. `src/render` has it as a 3D texture with linear filtering, and so finds the place at rest of any point on a line of sight with one fetch.

## A thin skin lives
Where less than 2 mm of skin are left the honey presses it out by about a tenth of a millimetre, and it trembles by 0.03 to 0.18 mm, more the thinner it is (`quiver.ts`). That moves the jelly itself and the honey with it, so there is as much skin as was told, and one cuts what one sees. The blow of the cut is larger: the outline of the honey moves by up to half a millimetre in the first half second and by up to a quarter in the second one.

## The burst
`wreck.ts` leads it. Times are those of the simulation. The rules slow it down to a seventh for 0.3 seconds and then to a quarter, so half a second here lasts for two.

1. The lid flies off, faster than a slice, and the honey next to the cut is loose at once.
2. One frame later the skin tears off around the wound, and one more later that ring tears in two. The halves fly to the left and right as one sees it, so nothing hides the wound.
3. For 0.03 seconds honey is pressed out of the wound, fastest in its middle.
4. The jelly turns its wound to the eye and down within 0.24 seconds, from wherever it was cut. It hangs by its upper half, gets soft and long, and the rest runs out.
5. After 1.2 seconds, or when the next one is ordered, it falls.

The honey is some 2200 particles, however large the jelly is. If its thread falls behind for a second in all, there are 900 from the next jelly on. `gush` tells of honey that comes out, `splash` with a liquid of honey that has fallen out of the picture and `splash` without one of a slice that has.

## What it costs
`node scripts/bench-load.mjs` plays it, paced at 60 in a second, in 1440 by 900 at two pixels on an M6. A jelly gets four cuts in two seconds, and every third one bursts. Milliseconds of script in a frame, mean / 95% / worst. No frame was late.

| | All frames | With a cut | Honey, on its thread |
|---|---|---|---|
| Processor at its fast clock | 0.8 / 1.1 / 6.1 | 3.3 / 6.1 / 6.1 | 2.9 / 3.8 / 6.4 |
| At the slow clock that it goes over to with so little to do | 2.5 / 4.7 / 14.8 | 10.6 / 14.1 / 14.8 | 3.4 / 5.4 / 14.4 |
| Four times slower, 390 by 844 at three pixels | 2.4 / 3.6 / 15.3 | 11.2 / 15.3 / 15.3 | 2.8 / 3.5 / 8.7 |
| Jelly Slice on the same day, with many jellies in the air | 1.8 / 3.0 / 6.8 | 4.8 / 6.8 / 6.8 | 4.2 / 5.1 / 7.0 |
| Jelly Slice, four times slower | 7.4 / 13.1 / 20.2 | 12.6 / 15.1 / 20.2 | 3.5 / 6.9 / 12.9 |

In the slowed rows the thread of the honey waits after each piece of work, so it needs four times what is written there. It still keeps up: in 95% of the frames the honey is no more than one frame older than the jelly.

The last row that the script prints is always the same piece of work. It takes 0.12 ms at the fast clock and two to three times as long at the slow one, so compare two runs only when that is alike. `--profile --heavy 6` lists what takes the time in long frames.

## What is weak
- A cut costs a phone most of a frame. If that ever shows, a coarser mesh (`SPACING` in `moulds.ts`) is the first thing to try.
- Honey that is pressed out breaks into many drops at full pace. The burst is made for slow motion.
- In a burst loose honey also finds its way through walls that are very thin. It looks like a tear and is none.
- All hands so far were made of code. How it feels under a real thumb nobody has tried.
