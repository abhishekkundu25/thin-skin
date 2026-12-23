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
- **Swipe across it**: the slice comes off and tumbles away. What holds the honey stays. The number of the cut appears at the thin place: `2.1 mm`. It pays into the pot of this jelly. Each further cut on the same jelly multiplies: x1, x2, x3 and so on.
- **Keep**: a tap on the jelly, the button below, or the space bar. The pot goes to the score, the jelly is whisked away, the next comes at once.
- **Burst**: the pot is lost and the run ends. What was kept stays in the score.
- To stop anyone from living on careful scratches: a jelly can only be kept once its skin is thin enough somewhere (`need`, a line that one can see). It gets thinner from jelly to jelly. Cuts that take next to nothing pay nothing.
- A jelly that is thin all around is **peeled**: the greatest moment of the game, honey standing in the air in a skin of jelly, and it keeps itself.
- Later jellies: other shapes, faster turns, a tilt, a swing, two pockets, honey that sits off the middle, a cloudy flavour. One new thing at a time, and always fair.
- A run is half a minute for a beginner and two or three for a good hand.

Every number here is a first guess. The rules helper tunes them with players made of code, and may change the rules where the game gets better, saying why.

## What has to be true
- **What one sees is what counts.** Jelly bends light. The place of the honey as one sees it, the place that the blade cuts and the number that is told must agree, or every burst is unfair. This comes before beauty.
- **The cut goes where the hand went.** Straight from where the blade came in to where it went out, not where it was thrown. A thumb hides a phone's picture: the way of the blade has to be readable anyway.
- **The answer comes in the next frame.** 60 frames a second on a computer and a phone of the last four years.
- **The skin stands for real.** After a cut the jelly wobbles, and who cuts at once cuts a moving thing. That is allowed and pays more.

## The look
A new face, not that of Jelly Slice: warm and close, like something precious on a jeweller's bench at night. A dark, soft backdrop with depth, light from behind so that honey glows amber through the jelly and brighter the thinner it is. Few words, one large number. The interface is small, round and friendly. Everything can be read on a phone held in one hand.

## Parts
New code lives in `src/thin`, in English that says what things are. What the parts say to each other is `src/thin/contract.ts`.

| Part | Where | What |
|---|---|---|
| Bench | `src/thin/bench/`, and the engine below it: `src/arena`, `physics`, `geometry`, `liquid`, `wasm`, `native` | Hangs, turns, shaves and bursts real jelly, and measures the skin |
| Rules | `src/thin/rules/` | Points, keep or burst, what comes next, how hard, records. Pure, and played by players made of code |
| Picture | `src/thin/picture/`, `src/render/` | Backdrop, light, jelly and honey, the blade, effects, camera |
| Page | `src/thin/page/`, `src/thin/main.ts`, `index.html`, `public/` | Loading, title, numbers, the end of a run, settings, phones, joining all parts |
| Sound | `src/thin/sound/` | Music, tension, cuts, the burst, mix |

The engine comes from Jelly Slice, and that from Jelly Lab. `docs/engine/` explains it. What the new game does not use (`src/game`, `src/show`, `src/ui`, `src/sound`, `src/main.ts`) is there to borrow from, and goes when all parts are joined.
