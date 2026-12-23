# The bench

`src/thin/bench` hangs a jelly up, shaves it, measures the skin and bursts it. `JellyBench` implements `Bench` of `src/thin/contract.ts`. It works on the engine of Jelly Slice (`docs/engine/`). `openBench` puts it on a canvas and lets one finger at a time hold the blade.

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

## Play a script without a window
`node scripts/bench.mjs play.mjs --shots 10-90/5 --sheet name` plays a script in a headless browser, frame by frame, puts the pictures of these frames in one, and prints the events. Without `--sheet` each picture is a file of its own. The script exports a function of `half`:

```js
export default (half) => ({
  frames: 90,
  at: (frame) => ({
    0: { commands: [{ kind: "hang", order: { id: 1, mould: "dome", flavour: "lime", liquid: "honey", size: 2.6, turn: 0.1, lean: 0, swing: 0, beat: 0.3 } }] },
    50: { strokes: [["start", { x: 2.2, y: 4 }], ["move", { x: 2.2, y: -4 }], ["end", { x: 2.2, y: -4 }]] },
  })[frame],
});
```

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

A stroke that begins or ends inside counts when the blade has gone through half of the jelly there, and when it was fast as the finger was lifted. So one can stop in the jelly and lift the finger, and nothing is cut. Slower than `SLOWEST` a finger only strokes. A stroke that cuts nothing is told as `past`, once.

`bench.aim` is that same line for the way so far, for the picture.

## The skin
`skin` is the way from the face of the cut to the honey, in the jelly as it is bent at that moment, which is how it is drawn. The honey is a formula (`geometry/core.ts`), of which `honey.ts` knows some two thousand points. The nearest of them is only where a search on the formula begins. Against brute force it is right to 0.01 mm, wild or calm (`tests/bench.test.ts`), and to that of the same jelly when it has come to rest it differs by 0.007 mm (50%) and 0.03 mm (95%).

- The cutter used to move a plane by up to half a millimetre when it could not close the face, and told nobody. Now that is five hundredths at most, and counted.
- Where an earlier cut has taken the jelly away, a plane can pass the honey nearer than its face does. What is told is the face.
- `before` is how much jelly was there, straight out from the same place. It is never less than `skin`, and the same when a cut has taken nothing off the thin place.
- `thinnest` is the least of all that was told, and of the walls of the mould. `bare` counts the points of the honey by the area each stands for.
- A slice below 0.3 mm on average is none, and the stroke is told as `past`.

## What one sees is what counts
The blade cuts in the plane through the eye and its line. So what counts is the outline of the honey as lines of sight meet it, as if jelly did not bend light. `node scripts/bench-sight.mjs` measures how far the honey as drawn is from there, on the bench as it is played: for 60 directions of a swipe it compares the outline of the pixels that the shader takes for honey with the line at which a cut turns from a shave into a burst.

| Millimetres, 95% of all lines / the worst | A jelly that hangs still | One that still wobbles |
|---|---|---|
| The renderer of Jelly Slice, which bends the honey as well: it looks 3 mm larger than it is, up to 10 | 5.4 / 9.8 | 5.8 / 7.5 |
| Straight lines of sight, on which places at rest go straight from the near face to the far one | 0.07 / 0.2 | 1.0 / 2.5 |
| The same with `Interior` below, which is how it is drawn now | 0.06 / 0.1 | 0.06 / 0.1 |

A pixel is 0.06 mm there. Only where a part of the honey hides behind another part of a jelly (duck, ring, bear) single directions are off by up to 0.8 mm.

### For the picture: `Interior`
A jelly that wobbles is also bent inside. Whoever goes straight from the place at rest of the near face to that of the far one draws the honey up to 2.5 mm beside its place in the first half second, and again after a cut, which is when a quick hand cuts. The faces do not tell what is between them.

The bench knows it, and calls `scene.setInterior(id, interior)` in every step, if the scene has that function, for the body that hangs there: `{ from, size, count, rest }` is a grid of 8 x 8 x 8 points in a box of the world around the honey, with the place at rest of each as x, y, z and a 1 (`src/thin/bench/interior.ts`). As a 3D texture of half floats with linear filtering it is one fetch, and it needs neither the faces nor the pose:

```glsl
uniform mediump sampler3D uInterior; // 8 x 8 x 8, RGBA16F, linear, clamped
uniform vec3 uInteriorFrom, uInteriorSize;
// The place at rest of a place in the world.
vec3 restOf(vec3 world) { return texture(uInterior, ((world - uInteriorFrom) / uInteriorSize * 7.0 + 0.5) / 8.0).xyz; }
```

So `coreAt(restOf(point + view * t))` in place of `coreAt(a + dir * t)`, with `t` in metres. `coreAt` gives a distance at rest, which is `size` times as large in the world. Only what hangs there needs it. Parts that fly away or have burst can go on as before.
