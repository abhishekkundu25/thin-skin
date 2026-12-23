# The rules

What one can do, why it is built so, and what players made of code say about it. The rules are in `src/thin/rules`, pure and tested, and every number of them is in `tuning.ts`.

## A run
1. A jelly hangs there with a dashed line around its honey. A cut **inside of the line** counts. It pays by how thin the skin is, and points double when the skin halves: 50 for 1 mm, 25 for 2, 100 for 0.5.
2. Each cut that counts multiplies the next one by one more (×2, ×3, ×4), as long as they come in a row, and brings the line nearer to the honey, to three quarters of what it was.
3. A cut outside of the line pays nothing and begins the row again at ×1. The line stays where it is, so **a jelly can always be won**.
4. **Keep** after one cut that counts, or dare one more. What is kept is safe. Into the honey, and the pot is spilled and the run is over.
5. **The ring around the pot** closes with every side that gets thin. When it is closed, after about eight good cuts, the jelly is **peeled**. It keeps itself and pays half as much again.
6. Jellies come in sets of three. The third is a gift: cherry or raspberry in glass, hangs still, its line is farther out, and its first cut counts double.
7. Each set brings one new thing. First there are only shapes, then they swing, then they turn faster, then they lean.

## Why
**One dilemma, and it gets sharper by itself.** The line comes nearer with each cut while a hand stays as shaky as it is. So the risk of the next cut goes from below 1% to 30% on one jelly, and what it brings grows as fast. Sooner or later the right thing is to keep, later for a steadier hand. If the risk stayed the same, the best would be to go on for ever.

**A run heats up by what one does**, not by the number of jellies: 1 for a cut, 2 for a jelly that is kept, 10 for a cut that was too thick. At 150 the lines of new jellies are at a quarter of where they began. Before that, whoever took the smallest slice that counts beat honest daring by living three times as long.

**The past pays once.** Where the skin was thin already a cut pays only for how much thinner it got, though never less than ten times what multiplies it, so that a first careful slice is worth something. So cutting the same side again and again brings little, and one goes around the jelly.

**The hand sets the scale.** A thumb on a phone is off by two to three times as many millimetres as a mouse on a computer. `gripOf` finds that from the pixels in a metre of the bench and whether it is a finger. Lines are farther out by as much, and pay as much more. So scores can be compared, and millimetres stay true.

**The ring makes a goal of the peel.** Until it was there nobody could know that a jelly can be peeled, and an average hand met one in 1 of 100 runs. It shows how much of the honey is under a skin of less than 3 mm. Late cuts bare much more than early ones, so the ring is that to the power of 0.6, and every good cut closes it by about as much. It counts from what is thin in the mould itself, which is up to a tenth of a duck, so every ring begins open. It is closed at half of the honey on a computer and at a quarter on a phone, where the same cuts lie farther out and bare less.

**How far that may go.** The easier the peel, the better it is never to press Keep, and then there is no dilemma. With `peeled: 0.63, wide: 0.16` the steadiest mouse hand got as much without Keep as in any other way (99%, 600 runs each). With `0.64` and `0.14` it is 91%, and a test holds it there. What counts as thin cannot grow with the thumb instead. That would be 8 mm, and the walls of the moulds are 2 to 7 mm where they are thinnest.

**New things while people are still there.** An average run has six jellies. In sets of five it met one gift and never a jelly that swings. Swinging comes first, because on most shapes the edge of the honey moves by less than a pixel when they turn or lean. Four shapes come later, one with each run from the second to the fifth, as its second jelly, and the title says which. From the fourth run on any shape can be the first.

**A burst tells what a good cut would have paid.** The same cut a little farther out would have left as much skin as the blade was too deep, but at least 0.08 and at most 0.25 mm for each step of the grip, which is a cut that this hand can make. The bench tells how much jelly was there before, so a side that was thin already does not promise too much.

**Each shape has its own record**: its thinnest skin, its largest pot, and whether it was ever peeled. Score, skin and pot are three records, and one of them falls in one of five tenth runs. With those of the shapes it is two of three.

## The first run ever
On the first jelly the line is outside of it, so every slice counts. Until somebody has kept one, a burst costs nothing and the jelly comes again. If something was in the pot it takes two seconds, because then one reads what Keep would have saved. Coded beginners keep one before their first burst in 98 of 100 runs with real jelly.

## The run of a day
Its seed is the date (`day.ts`), by the clock of whoever plays, so it needs no server. Everybody gets the same jellies with the same swings, and all shapes, also who is new. Only their first two lines are farther out. A thumb has its lines farther out than a mouse, as always, and they pay as much more.

A day has a best of its own and the number of goes, and ten days are remembered. There is no row of days that could break. An address that ends in `#2026-12-24` opens the run of that day, but not one that has not begun anywhere yet.

## Players made of code
`players.ts`: they look, choose a side, and swipe along the honey. Both ends of their line are off by some pixels, by more the faster they go. In millimetres at the honey that is for an easy swipe 2.9, 1.7 and 1.1 with a thumb (beginner, average, good) and 1.6, 0.8 and 0.4 with a mouse. When they take care it is two thirds of that with a thumb and less than half with a mouse. **These are guesses about people, not measurements.** They never get better, so real people will beat their records more often.

