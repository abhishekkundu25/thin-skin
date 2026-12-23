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

## What one sees is what counts
The blade cuts in the plane through the eye and its line. So what counts is the outline of the honey as lines of sight meet it, as if jelly did not bend light. `node scripts/bench-sight.mjs` measures how far the honey as drawn is from there, on the bench as it is played: for 60 directions of a swipe it compares the outline of the pixels that the shader takes for honey with the line at which a cut turns from a shave into a burst.

| Millimetres, 95% of all lines / the worst | A jelly that hangs still | One that still wobbles |
|---|---|---|
| The renderer of Jelly Slice, which bends the honey as well: it looks 3 mm larger than it is, up to 10 | 5.4 / 9.8 | 5.8 / 7.5 |
| Straight lines of sight, on which places at rest go straight from the near face to the far one | 0.07 / 0.2 | 1.0 / 2.5 |
| The same with `Interior`, worked out without a GPU | 0.02 / 0.11 | 0.05 / 0.17 |

A pixel is 0.06 mm there. Cuts leave less of a wobble than coming in does, so after them the second row is at 0.1 / 0.2.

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
