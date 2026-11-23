import type { Size } from "./passTypes";

/**
 * Highest mip level worth building for a source that a pass samples with `areaSample`
 * (shader/glsl/common/resample.glsl; the two are a pair, keep them in step).
 *
 * The shader reads LOD = max(0, log2(widest) - 1), where `widest` is the larger of the source/target texel
 * ratios per axis (times the effect's picture scale, which is about 1; overscan and letterbox stay within
 * one level). Trilinear filtering reads floor(LOD) and floor(LOD) + 1, so the top level touched is
 * ceil(log2(ratio) - 1); one level of headroom for that picture scale gives ceil(log2(ratio)).
 * Clamped to the levels the texture has: floor(log2(max(w, h))).
 */
export function mipLevelsNeeded(source: Size, target: Size): number {
  const ratio = Math.max(source.width / Math.max(1, target.width), source.height / Math.max(1, target.height));
  const top = Math.floor(Math.log2(Math.max(1, source.width, source.height)));
  if (!(ratio > 1)) return 0;
  return Math.min(top, Math.ceil(Math.log2(ratio)));
}
