/** Pure decisions for the render loop. */

export interface AnimatedParam { id: string; animated?: boolean }

export function hasActiveAnimation(params: readonly AnimatedParam[], values: Readonly<Record<string, number>>): boolean {
  return params.some((p) => p.animated === true && (values[p.id] ?? 0) !== 0);
}

export interface LoopState {
  dirty: boolean;
  playing: boolean;
  animating: boolean;
  /** Seconds since the last render (Infinity if none yet). */
  sinceLastRender: number;
}

/** Animated parameters alone (no new video frame) render once this long has passed without a render while playing. */
export const ANIMATION_MIN_INTERVAL = 1 / 24;

/**
 * No early-check tolerance on purpose: rAF ticks land on display frames, so on 60 Hz the floor fires at the first tick
 * at or after 41.7 ms (50 ms, about 20 renders a second of animation alone). That stays past the frame interval of
 * any video of 24 fps or more, so the floor only adds renders for slower video or a stalled stream. A tolerance
 * would let a tick at 33 ms render just before a 24 fps frame arrives, doubling the renders.
 */

/** Keep the rAF loop alive: something is pending, or animation needs checking every frame while playing. */
export function shouldLoop(s: LoopState): boolean {
  return s.dirty || (s.playing && s.animating);
}

/**
 * Render when something changed (a new video frame marks dirty), or, while playing with an animated parameter,
 * when no render happened for the animation interval. Paused + clean = idle.
 */
export function shouldRender(s: LoopState): boolean {
  if (s.dirty) return true;
  return s.playing && s.animating && s.sinceLastRender >= ANIMATION_MIN_INTERVAL;
}

/**
 * `uTime` is the position in the media, not in the element: a restarted transcode stream (-ss) has timestamps
 * from 0, so its start offset is added back. Native playback has offset 0. Shaders that need a small phase wrap it.
 */
export function mediaPosition(startOffset: number, elementTime: number): number {
  return startOffset + elementTime;
}

/** Maximum frame delta reported to shaders, so a stall does not make animation jump. */
export const MAX_DELTA = 0.1;

export function clampDelta(seconds: number): number {
  return Math.min(MAX_DELTA, Math.max(0, seconds));
}
