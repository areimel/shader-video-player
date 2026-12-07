/** Representative MIME types for asking mediaCapabilities about decoding (ffprobe codec name -> codecs string). */

const CODECS: Record<string, { mime: string; codecs: string }> = {
  h264: { mime: "video/mp4", codecs: "avc1.640028" },
  hevc: { mime: "video/mp4", codecs: "hvc1.1.6.L120.B0" },
  vp9: { mime: "video/webm", codecs: "vp09.00.10.08" },
  vp8: { mime: "video/webm", codecs: "vp8" },
  av1: { mime: "video/mp4", codecs: "av01.0.08M.08" },
};

/** Fragmented MP4 with H.264 is what the app's transcode and remux sessions serve. */
export const TRANSCODE_CONTENT_TYPE = `video/mp4; codecs="${CODECS.h264.codecs}"`;

/** Content type for a source codec, using the plan's container (`mime`, e.g. "video/webm") when it is a known one. Null for unknown codecs. */
export function contentTypeFor(videoCodec: string, planMime = ""): string | null {
  const c = CODECS[videoCodec.toLowerCase()];
  if (!c) return null;
  const container = /^video\/(mp4|webm)\b/.exec(planMime)?.[0] ?? c.mime;
  return `${container}; codecs="${c.codecs}"`;
}