![What nerve is worth, and how long a run lasts](rules-curves.png)

A phone held upright. The lines are 400 runs for each point on the flat bench, and the rings 40 with real jelly. The best nerve is in the middle: three or four cuts for a beginner, four to six for an average hand, and five to seven for a good one. Who keeps at once earns 50, 45 and 28% of that (beginner, average, good), and who never keeps 36, 54 and 85%.

The middle one of all runs lasts 50 seconds for a beginner, 87 for an average hand and 107 for a good one, each at four cuts, and longer for who is more careful. The very first run of a beginner who dares three cuts lasts about a minute and a half, since it helps so much. A real newcomer does not know yet what this one knows, and will be out sooner.

**Tricks**, on the flat bench on a phone: points in a run on average, and the seconds of the middle run. 400 runs each, and 100 for the last three:

| | Beginner | Average | Good |
|---|---|---|---|
| **Daring**: aims at 0.6 of the way to the line, keeps after four | **1568**, 50 s | 3595, 87 s | 6430, 107 s |
| **Looks at the ring**: keeps after five, but goes on when it is closed to three quarters | 1216, 28 s | **3723**, 55 s | **7988**, 88 s |
| Keeps after seven | 846, 19 s | 2712, 29 s | **8017**, 52 s |
| Never keeps | 568, 19 s | 2069, 19 s | 6741, 29 s |
| Keeps at once | 779, 100 s | 1731, 143 s | 2207, 115 s |
| Always the smallest slice that counts | 1417, 111 s | 2436, 117 s | 4299, 119 s |
| Fearful: cuts outside of the line, gets in by mistake, keeps that | 636, 139 s | 1074, 156 s | 1188, 170 s |
| Comes nearer in steps of 1 mm from outside | 642, 409 s | 713, 762 s | 770, 1152 s |
| Scribbles over it | | 127, 3 s | |

With a mouse daring brings 1764, 3153 and 4690, the ring 1282, 3403 and 7190, and never keeping 662, 2037 and 6324.

**Who looks at the ring** peels a jelly in 12, 32 and 70% of runs with a thumb and in 20, 43 and 76% with a mouse, for about the same points as who only counts. Who keeps after four cuts does in 4 to 20%.

**Keep matters least to the steadiest hands.** On average never keeping costs them 10 to 17%. A new record is made of the best of ten runs, though. There it costs a good thumb 6% against who keeps after five cuts unless the ring is half closed, and a good mouse hand next to nothing. More than a third of the runs bring no points then.

**A tap on the jelly** used to keep it, by mistake too. If that happens after one cut in ten, a good hand loses 10% of its points and an average one nothing. It is out because it decides for somebody.

**Near misses.** 80% of the fatal cuts of a beginner and more than 90% of those of an average and of a good hand are less than 1.5 mm too deep.

**A jelly can always be won.** A test lets beginners make eight cuts that are too thick and then try in peace: more than 85% still keep the jelly, and more than half where lines are as near as they ever get.

**What somebody meets who comes back.** 200 people with a memory of their own, 30 runs each, who keep after five cuts (beginners after three) unless the ring is nearly closed. "New" is any record, or a shape that was kept or peeled for the first time or was better than ever:

| A run that ends with something new | 2nd | 5th | 10th | 20th | 30th | Shapes peeled after 10 runs, and after 30 |
|---|---|---|---|---|---|---|
| Thumb, beginner | 81% | 84% | 63% | 46% | 42% | 1.0 and 2.6 of 13 |
| Thumb, average | 89% | 82% | 66% | 49% | 33% | 3.9 and 7.9 |
| Thumb, good | 94% | 95% | 82% | 50% | 47% | 7.5 and 11.2 |
| Mouse, average | 85% | 79% | 69% | 57% | 39% | 4.8 and 8.2 |
| Mouse, good | 89% | 85% | 74% | 53% | 46% | 7.9 and 10.8 |
| Thumb, average, if only the score, the skin and the pot had records | 60% | 38% | 20% | 11% | 6% | |

All 13 shapes were kept after about ten runs. Of all runs of an average thumb 80% meet a gift, 75% a jelly that swings, 50% a second gift, and 36% have a peel in them. Before the sets of three and the ring that was 60, 0, 16 and 1%.

## To tune it
- `play-flat.html` is the game without jelly, by hand: `?phone`, `?seed=7`, `?new`, and `?bot=good&nerve=late` to watch.
- `node src/thin/rules/tune.ts 100 phone` prints how every trick does, in less than a minute, also with `computer`.
- `node src/thin/rules/evenings.ts 200 phone average` lets the same people come back 30 times.
- `node src/thin/rules/real.mjs 20 phone --who average --cuts 1,4,99` plays with real jelly, about eighty times as fast as time. `--ring 0.75` goes on when the ring is closed so far, and `--first` is somebody who has never played.
- `--json runs.json` keeps the runs, and `node src/thin/rules/curves.mjs runs.json` draws the picture.
- 40 runs say little, because the points of a run differ by nearly as much as their mean. Two goes of 400 runs still differ by 5 to 7% by chance.

## What code cannot tell
Whether a burst makes one laugh or stings, whether one looks at the honey or at the line, whether people really keep too late, and how shaky hands are. Ideas for later: two pockets in one jelly, cloudy jelly.
