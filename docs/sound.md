# Thin Skin sound

## On the page

Create `createSound(seed?)` from `src/thin/sound` while loading. The worker makes the instruments before the first gesture. Call `unlock()` on that gesture. Send the bench and rules events to `hear(events, dt)` together in order, including every empty frame. The sound device keeps time even when the bench slows down.

Use `button()` for controls and **`button(false)` for a refused keep**. The rules have no event for that tap. A successful keep has its own sound from `kept`. The ticks count digits of a positive `pot.gain`.

Call `pause()` and `resume()` with play. The device stays available for previews while paused. Hidden tabs suspend it. A gesture or return to a visible page wakes it after interruptions. Use `setMusic(level)` and `setEffects(level)` with levels from 0 to 1, `setMuted(boolean)` for both, and `dispose()` on teardown.

## What to listen for

A cut has two pitches. The speed of the hand stretches or shortens the wet tear. The note belongs to the thickness at the new cut. A wide slice adds a deeper, heavier wobble. The tear and the note both start in the frame of the event.

| Skin, mm | 20 | 10 | 5 | 2.5 | 1.25 | 0.625 | 0.3125 | 0.2 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Note | D4 | E4 | A4 | B4 | D5 | E5 | A5 | C♯6 |

The low string and soft hammers leave the third out of D major. The six-beat phrases change with the seed and the heat. Rubbing the rim of a glass gives two almost identical tones. They come closer to unison as the thinnest skin shrinks, even when the last cut was on the thick side. The pot raises the pulse. Eventually the string falls away and only glass and heartbeat remain.

Keeping brings back the bass and sounds the missing F♯. A larger pot opens the chord further. Peeling sends seven more notes across the stereo field. A burst cuts off the music and closes the room around a snap, a falling bass and one last bubble. The first soft hammer comes back 446 ms after the snap, even if the player has already restarted.

## Tuning

The recipes are in `bank.ts`, the score in `song.ts` and the event cues in `score.ts`. The worker sends a seeded bank of mono samples at 32 kHz. The worklet plays up to 36 voices, replacing the oldest voice of lowest priority first. Local HTTP without worklets uses native buffer sources. Both paths use the same ducking, short stereo echoes, bass filter, oversampled soft limiter and pause clock in `mix.ts`.

## Silent checks

From the project root, `node src/thin/sound/listen.mjs` builds the sound suite in `.builds/sound/check` and writes stereo 48 kHz WAVs to `.builds/listen`. It uses a guarded headless browser, OfflineAudioContext and FFmpeg. It never plays the files.

- `--plots phrase stakes run` draws the rising cuts, the same progression with tension, and a scripted minute with two keeps and a burst. `music` isolates the accompaniment of that minute.
- `small large peeled burst` compares the four endings. Other isolated takes include `thick thin slow fast sliver wide hung record past gush splash count button denied blade`.
- `--check` checks pause, both previews, resume, delayed voices and cancellation in both engines. Use `--webkit run` and `--native run` for comparisons.
- `--pace` measures 600 frames each of play and a stress case with ten cuts a second. The page schedules on animation frames at 60 Hz. It times the mixer, score and post to the worklet. It also runs the same built processor and messages in 128-sample blocks on the test page where a stopwatch is available. This measures script cost, excluding device latency and the browser's audio graph.
