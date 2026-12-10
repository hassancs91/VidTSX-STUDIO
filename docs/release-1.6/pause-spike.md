# Spike: can a running render be paused? (T13)

**Result: PASS.** Suspending a running render's own processes (its headless
browser, Remotion's compositor and ffmpeg) for ten minutes and resuming them
gives a file that is **byte-for-byte identical** to an unpaused render of the
same job, on both a 60-second 1080p TSX composition and a Studio export. T20
can be built, with the two conditions at the end of this page.

Measured 2026-12-08 by worker 28 on the dev laptop (Windows 11, built app from
branch release-1.6 at e6fc5152 plus uncommitted T14 work that was not built
into `out/` during the runs).

## How it was measured

Script: `scripts/pause-spike/` (Playwright, not part of `npm run check`):

    npx electron-vite build
    npx playwright test -c scripts/pause-spike/playwright.config.ts
    # knobs: PAUSE_SPIKE_MINUTES (10), PAUSE_SPIKE_TIMEOUT_SECONDS (app default 600),
    #        PAUSE_SPIKE_JOBS (tsx-1080p-60s,studio-export), PAUSE_SPIKE_OUT, VIDTSX_TEST_KEEP_PROFILE

1. Starts the built app on a throwaway profile and its own Studio root.
2. Each job is queued twice through the real main-process queue
   (`renderQueueSubmit`, the fields TSX Creator and the Export dialog send):
   once straight through, once paused.
3. The pause: when the row reaches 33 %, every `chrome-headless-shell`,
   `ffmpeg`, `ffprobe` and `remotion` process below the app's main process
   (with everything they started) is suspended with `NtSuspendProcess`; the
   app's own `electron.exe` processes are never touched. The row is polled
   every 30 s during the pause; after the pause the same processes are resumed
   with `NtResumeProcess`.
4. Compare (full ffmpeg build): frame count with `ffprobe -count_frames`, and
   20 frames sampled evenly through the video, decoded to raw RGB at
   `(N + 0.5) / fps` and differenced byte by byte. PASS needs the same frame
   count and every sample's mean difference under 1/255.

## Results

| Run | Pause | Render timeout | Processes suspended | Ended | Frames plain / paused | Sampled frames |
|---|---|---|---|---|---|---|
| TSX 1920x1080, 60 s (1800 frames) | 10 min at frame 642 (33 %) | 600 s (app default) | 15 (13 browser, ffmpeg, conhost) | done, 645 s vs 54 s plain | 1800 / 1800 | 20/20 identical (max diff 0) |
| Studio export 1920x1080, 30 s clip (900 frames, remotion engine) | 10 min at frame 293 (33 %) | 600 s | 17 | done, 648 s vs 48 s plain | 900 / 900 | 20/20 identical (max diff 0) |
| TSX, same composition | 2 min at 33 % | **60 s** (set in Settings) | 15 | done, 170 s vs 57 s plain | 1800 / 1800 | 20/20 identical |

- The paused and plain files have the same MD5 in both 10-minute runs
  (TSX `56231f8e…`, Studio `185efd92…`): the encode is deterministic and the
  pause left no trace.
- During every pause the row stayed `rendering` and its progress did not move
  (36 % at every poll: frames already in flight finished counting); no new
  render process appeared that was not suspended.
- Neither the stall guard nor Remotion's frame timeout fired: either one
  fails the job, and all three paused jobs ended `done`.

## What this does and does not prove

- **Stall guard** (`render-stall-guard.ts`): it did not fire, but only because
  each pause was shorter than its threshold (render timeout + 2 min, at least
  5 min: 12 min in the 10-minute runs, 5 min in the 2-minute run). It was not
  held. A longer pause **would** trip it, so T20 must stop its clock while a
  render is paused (it is the app's own code: easy).
- **Remotion's frame timeout** is a Node timer in the main process
  (`waitForFunction`, render timeout + 3 s) plus `delayRender` timers inside
  the page; neither stops while the processes are suspended. It still did not
  fire, even with a 2-minute pause against a 60-second timeout. The likely
  reason: most of a frame's time is the screenshot and the hand-off to ffmpeg,
  which have no timeout, so at the moment of suspension no seek was waiting.
  That is a probability, not a guarantee: a pause that lands exactly while a
  frame is seeking, or while a `delayRender` (a video frame being fetched) is
  open, may fail that frame with "Timeout exceeded" right after the resume.
  Three runs were measured, not hundreds.

## Conditions for T20

1. Hold the app's stall guard while paused (stop its clock on pause, restart
   it on resume).
2. Treat a frame timeout that arrives within a few seconds of a resume as a
   pause casualty, not a render bug: put the job back to waiting (or retry it
   once) instead of showing a failure. The plan's fallback (render the rest as
   a second part with `frameRange` and join) stays out of 1.6.0.

Also seen: suspending the processes needs no admin rights (they belong to the
user), and the handle-based call works on every process Remotion starts.
