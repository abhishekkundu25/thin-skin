# The page

`src/thin/page` is everything around the jelly. It only listens to the events of `src/thin/contract.ts`. `src/thin/main.ts` joins it to bench, rules, picture and sound.

| File | What |
|---|---|
| `flow.ts` | Where the game is between two runs, with its times. No page, no clock, tested |
| `hud.ts`, `tag.ts`, `pot.ts`, `digits.ts` | What one sees in play: score, the number at the thin place, the pot with its ring and what multiplies the next cut |
| `words.ts` | What is written, and how much of it. No page, tested |
| `places.ts` | Where things stand in a tall, a low and a wide picture, so that nothing lies on anything else. No page, tested |
| `shelf.ts`, `outlines.ts` | All shapes and what one has done with each. `node scripts/outlines.mjs` makes the outlines from the moulds |
| `photo.ts` | The loupe with the thinnest skin of a run or of a shape, and the card that can be sent |
| `chip.ts` | The way into the run of the day, and out of it |
| `letters.ts`, `tubes.ts` | Our own letters, and how they are a thread of honey in a skin of jelly |
| `beads.ts` | How far it is to the next gift |
| `panel.ts`, `settings.ts` | Pause and settings, which are one panel |
| `phone.ts` | No zoom, no going back, and what the hand feels |
| `loading.ts` | The ball in `index.html` that fills with honey |

## Its face
Letters and numbers are threads of honey in a skin of jelly. **The skin of the big number is as thick as the one that was cut** (`skinOf`): 4 mm stands in a fat tube, 0.2 mm is a bare hair that glows. So one sees what a cut was worth before one has read it, and the name says what it means: "thin" has hardly any skin, "skin" a lot. Red honey is what went wrong, dull glass what is still too much.

A hair leads from the number to the place that was measured, as on a jeweller's drawing. What the cut has brought stands next to it, wherever it lies on nothing (`nextTo`). Neither ever covers the honey, the score or the pot (tested for five shapes on seven screens). They go when the blade comes again.

The pot is a pill of dark glass as long as nothing can be kept, and says what to do. When something can be kept it is full of honey and says how much. What a cut brings flies from its number into the pot, what is kept is drawn up to the score as a thread, and what is lost falls out.

**The ring around the pot** closes the more of the honey is under a thin skin. It begins below, goes up on both sides, and closes above. When it is closed the jelly is peeled.

**The dashed line** goes on beside the jelly, half as strong for who is new and faintly for everybody else, so that it reads as a ring around the honey and not as "cut here" across two ears.

**The shelf** stands on the title and after each run. A shape is faint until one of it was kept, has honey in it when it was, and is gold when it was peeled. What is new jumps. A press shows its thinnest skin through the loupe. These pictures are JPEGs of about 15 kilobytes in the storage of the browser.

## A run
The title is a jelly that hangs there, and the first cut starts the run. There is no other start button. After a burst (`TIMES` in `flow.ts`):

- 0 s: "0.42 mm into the honey" stands above it, and the pot falls out of its pill. Time nearly stands still for 0.3 s and then goes on slowly.
- 0.25 s: from now on one touch anywhere brings the next jelly. It can be cut 0.38 s later. The hand that has just cut does not count as a touch before that.
- 0.9 s: score, the nearest goal, and what the last cut would have paid a little farther out. A new best runs up to the old one first, and at 1.44 s, just as the bells of the sound do, it passes that: the room turns golden and gold comes down for a second and a half. The loupe and the shelf come in.
- 2.7 s: the next jelly comes by itself. The words stay until it is cut.

So one goes on with one touch and a swipe, or with a swipe alone.

**Keeping** works by the pot and by the space bar, which the pot says to who has a mouse. A tap on the jelly keeps nothing, because to touch, think again and lift is the same gesture. It lets the pot beat.

**The run of the day** begins with the chip in the corner, or with an address that ends in `#2026-12-24`. The card that "Send" makes has the date, the points, the thinnest skin, and the row of jellies one got through, the last of them in red. Where a browser cannot share it is saved, and the address is copied.

## Every text, and when it comes
The rules: **each text says what to do next, or how much was missing. None only judges, and none needs to know what a goal is. There are never more than two sentences at once, and nothing stands on the honey.** While a number says something the button is quiet.

Somebody new (fewer than three runs) reads whole sentences. Later a word is enough. When the same thing goes wrong twice in a row, the sentences come back (`Help` in `words.ts`).

