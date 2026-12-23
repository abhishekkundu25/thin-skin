# The page

`src/thin/page` is everything around the jelly. It only listens to the events of `src/thin/contract.ts`. `src/thin/main.ts` joins it to bench, rules, picture and sound.

| File | What |
|---|---|
| `flow.ts` | Where the game is between two runs, with its times. No page, no clock, tested |
| `hud.ts`, `tag.ts`, `pot.ts`, `digits.ts` | What one sees in play: score, the number at the thin place, the pot with what multiplies the next cut |
| `photo.ts` | The loupe with the thinnest skin of a run, and the picture of it that can be sent |
| `letters.ts`, `tubes.ts` | Our own letters, and how they are a thread of honey in a skin of jelly |
| `places.ts` | Where things stand in a tall, a low and a wide picture. No page, tested |
| `words.ts` | What is written, and how much of it. No page, tested |
| `beads.ts` | How far it is to the next gift |
| `panel.ts`, `settings.ts` | Pause and settings, which are one panel |
| `phone.ts` | No zoom, no going back, and what the hand feels |
| `loading.ts` | The ball in `index.html` that fills with honey |

## Its face
Letters and numbers are threads of honey in a skin of jelly. **The skin of the big number is as thick as the one that was cut** (`skinOf`): 4 mm stands in a fat tube, 0.2 mm is a bare hair that glows. So one sees what a cut was worth before one has read it, and the name says what it means: "thin" has hardly any skin, "skin" a lot. Red honey is what went wrong, dull glass what is still too much.

A hair leads from the number to the place that was measured, as on a jeweller's drawing. The number never covers the jelly, the score or the pot (`fitted`, tested for five shapes on six screens). It goes when the blade comes again.

The pot is a pill of dark glass as long as nothing can be kept, and says what to do. When something can be kept it is full of honey and says how much. What a cut brings flies from its number into the pot, what is kept is drawn up to the score as a thread, and what is lost falls out.

## A run
The title is a jelly that hangs there, and the first cut starts the run. There is no other start button. After a burst (`TIMES` in `flow.ts`):

- 0 s: "0.42 mm into the honey" stands above it, and the pot falls out of its pill. Time nearly stands still for 0.3 s and then goes on slowly.
- 0.25 s: from now on one touch anywhere brings the next jelly. It can be cut 0.38 s later. The hand that has just cut does not count as a touch before that.
- 0.9 s: score, how far from the best, how to do it better, what was spilled. The loupe with the thinnest skin of the run comes in beside it.
- 2.7 s: the next jelly comes by itself. The words stay until it is cut.

So one goes on with one touch and a swipe, or with a swipe alone.

**Keeping** works by the pot, by a tap on the jelly and by the space bar.

## Every text, and when it comes
The rule: **each text says what to do next, or how much was missing. None only judges, and none needs to know what a goal is.** There is one big number for a cut, with one short sentence around it. While that is there the button is quiet, so that no two texts compete. Texts stand beside the jelly and never on it.

Somebody new (fewer than three runs) reads whole sentences. Later a word is enough. When the same thing goes wrong twice in a row, the sentences come back (`Help` in `words.ts`).

| When | New | Later |
|---|---|---|
| Title | "Shave off jelly, spare the honey", and below the jelly "Swipe off a slice", with a mouse "Press and drag to cut off a slice" | "Best 1 200", "Thinnest 0.50 mm" and only the light that swipes |
| The honey was cut before anything was ever kept | "Cut beside the honey, not into it" | |
| On the button, nothing to keep yet | "Cut inside the dashed line", or "Cut off a slice" where the line is outside of the jelly | "Cut inside the line" |
| On the button, something to keep | "Keep 120", which beats until it is pressed the first time | "Keep 120" |
| Beside it | "next cut ×3" | the same |
| A cut that counts | "3.3 mm, thinner pays more" (twice) | "3.3 mm" |
| One below 0.8, 0.4, 0.2 and 0.1 mm | "thin as a petal", "silk", "breath", "a ghost" | the same |
| A cut outside of the line | "cut 1.3 mm closer to the honey", with an arrow from the cut to the line, which flares up. "next cut ×3" falls off | "cut 1.3 mm closer" |
| Keep is pressed too early | The button shakes its head, its sentence lights up, and so does the line | the same |
| Below the score | "a new best if you keep it", "your thinnest if you keep it", once that is true. Then "new best", "your thinnest, 0.31 mm" | the same |
| Peeled | "peeled", "Thin all around pays ×1.5" | the same |
| The burst | "0.42 mm into the honey" | the same |
| The end | "Next time 0.42 mm farther from the honey", "Keep would have saved 640 points", "Touch to go on" | "0.42 mm farther out next time", "640 points spilled" |
| The end, how far from the best | "New best", "A new best was in the pot", "404 short of your best", "Your best is 12 000" | the same |
| The next jelly hangs there | "Cut it to play again" after 1 s | after 3 s |

A light on the line is `overlay.goal` of the stage, which `main.ts` raises for 1.5 seconds.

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
| 1280 x 800, double | 1.8 | 2.9 | 11.0 | 0 of 1522 |
| 390 x 844, triple, touch | 2.0 | 3.2 | 13.2 | 0 of 1529 |
| The same, slowed 4 times, some hours earlier | 2.7 | 4.1 | 18.7 | 5 of 1224 |

## When things go wrong
As in Jelly Slice: a file that does not come loads the page again twice and then says so, an old browser is told, a lost GPU is waited for, a second of errors offers to start again, a page that nobody touches is drawn 30 times a second after 12 seconds and not at all after two minutes, and `src/sw.js` keeps the built game for when there is no net.

## To change it
- **The name**: `NAME` in `src/thin/page/index.ts`, `index.html` and `public/manifest.webmanifest`.
- **The icons**: `node scripts/icons.mjs` lets the game draw them again.
- **By hand and by script**: `?driven` opens the game without a clock. On a dev server `flow`, `rules`, `bench`, `page` and `advance(dt)` are on `window`, so that a script can play it frame by frame.
