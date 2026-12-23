# The rules

What one can do, why it is built so, and what players made of code say about it. The rules are in `src/thin/rules`, pure and tested, and every number of them is in `tuning.ts`.

## A run
1. A jelly hangs there with a dashed line around its honey. A cut **inside of the line** counts. It pays by how thin the skin is, and points double when the skin halves: 50 for 1 mm, 25 for 2, 100 for 0.5.
2. Each cut that counts multiplies the next one by one more (×2, ×3, ×4), as long as they come in a row, and brings the line nearer to the honey, to three quarters of what it was.
3. A cut outside of the line pays nothing and begins the row again at ×1. The line stays where it is, so **a jelly can always be won**.
4. **Keep** after one cut that counts, or dare one more. What is kept is safe. Into the honey, and the pot is spilled and the run is over.
5. Every fifth jelly is a gift: cherry or raspberry in glass, hangs still, its line is farther out, and its first cut counts double.
6. A jelly that is thin all around is **peeled** after about ten good cuts. It keeps itself and pays half as much again.
7. Three things are remembered: the best score, the thinnest skin that was kept, and the largest pot.

## Why
**One dilemma, and it gets sharper by itself.** The line comes nearer with each cut while a hand stays as shaky as it is. So the risk of the next cut goes from below 1% to 30% on one jelly, and what it brings grows as fast. Sooner or later the right thing is to keep, later for a steadier hand. In the first draft of the design the risk stayed the same, and then the best was to go on for ever.

**A run heats up by what one does**, not by the number of jellies: 1 for a cut, 2 for a jelly that is kept, 10 for a cut that was too thick. At 150 the lines of new jellies are at a quarter of where they began. Before that, whoever took the smallest slice that counts beat honest daring by living three times as long.

**The past pays once.** Where the skin was thin already a cut pays only for how much thinner it got, though never less than ten times what multiplies it, so that a first careful slice is worth something. So cutting the same side again and again brings little, and one goes around the jelly.

**The hand sets the scale.** A thumb on a phone is off by two to three times as many millimetres as a mouse on a computer. `gripOf` finds that from the pixels in a metre of the bench and whether it is a finger. Lines are farther out by as much, and pay as much more. So scores can be compared, and millimetres stay true.

**One new thing at a time.** Each set of five has one more: first only shapes, then they turn faster, then they lean, then they swing.

## The first run ever
On the first jelly the line is outside of it, so every slice counts. Until somebody has kept one, a burst costs nothing and the jelly comes again. Coded beginners keep one before their first burst in 98 of 100 runs.

## What was changed against docs/design.md
| Design | Now | Why |
|---|---|---|
| 30 mm in a metre | 10 | A tenth was a sixth of a pixel on a phone, and fatal cuts would have been 2 to 3 mm too deep. Now they are 0.2 to 0.7 |
| `need` is one number for a jelly | It comes nearer with every cut that counts | See the dilemma above |
| ×1, ×2, ×3 with every cut | Only with cuts that count, in a row | A plain cost for a cut that was too thick |
| Lines come nearer from jelly to jelly | With everything one does | Careful scratches do not win |
| Cuts that take next to nothing pay nothing | They pay for the difference, and ten at least | The first slice of a beginner is a careful one |

## Players made of code
`players.ts`: they look, choose a side, and swipe along the honey. Both ends of their line are off by some pixels, by more the faster they go. In millimetres at the honey that is for an easy swipe 2.9, 1.7 and 1.1 with a thumb (beginner, average, good) and 1.6, 0.8 and 0.4 with a mouse. When they take care it is two thirds of that with a thumb and less than half with a mouse. **These are guesses about people, not measurements.**

![What nerve is worth, and how long a run lasts](rules-curves.png)

On the bench with real jelly, a phone held upright, 30 runs for each point. The best nerve is in the middle: four cuts for an average hand, five for a good one. Who keeps at once earns 21 to 57% of that, who never keeps 15 to 25%.

Runs last (middle one) 37 seconds for a beginner, 79 for an average hand and 120 for a good one, each at four cuts, and longer for who is more careful. The very first run of a beginner who dares three cuts lasts about a minute and a half, since it helps so much. That is longer than was asked for (20 to 40 seconds). A real newcomer does not know yet what this one knows, and will be out sooner.

**Tricks**, on the flat bench on a phone, 100 runs each, points in a run on average, and seconds:

| | Beginner | Average | Good |
|---|---|---|---|
| **Daring**: aims at 0.6 of the way to the line, keeps after four | **1568**, 49 s | **3523**, 81 s | **6491**, 113 s |
| Keeps at once | 738, 90 s | 1436, 136 s | 1906, 110 s |
| Keeps after seven | 560, 18 s | 2222, 28 s | 6202, 46 s |
| Never keeps | 179, 18 s | 1111, 18 s | 2938, 19 s |
| Always the smallest slice that counts | 1345, 118 s | 2803, 144 s | 5004, 139 s |
| Fearful: cuts outside of the line, gets in by mistake, keeps that | 781, 156 s | 1306, 196 s | 1650, 220 s |
| Comes nearer in steps of 1 mm from outside | 485, 420 s | 529, 618 s | 673, 1037 s |
| Scribbles over it | | 169, 5 s | |

Always cutting the same side of the picture while the jelly turns is as good as going around it, which is what the turning is for. Waiting for an angle brings nothing.

**Near misses.** 83% of the fatal cuts of a beginner, 95% of an average hand and 97% of a good one are less than 1.5 mm too deep.

**A jelly can always be won.** A test lets beginners make eight cuts that are too thick and then try in peace: more than 85% still keep the jelly, and more than half where lines are as near as they ever get.

## To tune it
- `play-flat.html` is the game without jelly, by hand: `?phone`, `?seed=7`, `?new`, and `?bot=good&nerve=late` to watch.
- `node src/thin/rules/tune.ts 100 phone` prints the table above in half a minute, also with `computer`.
- `node src/thin/rules/real.mjs 20 phone --who average --cuts 1,4,99` does the same with real jelly, about eighty times as fast as time. Both benches agree within some percent.
- `--json runs.json` keeps the runs, and `node src/thin/rules/curves.mjs runs.json` draws the picture.

## What code cannot tell
Whether a burst makes one laugh or stings, whether one looks at the honey or at the line, whether people really keep too late, and how shaky hands are. Ideas for later: two pockets in one jelly, cloudy jelly, a jelly of the day.
