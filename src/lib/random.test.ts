import { describe, expect, it } from 'vitest';
import { hashString, mulberry32, scatterInCircle, shuffle } from './random';

describe('mulberry32', () => {
  it('is deterministic for a seed and stays in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 200; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('hashString', () => {
  it('gives different seeds for different ids', () => {
    expect(hashString('vegan-margherita')).not.toBe(hashString('pesto-garden'));
  });
});

describe('scatterInCircle', () => {
  it('returns the requested count, all inside the radius', () => {
    const pts = scatterInCircle(mulberry32(7), 30, 0.7, 0.1);
    expect(pts).toHaveLength(30);
    for (const [x, y] of pts) expect(Math.hypot(x, y)).toBeLessThanOrEqual(0.7 + 1e-9);
  });

  it('keeps points apart when there is room', () => {
    const pts = scatterInCircle(mulberry32(3), 12, 0.7, 0.15);
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        expect(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1])).toBeGreaterThanOrEqual(0.15 - 1e-9);
      }
    }
  });

  it('still terminates when the spacing is impossible', () => {
    expect(scatterInCircle(mulberry32(1), 200, 0.5, 0.4)).toHaveLength(200);
  });
});

describe('shuffle', () => {
  it('keeps every element', () => {
    const out = shuffle(mulberry32(9), [1, 2, 3, 4, 5]);
    expect([...out].sort()).toEqual([1, 2, 3, 4, 5]);
  });
});