| When | New | Later |
|---|---|---|
| Title | "Shave off jelly, spare the honey", and below the jelly "Swipe off a slice", with a mouse "Press and drag to cut off a slice" | "Best 1 200", "Thinnest 0.50 mm" if the loupe does not say it, but never beside the loupe on a phone, and only the light that swipes |
| Title and next jelly, runs two to five | "Cut it, then comes the octopus", the wheel, the crown, the wedge | |
| Title in the run of a day | as above | "The same jellies for everybody", "Best today 3 480" |
| Chip in the corner | from the second run on: "Today's run", with a dot until it was played. In it "24 December ×" | the same |
| A stroke was too slow | "Swipe faster" | the same |
| The finger was lifted in the jelly, or only tapped it | "Swipe right through" | |
| On the button, first jelly ever | "Cut off a slice" | |
| On the button, nothing to keep yet | "Cut inside the dashed line" | "Cut inside the line" |
| On the button, something to keep | "Keep 120", which beats until it is pressed the first time. With a mouse "space" below it | the same |
| Beside it | "next cut ×3" | the same |
| A cut that counts | "3.3 mm, thinner pays more" (twice) | "3.3 mm" |
| The ring is half closed, twice, until somebody has peeled one | "cut every side thin: pot ×1.5", and the ring flashes | the same |
| A skin below 0.8, 0.4, 0.2 and 0.1 mm | "thin as a petal", "silk", "breath", "a ghost" | the same |
| A cut outside of the line | "cut 1.3 mm closer to the honey", with an arrow from the cut to the line, which flares up. "next cut ×3" falls off | "cut 1.3 mm closer" |
| Keep is pressed too early | The button shakes its head, its sentence lights up, and so does the line | the same |
| Below the score, while it is true | "a new best if you keep it", "your best today if you keep it", "your thinnest if you keep it", "your thinnest duck if you keep it" | the same |
| Below the score, when it was kept | from the second run on: "new best", "your thinnest, 0.31 mm", "your thinnest duck, 0.31 mm", "your best duck, 1 240", "the duck is on your shelf" | the same |
| Peeled | "peeled", "Your first duck, and ×1.5" or "Thin all around pays ×1.5" | the same |
| Burst before anything was ever kept, pot empty | "Cut beside the honey, not into it" | |
| The same with something in the pot | "0.42 mm into the honey", "Keep would have saved 1 354 points" | |
| The burst | "0.42 mm into the honey" | the same |
| The end, how to cut better | "0.73 mm farther from the honey pays 606", far too deep "8.3 mm farther from the honey next time" | "0.73 mm farther out pays 606", "8.3 mm farther out next time" |
| The end, the nearest goal: the first of these that is true | see below | see below |
| The next jelly hangs there | "Cut it to play again" after 1 s, and the second line of the end goes | only the light, after 3 s |
| Loupe | "thinnest 0.33 mm", "duck 0.31 mm", "Keep a duck to see it here", after saving a card "saved, now paste the link" | the same |
| Panel | "Paused", "Go on", "Settings", "Done", "Music", "Effects", "Mute", "Less motion", "Vibration" | the same |
| Something broke | "The honey did not arrive. Tap to try again.", "The jelly did not set. It needs a recent browser with WebGL 2. Tap to try again.", "The jelly got stuck", "Start again" | the same |

The nearest goal at the end, in this order (`Help.end`). "Your best is 12 080" never stands there, because it closes the door:

1. "New best, 8 656 above the old one"
2. "Keep would have made it a new best"
3. In the run of a day: "Your best today, 200 above the last", "Keep would have made it your best today", "100 short of your best today", and after a first go "Send it: a friend gets the same jellies"
4. From 80% of the best on: "404 short of your best", "1 point short of a new best"
5. More was spilled than kept twice in a row: "Keep would have saved 640 points"
6. What is new: "Your first peeled duck, 4 of 13", "The duck is on your shelf, 9 of 13", "2 new shapes on your shelf, 5 of 13", "Your thinnest duck, 0.31 mm", "Your best duck, 1 240"
7. Somebody new: "Keep would have saved 640 points"
8. The ring was nearly closed: "One more thin side closes the ring", "Two more thin sides close the ring"
9. The next gift: "One more jelly, then red honey ×2", "Two more jellies, then blue honey ×2", "Keep would have saved the red honey", "Keep the red honey after one good cut"

A run without points shows no 0. What to do about it stands there large instead.

**To check it**: `node scripts/page-watch.mjs --size 390x844 --touch --runs 0` lets a coded hand play the real page, looks ten times a second at what can be read, and takes a picture of whatever breaks these rules.

A light on the line is `overlay.goal` of the stage, which `main.ts` raises for 1.5 seconds, and `overlay.whole` how much of it there is beside the jelly.

## In every frame
```ts
const happened = stand.step(real), { commands, events } = rules.step(real, happened);
for (const command of commands) bench.do(command);
picture.hear(all, real); stand.draw(real, gap);   // all = happened, then events
page.look(real);                                  // the loupe copies the picture before it is gone
sound.hear(all, real); page.hear(all);
```

While somebody plays only transforms and opacities change, and the ring once after a cut. Digits are strips that move. The number of a cut is drawn once on a small canvas.

Measured in the built game with real pointer events at 60 pictures in a second (Chrome on an M6, others at work), milliseconds of script in a frame:

| | Mean | p95 | Worst | Frames over 16.7 ms |
|---|---|---|---|---|
| 1280 x 800, double | 0.7 | 1.1 | 6.0 | 0 of 2102 |
| 390 x 844, triple, touch | 0.7 | 1.1 | 5.3 | 0 of 2130 |
| The same, slowed 4 times | 2.7 | 3.9 | 20.9 | 7 of 1544 |

From a touch after a burst to the next jelly under the blade it takes 0.38 s. The page can be played after about 0.7 s, of which the sound needs 0.1 to open its device.

## When things go wrong
A file that does not come loads the page again twice and then says so, an old browser is told, a lost GPU is waited for, a second of errors offers to start again, a page that nobody touches is drawn 30 times a second after 12 seconds and not at all after two minutes, and `src/sw.js` keeps the built game for when there is no net.

## To change it
- **The name**: `NAME` in `src/thin/page/index.ts`, `index.html` and `public/manifest.webmanifest`.
- **The icons**: `node scripts/icons.mjs` lets the game draw them again.
- **By hand and by script**: `?driven` opens the game without a clock. On a dev server `flow`, `rules`, `bench`, `page` and `advance(dt)` are on `window`, so that a script can play it frame by frame. Take `navigator.share` away before a script presses "Send", or the sheet of the system may come up.
