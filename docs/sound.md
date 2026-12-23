# Thin Skin sound

## On the page

Call `createSound(seed?)` from `src/thin/sound` while loading. Opening a device can block Chrome for the length of a swipe. We open it once and suspend it while a worker makes the instruments. Call `unlock()` on every press. On browsers that allow audio only after finger-up, the first cut goes onto the stopped audio clock in its own frame. Output waits for that first lift. The next press can replace a device that stayed suspended after a permitted resume.

Send the bench and rules events to `hear(events, dt)` together in order, including every empty frame. The sound device keeps time even when the bench slows down.

Use `button()` for controls and **`button(false)` for a refused keep**. The rules have no event for that tap. A successful keep has its own sound from `kept`. The ticks count digits of a positive `pot.gain`.

Call `pause()` and `resume()` with play. The device stays available for previews while paused. Hidden tabs suspend it. A gesture or return to a visible page wakes it after interruptions. Use `setMusic(level)` and `setEffects(level)` with levels from 0 to 1, `setMuted(boolean)` for both, and `dispose()` on teardown.

## What to listen for

A cut has two pitches. The speed of the hand stretches or shortens the wet tear. The note belongs to the thickness at the new cut. A wide slice adds a deeper, heavier wobble. The tear and the note both start in the frame of the event.

| Skin, mm | 20 | 10 | 5 | 2.5 | 1.25 | 0.625 | 0.3125 | 0.2 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Note | D4 | E4 | A4 | B4 | D5 | E5 | A5 | C♯6 |

The low string and soft hammers leave the third out of D major. The six-beat phrases change with the seed and the heat. Rubbing the rim of a glass gives two almost identical tones. They come closer to unison as the thinnest skin shrinks, even when the last cut was on the thick side. The pot raises the pulse. Eventually the string falls away and only glass and heartbeat remain.

The eight steps of `pot.ring` climb from A4 through B4, D5, E5, A5, B5 and C♯6. At halfway the right side answers the left. The two notes draw together in pitch and in time. At a full peel they meet on D6 in the centre. A manual keep stops both notes.

Keeping brings back the bass and sounds the missing F♯. A larger pot opens the chord further. Peeling sends seven more notes across the stereo field. A burst cuts off the music and closes the room around a snap, a falling bass and one last bubble. The first soft hammer comes back 446 ms after the snap, even if the player has already restarted.

Send `lost` with the learner’s first burst when there was a pot. The falling ticks end in one last drop. A normal loss includes `run` with phase `over` in the same frame, which skips those ticks. For the run of the day, set `daily` on the `ready` event. Two pairs of bells open the run.

A new record for a shape takes the mould ID in `kept.shapeRecord`. Each of the 13 shapes has its own three notes. Only one cue plays when several records fall on the same keep. A score record comes first, then a shape, then a skin or pot record. A score record plays B, A, F♯, then high D over the keep. The end card gives it back in slower time with a bass and a falling shower of tiny bells. The next run cuts the celebration short if the player taps through.

## Tuning

The recipes are in `bank.ts`, the score in `song.ts`, the event cues in `score.ts` and the special phrases in `fanfares.ts`. The worker sends a seeded bank of mono samples at 32 kHz. The worklet plays up to 36 voices, replacing the oldest voice of lowest priority first. Local HTTP without worklets uses native buffer sources. Both paths use the same ducking, short stereo echoes, bass filter, oversampled soft limiter and pause clock in `mix.ts`.

## Silent checks

From the project root, `node src/thin/sound/listen.mjs` builds the sound suite in `.builds/sound/check` and writes stereo 48 kHz WAVs to `.builds/listen`. It uses a guarded headless browser, OfflineAudioContext and FFmpeg. It never plays the files.

- `--plots phrase stakes run` draws the rising cuts, the same progression with tension, and a scripted minute with two keeps and a burst. `music` isolates the accompaniment of that minute.
- `--plots ring peel best spill` renders the ring in isolation, the same eight steps in play, a score record from the keep through the end card, and the first lost pot. Compare `high` with `record` for the two isolated record cues. Try `shape` for a record on the duck, `daily` for the opening bells and `feast` for a full peel that also beats the high score.
- `small large peeled burst` compares the four endings. Other isolated takes include `thick thin slow fast sliver wide hung record past gush splash count button denied blade`.
- `--check` checks pause, both previews, resume, delayed voices and cancellation in both engines. Use `--webkit run` and `--native run` for comparisons.
- `--pace` measures 600 frames each of play and a stress case with ten cuts a second. The page schedules on animation frames at 60 Hz. It times the mixer, score and post to the worklet. It also runs the same built processor and messages in 128-sample blocks on the test page where a stopwatch is available. This measures script cost, excluding device latency and the browser's audio graph.
