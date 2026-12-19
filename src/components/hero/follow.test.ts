import { describe, expect, it } from 'vitest';
import { FOLLOW, followStep } from './follow';

const run = (from: number, to: number, seconds: number, fps = 60) => {
  let p = from;
  for (let i = 0; i < seconds * fps; i++) p = followStep(p, to, 1 / fps);
  return p;
};

describe('followStep', () => {
  it('eases small scrolls in quickly', () => {
    expect(run(0.5, 0.52, 0.5)).toBeGreaterThan(0.515); // most of the way in half a second
    expect(run(0.5, 0.52, 1)).toBe(0.52); // and settled exactly within a second
  });

  it('never plays faster than the speed cap on a big jump', () => {
    let p = 0;
    for (let i = 0; i < 60; i++) {
      const next = followStep(p, 1, 1 / 60);
      expect(next - p).toBeLessThanOrEqual(FOLLOW.maxSpeed / 60 + 1e-12);
      p = next;
    }
    // After 1 s of a full-length fling it has covered at most maxSpeed of the animation...
    expect(p).toBeLessThanOrEqual(FOLLOW.maxSpeed + 1e-9);
    // ...and it still arrives, a little after the 3 s minimum.
    expect(run(0, 1, 4)).toBeCloseTo(1, 3);
  });

  it('works backwards too and lands exactly on the target', () => {
    expect(run(1, 0, 4)).toBe(0);
  });

  it('ignores zero-length frames', () => {
    expect(followStep(0.3, 0.9, 0)).toBe(0.3);
  });
});
