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
