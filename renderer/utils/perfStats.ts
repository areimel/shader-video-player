/** Pure window maths and text for the performance readout (Shift+D). */

export interface RenderSample {
  /** performance.now() when the render finished. */
  at: number;
  cpuMs: number;
  gpuMs?: number;
}

export interface RenderSummary {
  rendersPerSec: number;
  cpuMeanMs: number;
  cpuP95Ms: number;
  /** Mean of the samples that have a GPU time; undefined when none do. */
  gpuMeanMs?: number;
}

export interface QualitySnapshot {
  totalVideoFrames: number;
  droppedVideoFrames: number;
  /** performance.now() of the reading. */
  at: number;
}

export interface QualityDelta {
  /** Frames the video element produced per second (dropped ones included). */
  presentedFps: number;
  dropped: number;
  droppedPerSec: number;
}

export const PERF_WINDOW_MS = 2000;

/** Drops samples older than the window. Returns a new array. */
export function trimWindow(samples: readonly RenderSample[], now: number, windowMs = PERF_WINDOW_MS): RenderSample[] {
  return samples.filter((s) => now - s.at <= windowMs);
}

function mean(xs: readonly number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

export function percentile(xs: readonly number[], p: number): number {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
}

/** Null when there are no samples. The rate comes from the span between the first and last sample. */
export function summarise(samples: readonly RenderSample[]): RenderSummary | null {
  if (!samples.length) return null;
  const span = samples[samples.length - 1].at - samples[0].at;
  const cpu = samples.map((s) => s.cpuMs);
  const gpu = samples.flatMap((s) => (s.gpuMs === undefined ? [] : [s.gpuMs]));
  return {
    rendersPerSec: samples.length > 1 && span > 0 ? ((samples.length - 1) / span) * 1000 : 0,
    cpuMeanMs: mean(cpu),
    cpuP95Ms: percentile(cpu, 0.95),
    ...(gpu.length ? { gpuMeanMs: mean(gpu) } : {}),
  };
}

/** Null when the readings are unusable (no time between them, or the counters reset on a new source). */
export function qualityDelta(prev: QualitySnapshot, cur: QualitySnapshot): QualityDelta | null {
  const dt = (cur.at - prev.at) / 1000;
  const total = cur.totalVideoFrames - prev.totalVideoFrames;
  const dropped = cur.droppedVideoFrames - prev.droppedVideoFrames;
  if (dt <= 0 || total < 0 || dropped < 0) return null;
  return { presentedFps: total / dt, dropped, droppedPerSec: dropped / dt };
}

export interface PerfView {
  render: RenderSummary | null;
  /** False while the effect is off: no renderer to measure. */
  effectOn: boolean;
  video: QualityDelta | null;
  /** Canvas backing size, e.g. "1920x1080"; null with the effect off. */
  canvas: string | null;
  /** "native", "remux" or "transcode". */
  mode: string;
  /** "HW (likely)", "SW", or null while unknown. */
  decode: string | null;
  /** Transcode: the source is decoded by ffmpeg on the CPU, so the browser's answer is about the output stream. */
  ffmpegDecodes: boolean;
}

const f1 = (n: number) => n.toFixed(1);

/** One short line per fact (the panel is narrow and uppercase pixel text). */
export function formatPerfLines(v: PerfView): string[] {
  const lines: string[] = [];
  if (!v.effectOn) lines.push("EFFECT OFF");
  else if (!v.render) lines.push("RENDER  --");
  else {
    lines.push(`RENDER ${f1(v.render.rendersPerSec)}/S`);
    lines.push(`CPU ${f1(v.render.cpuMeanMs)} P95 ${f1(v.render.cpuP95Ms)} MS`);
    lines.push(v.render.gpuMeanMs === undefined ? "GPU N/A" : `GPU ${f1(v.render.gpuMeanMs)} MS`);
  }
  lines.push(v.video ? `VIDEO ${f1(v.video.presentedFps)} FPS` : "VIDEO --");
  lines.push(v.video ? `DROPPED ${v.video.dropped} (${f1(v.video.droppedPerSec)}/S)` : "DROPPED --");
  if (v.canvas) lines.push(`CANVAS ${v.canvas}`);
  lines.push(`MODE ${v.mode.toUpperCase()}`);
  lines.push(`DECODE ${v.decode ?? "--"}`);
  if (v.ffmpegDecodes) lines.push("FFMPEG DECODES SRC ON CPU");
  return lines;
}
