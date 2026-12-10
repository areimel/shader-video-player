import { useCallback, useEffect, useRef, useState } from "react";
import type { RenderListener } from "../shader/gl/effectRenderer";
import type { PerfMetrics } from "../../shared/types";
import type { PlaybackPlan } from "../types/player";
import { TRANSCODE_CONTENT_TYPE, contentTypeFor } from "../utils/codecMime";
import {
  formatPerfLines, qualityDelta, summarise, trimWindow,
  type PerfLines, type PerfView, type QualitySnapshot, type RenderSample,
} from "../utils/perfStats";

interface Options {
  active: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  plan: PlaybackPlan;
  effectOn: boolean;
}

declare global {
  interface Window { __svpPerf?: PerfView | null }
}

const EMPTY_LINES: PerfLines = { head: [], detail: [] };

function modeName(plan: PlaybackPlan): string {
  return plan.mode === "native" ? "native" : plan.remuxOnly ? "remux" : "transcode";
}

/** Ask the browser whether it would decode this stream power-efficiently (a hint for hardware decode). */
async function decodeVerdict(contentType: string | null, plan: PlaybackPlan): Promise<string | null> {
  if (!contentType) return null;
  const { width, height, fps, bitrate } = plan.info;
  try {
    const info = await navigator.mediaCapabilities.decodingInfo({
      type: "file",
      video: { contentType, width: width || 1280, height: height || 720, bitrate: Math.max(bitrate, 1), framerate: fps || 30 },
    });
    return info.supported ? (info.powerEfficient ? "HW (likely)" : "SW") : "UNSUPPORTED";
  } catch {
    return null;
  }
}

/**
 * Performance monitor data. Idle unless `active`: no listener on the renderer, no timer, no IPC. Render samples arrive
 * through `onRender` (null while idle or with the effect off); everything else is read once a second, including the
 * app's CPU and RAM from main (one request at a time; the answer shows on the next tick).
 */
export function usePerfStats({ active, videoRef, plan, effectOn }: Options): { onRender: RenderListener | null; lines: PerfLines } {
  const samples = useRef<RenderSample[]>([]);
  const [lines, setLines] = useState<PerfLines>(EMPTY_LINES);
  const onRender = useCallback<RenderListener>((s) => { samples.current.push({ at: performance.now(), ...s }); }, []);

  useEffect(() => {
    if (!active) { window.__svpPerf = null; return; }
    samples.current = [];
    let prev: QualitySnapshot | null = null;
    let decode: string | null = null;
    let app: PerfMetrics | null = null;
    let asking = false;
    let cancelled = false;
    // A remux only rewraps the stream: the browser still decodes the source codec, ffmpeg decodes nothing.
    const transcoded = plan.mode === "transcode" && !plan.remuxOnly;
    const contentType = transcoded ? TRANSCODE_CONTENT_TYPE : contentTypeFor(plan.info.videoCodec, plan.mime);
    void decodeVerdict(contentType, plan).then((d) => { decode = d; });

    const askMetrics = () => {
      if (asking) return;
      asking = true;
      window.player.getPerfMetrics()
        .then((m) => { if (!cancelled) app = m; })
        .catch(() => { /* stays at the last answer */ })
        .finally(() => { asking = false; });
    };

    const poll = () => {
      askMetrics();
      const video = videoRef.current;
      const now = performance.now();
      samples.current = trimWindow(samples.current, now);
      let cur: QualitySnapshot | null = null;
      if (video) {
        const q = video.getVideoPlaybackQuality();
        cur = { totalVideoFrames: q.totalVideoFrames, droppedVideoFrames: q.droppedVideoFrames, at: now };
      }
      const canvas = effectOn ? document.querySelector<HTMLCanvasElement>("canvas.shader-canvas") : null;
      const view: PerfView = {
        effectOn,
        render: effectOn ? summarise(samples.current) : null,
        video: prev && cur && !video?.paused ? qualityDelta(prev, cur) : null,
        canvas: canvas ? `${canvas.width}x${canvas.height}` : null,
        mode: modeName(plan),
        decode,
        ffmpegDecodes: transcoded,
        app,
      };
      prev = cur;
      window.__svpPerf = view;
      if (!cancelled) setLines(formatPerfLines(view));
    };
    poll();
    const id = window.setInterval(poll, 1000);
    return () => { cancelled = true; window.clearInterval(id); window.__svpPerf = null; };
  }, [active, videoRef, plan, effectOn]);

  return { onRender: active && effectOn ? onRender : null, lines };
}
