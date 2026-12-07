import { describe, expect, it } from "vitest";
import { ANIMATION_MIN_INTERVAL, clampDelta, hasActiveAnimation, mediaPosition, shouldLoop, shouldRender } from "../../renderer/shader/gl/renderPolicy";
import { formatShaderError } from "../../renderer/shader/gl/shaderError";

describe("render policy", () => {
  const params = [{ id: "flicker", animated: true }, { id: "gain" }];

  it("detects active animation only for animated, non-zero params", () => {
    expect(hasActiveAnimation(params, { flicker: 0, gain: 1 })).toBe(false);
    expect(hasActiveAnimation(params, { flicker: 0.2 })).toBe(true);
    expect(hasActiveAnimation(params, { gain: 1 })).toBe(false);
  });

  const base = { dirty: false, playing: true, animating: true, sinceLastRender: 0 };

  it("renders when dirty regardless of the interval", () => {
    expect(shouldRender({ ...base, dirty: true, playing: false, animating: false })).toBe(true);
    expect(shouldRender({ ...base, dirty: true })).toBe(true);
  });

  it("renders animation alone only after the minimum interval", () => {
    expect(shouldRender({ ...base, sinceLastRender: 0.016 })).toBe(false);
    expect(shouldRender({ ...base, sinceLastRender: 0.033 })).toBe(false); // 30 fps video frames come sooner
    expect(shouldRender({ ...base, sinceLastRender: ANIMATION_MIN_INTERVAL })).toBe(true);
    expect(shouldRender({ ...base, sinceLastRender: 0.05 })).toBe(true);
    expect(shouldRender({ ...base, sinceLastRender: Infinity })).toBe(true);
  });

  it("never renders on animation alone before the interval (a 33 ms tick must wait for a 24 fps frame)", () => {
    expect(shouldRender({ ...base, sinceLastRender: 1 / 30 })).toBe(false);
    expect(shouldRender({ ...base, sinceLastRender: ANIMATION_MIN_INTERVAL - 0.001 })).toBe(false);
    expect(shouldRender({ ...base, sinceLastRender: 0.05 })).toBe(true);
  });

  it("never renders when paused or not animating and clean", () => {
    expect(shouldRender({ ...base, playing: false, sinceLastRender: 10 })).toBe(false);
    expect(shouldRender({ ...base, animating: false, sinceLastRender: 10 })).toBe(false);
  });

  it("loops while dirty, or playing with animation; idles otherwise", () => {
    expect(shouldLoop({ ...base, dirty: true, playing: false, animating: false })).toBe(true);
    expect(shouldLoop(base)).toBe(true);
    expect(shouldLoop({ ...base, playing: false })).toBe(false);
    expect(shouldLoop({ ...base, animating: false })).toBe(false);
  });

  it("clamps the frame delta", () => {
    expect(clampDelta(5)).toBe(0.1);
    expect(clampDelta(-1)).toBe(0);
    expect(clampDelta(0.016)).toBe(0.016);
  });
});

describe("formatShaderError", () => {
  it("names the pass and shows numbered lines around the error", () => {
    const src = ["#version 300 es", "void main() {", "  foo();", "}"].join("\n");
    const msg = formatShaderError("glowH", "fragment shader compile", "ERROR: 0:3: 'foo' : no matching function", src);
    expect(msg).toContain('Pass "glowH"');
    expect(msg).toContain("> 3 |   foo();");
    expect(msg).toContain("  2 | void main() {");
  });
});

describe("mediaPosition", () => {
  it("leaves native playback unchanged", () => {
    expect(mediaPosition(0, 12.5)).toBe(12.5);
  });
  it("adds the transcode start offset, playing or paused", () => {
    expect(mediaPosition(1800, 2)).toBe(1802);
    expect(mediaPosition(1800, 0)).toBe(1800);
  });
});
