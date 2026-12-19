export type Rng = () => number;

/** Small, fast seeded PRNG so topping layouts are repeatable for a given seed. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a string hash, used to turn recipe ids into stable seeds. */
export function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type Point2 = [number, number];

/**
 * Dart-throwing scatter inside a circle. Tries to keep points `minDist` apart;
 * if the circle gets crowded it gradually relaxes the spacing so it always
 * returns exactly `count` points.
 */
export function scatterInCircle(rng: Rng, count: number, radius: number, minDist: number): Point2[] {
  const points: Point2[] = [];
  let spacing = minDist;
  let failures = 0;
  while (points.length < count) {
    const r = radius * Math.sqrt(rng());
    const a = rng() * Math.PI * 2;
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    const clear = points.every(([px, py]) => (px - x) ** 2 + (py - y) ** 2 >= spacing * spacing);
    if (clear) {
      points.push([x, y]);
      failures = 0;
    } else if (++failures > 60) {
      spacing *= 0.9;
      failures = 0;
    }
  }
  return points;
}

export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
