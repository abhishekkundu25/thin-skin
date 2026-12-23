# Thin Skin (working title)

There is honey inside the jelly. Every swipe shaves a slice off. The thinner the skin that is left over the honey, the more it is worth. Stop and keep it, or dare one more. Cut into the honey and it bursts, runs out, and the run is over.

One sentence that a player says about it: "I got it down to 0.3 millimetres."

## Why one cannot stop
1. **Every good cut makes the next one scarier.** The prize and the danger are the same thing, and one sees it: the honey shines through more, the thin spot trembles.
2. **It was your hand.** No luck, nothing hidden. What bursts was cut too deep, and the game shows by how much: "0.4 mm too deep". So one knows one can do it.
3. **Points double each time the skin halves**, while a hand stays as shaky as it is. So there is always a better cut than the last one, for a beginner and after a thousand runs.
4. **Again in less than a second.** From the burst to the next jelly under the blade: one tap, or none.
5. **The greedy cut is the story.** The pot that was lost, and what one had if one had stopped, are what one tells. Losing has to be as beautiful as winning: the burst is the best picture of the game.

Fun is the only hook. No fake timers, no begging, no ads, no coins, no loot, no streak that is taken away for a day off, no rigged misses: the numbers are always true.

## A run
- A jelly hangs in the air in the middle, large, turning slowly around the vertical, and wobbles. It is clear enough to see the pocket of honey. The turning shows how deep it lies, and brings the next side.
- **Swipe across it**: the slice comes off and tumbles away. What holds the honey stays. The number of the cut appears at the thin place: `2.1 mm`. It pays into the pot of this jelly. A dashed line around the honey says how near a cut has to come to count. Each cut that counts multiplies the next one by one more, x1, x2, x3 and so on, and brings the line nearer.
- **Keep**: the button below, or the space bar. The pot goes to the score, the jelly is whisked away, the next comes at once.
- **Burst**: the pot is lost and the run ends. What was kept stays in the score.
- To stop anyone from living on careful scratches, a run gets harder by what one does, and most of all by cuts outside of the line.
- A jelly that is thin all around is **peeled**: the greatest moment of the game, honey standing in the air in a skin of jelly. It keeps itself and pays half as much again. A ring around the button closes on the way there, so that one can go for it: keep now, or one more side?
- Every third jelly is a gift. Each set of three brings something new: other shapes, a swing, faster turns, a tilt. One new thing at a time, and always fair.
- A run is about a minute, less for a beginner who dares much and up to two for a good hand.

`docs/rules.md` has every number with its reason, and what players made of code make of it.

## What brings one back
- **Every run ends on something near**: what was reached, or the nearest thing to go for, and what the last cut would have paid a hair farther out.
- **A shelf** with all shapes, on which each has its thinnest skin with a picture, its largest pot, and turns gold when it was peeled.
- **A run of the day**: the same jellies for everybody, with a best of its own and a card to send to a friend. Nobody loses anything by staying away.

## What has to be true
- **What one sees is what counts.** Jelly bends light. The place of the honey as one sees it, the place that the blade cuts and the number that is told must agree, or every burst is unfair. This comes before beauty.
- **The cut goes where the hand went.** Straight from where the blade came in to where it went out, not where it was thrown. A thumb hides a phone's picture: the way of the blade has to be readable anyway.
- **The answer comes in the next frame.** 60 frames a second on a computer and a phone of the last four years.
- **The skin stands for real.** After a cut the jelly wobbles, and who cuts at once cuts a moving thing. That is allowed and pays more.

## The look
A new face, not that of Jelly Slice: warm and close, like something precious on a jeweller's bench at night. A dark, soft backdrop with depth, light from behind so that honey glows amber through the jelly and brighter the thinner it is. Few words, one large number. The interface is small, round and friendly. Everything can be read on a phone held in one hand. Each text says what to do next, never only what went wrong, there are never more than two at once, and nothing stands on the honey.

## Parts
New code lives in `src/thin`, in English that says what things are. What the parts say to each other is `src/thin/contract.ts`.

| Part | Where | What |
|---|---|---|
| Bench | `src/thin/bench/`, and the engine below it: `src/arena`, `physics`, `geometry`, `liquid`, `wasm`, `native` | Hangs, turns, shaves and bursts real jelly, and measures the skin |
| Rules | `src/thin/rules/` | Points, keep or burst, what comes next, how hard, records. Pure, and played by players made of code |
| Picture | `src/thin/picture/`, `src/render/` | Backdrop, light, jelly and honey, the blade, effects, camera |
| Page | `src/thin/page/`, `src/thin/main.ts`, `index.html`, `public/` | Loading, title, numbers, the end of a run, settings, phones, joining all parts |
| Sound | `src/thin/sound/` | Music, tension, cuts, the burst, mix |

The engine comes from Jelly Slice, and that from Jelly Lab. `docs/engine/architecture.md` explains what is left of it.
