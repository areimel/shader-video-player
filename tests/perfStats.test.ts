import { describe, expect, it } from "vitest";
import { contentTypeFor, TRANSCODE_CONTENT_TYPE } from "../renderer/utils/codecMime";
import { formatPerfLines, qualityDelta, summarise, trimWindow, type PerfView } from "../renderer/utils/perfStats";

describe("perf window", () => {
  it("trims samples older than the window", () => {
    const s = [{ at: 0, cpuMs: 1 }, { at: 1500, cpuMs: 1 }, { at: 2500, cpuMs: 1 }];
    expect(trimWindow(s, 2600).map((x) => x.at)).toEqual([1500, 2500]);
  });
  it("summarises rate, mean and p95", () => {
    const s = Array.from({ length: 21 }, (_, i) => ({ at: i * 100, cpuMs: i === 20 ? 20 : 2 }));
    const r = summarise(s)!;
    expect(r.rendersPerSec).toBeCloseTo(10);
    expect(r.cpuMeanMs).toBeCloseTo((2 * 20 + 20) / 21);
    expect(r.cpuP95Ms).toBe(2);
    expect(r.gpuMeanMs).toBeUndefined();
  });
  it("averages GPU time over the samples that have it", () => {
    const r = summarise([{ at: 0, cpuMs: 1 }, { at: 10, cpuMs: 1, gpuMs: 4 }, { at: 20, cpuMs: 1, gpuMs: 6 }])!;
    expect(r.gpuMeanMs).toBe(5);
  });
  it("handles empty and single samples", () => {
    expect(summarise([])).toBeNull();
    expect(summarise([{ at: 5, cpuMs: 3 }])!.rendersPerSec).toBe(0);
  });
});

describe("qualityDelta", () => {
  const a = { totalVideoFrames: 100, droppedVideoFrames: 2, at: 1000 };
  it("computes fps and drops", () => {
    expect(qualityDelta(a, { totalVideoFrames: 148, droppedVideoFrames: 6, at: 3000 })).toEqual({ presentedFps: 24, dropped: 4, droppedPerSec: 2 });
  });
  it("rejects resets and zero time", () => {
    expect(qualityDelta(a, { totalVideoFrames: 5, droppedVideoFrames: 0, at: 2000 })).toBeNull();
    expect(qualityDelta(a, { ...a })).toBeNull();
  });
});

describe("formatPerfLines", () => {
  const base: PerfView = { render: null, effectOn: false, video: null, canvas: null, mode: "native", decode: null, ffmpegDecodes: false, app: null };
  it("shows placeholders and video counters only with the effect off", () => {
    const l = formatPerfLines(base);
    expect(l.head).toEqual([["FPS", "--"], ["CPU", "--"], ["RAM", "--"]]);
    expect(l.detail[0]).toBe("EFFECT OFF");
    expect(l.detail.some((x) => x.startsWith("DRAW"))).toBe(false);
  });
  it("heads with FPS, app CPU and RAM", () => {
    const l = formatPerfLines({
      ...base, video: { presentedFps: 29.97, dropped: 0, droppedPerSec: 0 },
      app: { cpuPercent: 34.4, ramMb: 411.6, gpuRamMb: 180.2 },
    });
    expect(l.head).toEqual([["FPS", "30.0"], ["CPU", "34%"], ["RAM", "412 MB"], ["GPU RAM", "180 MB"]]);
  });
  it("leaves out GPU RAM when there is no GPU process", () => {
    const l = formatPerfLines({ ...base, app: { cpuPercent: 0, ramMb: 100, gpuRamMb: null } });
    expect(l.head.some(([k]) => k.startsWith("GPU"))).toBe(false);
  });
  it("shows render, draw times and the ffmpeg note in the detail", () => {
    const l = formatPerfLines({
      ...base, effectOn: true, mode: "transcode", decode: "SW", canvas: "1920x1080", ffmpegDecodes: true,
      render: { rendersPerSec: 24, cpuMeanMs: 1.25, cpuP95Ms: 2, gpuMeanMs: 6.5 },
      video: { presentedFps: 24, dropped: 3, droppedPerSec: 0.5 },
    }).detail;
    expect(l).toContain("RENDER 24.0/S");
    expect(l).toContain("DRAW 1.3 P95 2.0 MS");
    expect(l).toContain("DRAW GPU 6.5 MS");
    expect(l).toContain("DROPPED 3 (0.5/S)");
    expect(l).toContain("MODE TRANSCODE");
    expect(l).toContain("FFMPEG DECODES SRC ON CPU");
  });
  it("says DRAW GPU N/A when no timer exists", () => {
    const l = formatPerfLines({ ...base, effectOn: true, render: { rendersPerSec: 1, cpuMeanMs: 1, cpuP95Ms: 1 } });
    expect(l.detail).toContain("DRAW GPU N/A");
  });
});

describe("contentTypeFor", () => {
  it("maps ffprobe codec names", () => {
    expect(contentTypeFor("h264")).toBe('video/mp4; codecs="avc1.640028"');
    expect(contentTypeFor("vp9", "video/webm")).toBe('video/webm; codecs="vp09.00.10.08"');
    expect(contentTypeFor("av1", "video/webm")).toBe('video/webm; codecs="av01.0.08M.08"');
    expect(contentTypeFor("HEVC")).toContain("hvc1");
  });
  it("is null for unknown codecs and the transcode type is H.264 MP4", () => {
    expect(contentTypeFor("prores")).toBeNull();
    expect(TRANSCODE_CONTENT_TYPE).toContain("avc1");
  });
});
