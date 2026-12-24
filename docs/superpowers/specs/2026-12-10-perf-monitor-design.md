# Performance monitor

Date: 2026-12-10. Status: approved; building.

## Intent

The user wants a performance monitor to glance at while watching: FPS, and the RAM and CPU the app uses. It sits in the
top-left of the picture in the same VCR on-screen-display look as the rest of the player, and a button in the control
bar turns it on and off.

## Goals, non-goals

- Goal: upgrade the existing Shift+D readout (`PerfReadout`, `usePerfStats`, `utils/perfStats.ts`) rather than add a
  second widget. Shift+D and the new button toggle the same panel.
- Goal: whole-app CPU % and RAM (all Electron processes), plus the GPU process's RAM, next to the video FPS.
- Goal: top-left, directly below the transient OSD status row (PLAY/PAUSE/seek), so the two never overlap.
- Non-goal: ffmpeg and yt-dlp child processes (`app.getAppMetrics()` does not see them), history graphs, a home-screen
  monitor.
- Anti-goal: any work while the panel is closed. No listener, no timer, no IPC (unchanged from today).

## Approaches

- **Pull IPC from the existing poll (picked).** `perf:metrics` returns a summary of `app.getAppMetrics()`. The
  renderer's once-a-second poll asks for it only while the panel is open. Nothing to subscribe to or tear down.
- Push from main every second while subscribed: same data, but it needs subscribe/unsubscribe bookkeeping to stay idle.
- Renderer-only (`performance.memory` or the preload's process info): misses the GPU and main processes, which is where
  the cost is.

## Design

- **Metrics:** `electron/perfMetrics.ts` holds `summariseMetrics` (pure: sums `cpu.percentCPUUsage` and
  `memory.workingSetSize` in KB over all processes, and reports the `GPU` process's working set separately) and
  `registerPerfIpc`. The channel takes no arguments. Electron's CPU percentage is per core (it can exceed 100) and
  measured since the previous call (the first reading is 0).
- **Contract:** `PerfMetrics { cpuPercent, ramMb, gpuRamMb | null }` in `shared/types.ts`, `getPerfMetrics()` on the
  bridge.
- **Lines:** `formatPerfLines` returns `{ head, detail }`. Head: `FPS`, `CPU %`, `RAM MB`, `GPU RAM MB`. Detail: the
  existing render and decode lines, with the per-render CPU and GPU times renamed `DRAW …` so they are not confused
  with the app's CPU.
- **Panel:** a `PERF` title in a `.vcr-rule`, the head at 16 px, a rule, the detail at 8 px, in a `.vcr-panel`.
  It is drawn in the OSD's title-safe frame (`.osd`, 8 % inset, moved down with the chrome), one status row below the
  top.
- **Button:** a new 12×12 `perf` pixel glyph (rising bars) in the right group of the control bar, active while the
  panel is open; label from `hint("togglePerf")`.

## Left to the builder

Exact offsets and the glyph's pixels; checked with the devCapture harness.
