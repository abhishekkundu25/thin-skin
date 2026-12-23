# The page

`src/thin/page` is everything around the jelly. It only listens to the events of `src/thin/contract.ts`. `src/thin/main.ts` joins it to bench, rules, picture and sound.

| File | What |
|---|---|
| `flow.ts` | Where the game is between two runs, with its times. No page, no clock, tested |
| `hud.ts`, `tag.ts`, `pot.ts`, `digits.ts` | What one sees in play: score, the number at the thin place, the pot with what multiplies the next cut |
| `photo.ts` | The loupe with the thinnest skin of a run, and the picture of it that can be sent |
| `letters.ts`, `tubes.ts` | Our own letters, and how they are a thread of honey in a skin of jelly |
| `places.ts` | Where things stand in a tall, a low and a wide picture. No page, tested |
| `words.ts` | What is written. No page, tested |
| `panel.ts`, `settings.ts` | Pause and settings, which are one panel |
| `phone.ts` | No zoom, no going back, and what the hand feels |
| `loading.ts` | The ball in `index.html` that fills with honey |

## Its face
Letters and numbers are threads of honey in a skin of jelly. **The skin of the big number is as thick as the one that was cut** (`skinOf`): 4 mm stands in a fat tube, 0.2 mm is a bare hair that glows. So one sees what a cut was worth before one has read it, and the name says what it means: "thin" has hardly any skin, "skin" a lot. Red honey is what went wrong, dull glass what was too thick.

A hair leads from the number to the place that was measured, as on a jeweller's drawing. The number never covers the jelly, the score or the pot (`standOf`, tested for five shapes on six screens). It goes when the blade comes again.

The pot is a pill of dark glass as long as nothing can be kept, and says how thin a cut has to be. When something can be kept it is full of honey and says how much. What a cut brings flies from its number into the pot, and what is kept is drawn up to the score as a thread.

## A run
The title is a jelly that hangs there, and the first cut starts the run. There is no other start button. After a burst (`TIMES` in `flow.ts`):

- 0 s: "0.42 mm too deep" stands above it. Time nearly stands still for 0.3 s and then goes on slowly.
- 0.25 s: from now on one touch anywhere brings the next jelly. It can be cut 0.38 s later. The hand that has just cut does not count as a touch before that.
- 0.9 s: score, how far from the best, how deep, how much was spilled. The loupe with the thinnest skin of the run comes in beside it.
- 2.7 s: the next jelly comes by itself. The words stay until it is cut.

So one goes on with one touch and a swipe, or with a swipe alone.

**Keeping** works by the pot, by a tap on the jelly and by the space bar. When there is nothing to keep, the pot shakes its head, and `sound.button(false)` is heard.

**Somebody new** sees a light that swipes along the jelly, and "Swipe". If they cut straight through, that costs nothing, and they read "not the honey". After the first slice the pot calls until it is pressed. That is all that is ever explained.

## In every frame
```ts
const happened = stand.step(real), { commands, events } = rules.step(real, happened);
for (const command of commands) bench.do(command);
picture.hear(all, real); stand.draw(real, gap);   // all = happened, then events
page.look(real);                                  // the loupe copies the picture before it is gone
sound.hear(all, real); page.hear(all);
```

While somebody plays only transforms and opacities change. Digits are strips that move. The number of a cut is drawn once on a small canvas.

Measured in the built game with real pointer events at 60 pictures in a second (Chrome on an M6, three others at work), milliseconds of script in a frame:

| | Mean | p95 | Worst | Frames over 16.7 ms |
|---|---|---|---|---|
| 1280 x 800, double | 1.4 | 3.2 | 12.0 | 0 of 1870 |
| 390 x 844, triple, touch | 1.2 | 3.0 | 10.9 | 0 of 1595 |
| The same, slowed 4 times | 2.7 | 4.1 | 18.7 | 5 of 1224 |

## When things go wrong
As in Jelly Slice: a file that does not come loads the page again twice and then says so, an old browser is told, a lost GPU is waited for, a second of errors offers to start again, a page that nobody touches is drawn 30 times a second after 12 seconds and not at all after two minutes, and `src/sw.js` keeps the built game for when there is no net.

## To change it
- **The name**: `NAME` in `src/thin/page/index.ts`, `index.html` and `public/manifest.webmanifest`.
- **The icons**: `node scripts/icons.mjs` lets the game draw them again.
- **By hand and by script**: `?driven` opens the game without a clock. On a dev server `flow`, `rules`, `bench`, `page` and `advance(dt)` are on `window`, so that a script can play it frame by frame.
