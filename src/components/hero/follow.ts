/**
 * How the hero animation follows the scroll position. Small scrolls ease in quickly;
 * big jumps (a hard fling, dragging the scrollbar) are played as a speed-capped
 * fast-forward instead of skipping straight to the new frame.
 */
export interface FollowTuning {
  /** Ease time constant in seconds (~95% caught up after 3x this). */
  tau: number;
  /** Max playback speed, in whole-animation lengths per second. */
  maxSpeed: number;
  /** Min speed for the tail of the ease, so it actually lands instead of creeping forever. */
  minSpeed: number;
}

export const FOLLOW: FollowTuning = {
  tau: 0.22,
  // ≥ 3 s from first frame to last, however fast the page is scrolled.
  maxSpeed: 1 / 3,
  minSpeed: 0.05,
};

/** Advance `current` toward `target` over one frame of `dt` seconds. */
export function followStep(current: number, target: number, dt: number, tuning: FollowTuning = FOLLOW): number {
  const gap = target - current;
  if (gap === 0 || dt <= 0) return current;
  const dist = Math.abs(gap);
  const step = Math.min(
    dist, // never overshoot
    tuning.maxSpeed * dt,
    Math.max(dist * (1 - Math.exp(-dt / tuning.tau)), tuning.minSpeed * dt),
  );
  return step === dist ? target : current + Math.sign(gap) * step;
}
