# Playback performance

Date: 2026-11-23. Status: built; results below.

## Intent

Playback through the CRT and VHS effects drops frames, more on detailed live-action than on cartoons. The user asked whether
the shaded video should be pre-rendered, either just ahead of the playhead (like streaming) or in full before viewing.
The goal is smooth fullscreen playback on the daily machine (AMD Barcelo iGPU, Ryzen 5000U, Linux/Wayland) while keeping
effects and presets instant to switch, which the user does now and then during playback.

## Goals, non-goals

- Goal: know where frame time goes (decode, upload, shader), on screen, without a profiler.
- Goal: stop doing work that produces no new pixels.
- Non-goal: pre-rendering, buffering or baking shaded video for playback. Export stays the only offline render.
- Non-goal: automatic quality degradation (the base design's rule stands; the user lowers settings).
- Anti-goal: anything that makes switching effect or preset slower than today, or adds per-frame work to the effect-off path.

## Findings (before any change)

- **Shader cost does not depend on picture detail.** No pass branches on content; cost scales with the raster
  (about 754×480 for CRT, 640×480 tape for VHS) and the viewport (`main`). Detail changes decode cost, not shader cost.
- **Decode is the likely content-dependent cost.** Barcelo (VCN 2) has no AV1 hardware decoder; hand-downloaded AV1
  YouTube files decode on the CPU. Transcoded files additionally run libx264 live. The VA-API switches in
  `electron/gpuFlags.ts` are never checked. (The app's own downloader already prefers VP9, then H.264: `FORMAT_CHAIN`.)
- **Display-rate rendering.** Default presets have non-zero `animated` parameters, so `shouldRender` re-ran the whole
  chain on every animation frame (60 Hz or more) during playback, about twice the renders a 24/30 fps video needs.
- **Full mip chain per frame.** `VideoSource.bind` rebuilt the whole mip chain of the full-size video texture on every
  new frame, though the first pass samples only the levels its minification reaches.
- **No instrumentation**: no frame-time or dropped-frame readout.

## Approaches

1. **Measure and fix the live path (chosen).** Readout first, then remove wasted work. Effects stay live and instant.
2. **Render-ahead buffer.** A hidden renderer bakes a few seconds ahead into a fragmented MP4 played like a transcode.
   It shares the GPU with playback and adds readback, an encode and a second decode; Export manages about 11 fps at
   1080p, so the buffer drains faster than it fills on this GPU. Every seek and preset switch flushes and refills it.
3. **Full bake.** This is Export: roughly 2–3× the runtime at 1080p, preset locked. Already exists.

Approach 1 was picked: approaches 2 and 3 cost more GPU time than live rendering and work against switching effects.

## Design

1. **Performance readout** (`Shift+D`, command `togglePerf`): renders/s, CPU ms per render (mean, p95), GPU ms when
   `EXT_disjoint_timer_query_webgl2` exists, presented and dropped video frames (`getVideoPlaybackQuality`), decode
   "HW (likely)" or "SW" from `mediaCapabilities.decodingInfo().powerEfficient`, playback mode, canvas size. Polled at
   1 Hz only while open. Pure window maths in `utils/perfStats.ts`. With the effect off it shows the video counters only.
2. **Render per video frame.** While playing, a render happens when a new video frame arrives (or anything else marks the
   renderer dirty). Animated parameters alone trigger a render only after `ANIMATION_MIN_INTERVAL` (1/24 s) since the
   last one (checked on display frames, so about 20 Hz on 60 Hz), so low-fps video still gets moving noise. Renders/s
   follow the video's rate instead of the display rate.
   Trade-off: noise and jitter now update at the video's rate rather than 60 Hz.
3. **Trimmed mip chain.** The video texture's `TEXTURE_MAX_LEVEL` is limited to the levels the first pass's tent filter
   can reach for the current source and raster sizes; `generateMipmap` builds only those.

## Measurement protocol

Fullscreen-sized capture at 1920×1080 with devCapture, readout values logged through `SVP_CAPTURE_EVAL`. Clips: AV1
live-action (`fixtures/youtube/Wartime Farm…webm`), native H.264 (`fixtures/matrix/long-h264.mkv`), a transcode
(`fixtures/hevc-ac3.mkv`), and a cartoon. Each with CRT default, VHS default, and the effect off. Effect off isolates
decode cost from shader cost.

## Results

Measured 2026-11-23 on the Barcelo iGPU, native Wayland, window 1080×1854 (about 2.0 Mpx, comparable to 1080p
fullscreen), default first preset of each effect, about 10 s into playback. GPU ms is the timer-query time of one
render (pass chain only, not the video upload). "Dropped" is `getVideoPlaybackQuality` drops per second; drops are
counted inside `totalVideoFrames`, so shown frames = video fps − dropped.

| Effect | Clip | Before: renders/s, GPU ms, dropped/s | After: renders/s, GPU ms, dropped/s |
|---|---|---|---|
| CRT | AV1 live-action 25 fps (SW decode) | 24.9, 11.0, 1.0 | 22.5, 12.0, 2.1 |
| CRT | AV1 cartoon 30 fps (SW) | 23.7, 10.5, 7.7 | 24.2, 11.0, 6.0 |
| CRT | VP9 live-action 24 fps | 51.1, 5.2, 0.0 | 24.1, 6.1, 0.0 |
| CRT | H.264 30 fps (remux) | 27.1, 7.8, 3.9 | 24.5, 10.8, 6.0 |
| CRT | HEVC transcode 24 fps | 23.3, 13.6, 5.0 | 24.0, 6.5, 0.0 |
| VHS | AV1 live-action 25 fps (SW) | 6.6, 44.2, 17.7 | 24.2, 10.6, 1.0 |
| VHS | AV1 cartoon 30 fps (SW) | 13.6, 37.8, 16.3 | 24.2, 11.0, 5.8 |
| VHS | VP9 live-action 24 fps | 18.0, 25.9, 4.3 | 17.5, 26.9, 7.3 |
| VHS | H.264 30 fps (remux) | 7.7, 44.2, 22.5 | 22.7, 13.0, 9.1 |
| VHS | HEVC transcode 24 fps | 6.5, 44.0, 17.4 | 16.5, 25.3, 7.1 |
| Off | all five | — | 0 to 1 dropped/s, before and after |

Single runs, so expect a few frames/s of noise. What they show:

- **Decode is not the limit.** With the effect off nothing drops, including the software-decoded AV1.
- **VHS was the worst case and improved most** (up to 22 dropped/s down to at most 9). Rendering per screen refresh
  had saturated the GPU, which inflated every render's time.
- **Still dropping on 30 fps clips and some VHS clips.** Chromium drops video frames when the compositor misses its
  deadline, and the pass chain shares the iGPU with the compositor and the video decoder. The remaining fix is a
  cheaper render, not a different pipeline.
- The earlier X11 harness (`--disable-gpu-compositing`) reports software decode and slower renders; measure on
  native Wayland.

## Next steps (not built)

Per-pass GPU timings to find the expensive VHS passes (tapeH's 33-tap loop with per-tap noise is the suspect), then
either cheaper passes or a render-resolution setting for `main`, decided with the user against those numbers.

## Left to the builder

Exact readout layout (built from `.vcr-panel` / `.vcr-text`), the mip headroom count after reading `resample.glsl`, and
whether GPU timer queries are worth keeping if the extension is missing on Mesa.
