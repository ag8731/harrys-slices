/**
 * The whole hero animation is a pure function of one number: scroll progress
 * p in [0, 1]. Everything here is plain math so it can be unit tested and
 * shared by every part of the 3D scene.
 */

export type StageId = 'knead' | 'toss' | 'stretch' | 'sauce' | 'cheese' | 'toppings' | 'oven' | 'bake' | 'out';

export interface Stage {
  id: StageId;
  start: number;
  end: number;
}

export const STAGES: readonly Stage[] = [
  { id: 'knead', start: 0, end: 0.12 },
  { id: 'toss', start: 0.12, end: 0.22 },
  { id: 'stretch', start: 0.22, end: 0.32 },
  { id: 'sauce', start: 0.32, end: 0.42 },
  { id: 'cheese', start: 0.42, end: 0.52 },
  { id: 'toppings', start: 0.52, end: 0.66 },
  { id: 'oven', start: 0.66, end: 0.8 },
  { id: 'bake', start: 0.8, end: 0.88 },
  { id: 'out', start: 0.88, end: 1 },
];

export type Vec3 = [number, number, number];

// ---------------------------------------------------------------- helpers

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Map v from [a, b] to [0, 1], clamped. */
export const range = (v: number, a: number, b: number) => clamp01((v - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---------------------------------------------------------------- stages

export function stageById(id: StageId): Stage {
  return STAGES.find((s) => s.id === id)!;
}

/** 0..1 progress through one stage (0 before it starts, 1 after it ends). */
export function stageProgress(p: number, id: StageId): number {
  const s = stageById(id);
  return range(p, s.start, s.end);
}

export function stageIndexAt(p: number): number {
  const clamped = clamp01(p);
  const i = STAGES.findIndex((s) => clamped < s.end);
  return i === -1 ? STAGES.length - 1 : i;
}

export function stageAt(p: number): { index: number; stage: Stage; local: number } {
  const index = stageIndexAt(p);
  const stage = STAGES[index];
  return { index, stage, local: range(p, stage.start, stage.end) };
}

// ---------------------------------------------------------------- dough

/** 0 = round dough ball, 1 = fully stretched pizza base. */
export function doughShape(p: number): number {
  const knead = stageProgress(p, 'knead');
  const toss = stageProgress(p, 'toss');
  const stretch = stageProgress(p, 'stretch');
  if (stretch > 0) return lerp(0.55, 1, smooth(range(stretch, 0, 0.85)));
  if (toss > 0) return lerp(0.12, 0.55, smooth(toss));
  return lerp(0, 0.12, smooth(knead));
}

export const KNEADS = 3;

/** Squash/fold state of the dough ball while kneading. */
export function kneadState(p: number): { squash: number; turn: number; cycle: number; phase: number } {
  const k = stageProgress(p, 'knead');
  if (k <= 0 || k >= 1) return { squash: 0, turn: Math.floor(k) * KNEADS * (Math.PI / 2), cycle: 0, phase: 0 };
  // Leave a moment of stillness at the start so the first frame is a clean ball.
  const active = range(k, 0.06, 0.94) * KNEADS;
  const cycle = Math.min(Math.floor(active), KNEADS - 1);
  const phase = active - cycle;
  const squash = Math.sin(Math.PI * phase) ** 2;
  const turn = (cycle + smooth(range(phase, 0.55, 1))) * (Math.PI / 2);
  return { squash, turn, cycle, phase };
}

/** How done the pizza is: 0 raw, 1 leopard-spotted. */
export function bakeAmount(p: number): number {
  return smooth(range(stageProgress(p, 'bake'), 0.05, 0.9));
}

// ---------------------------------------------------------------- pizza + peel

export const OVEN_Z = -5;
export const OVEN_FLOOR_Y = 0.05;
/** Where the pizza sits inside the oven (a bit in front of center, away from the fire). */
export const PIZZA_IN_OVEN_Z = OVEN_Z + 0.25;
const PEEL_OFFSCREEN_Z = 4.2;
const PEEL_DROP = 0.016; // peel blade sits just under the dough

export interface Pose {
  position: Vec3;
  rotation: Vec3;
  visible: boolean;
}

export function pizzaPose(p: number): Pose {
  const toss = stageProgress(p, 'toss');
  const oven = stageProgress(p, 'oven');
  const bake = stageProgress(p, 'bake');
  const out = stageProgress(p, 'out');

  if (out > 0) {
    const peel = peelPose(p);
    const onPeel = out >= 0.2;
    if (!onPeel) return { position: [0, OVEN_FLOOR_Y, PIZZA_IN_OVEN_Z], rotation: [0, Math.PI * 0.75, 0], visible: true };
    return {
      position: [peel.position[0], peel.position[1] + PEEL_DROP, peel.position[2]],
      rotation: [peel.rotation[0], Math.PI * 0.75, 0],
      visible: true,
    };
  }
  if (bake > 0) {
    // The pizzaiolo turns the pie so it cooks evenly.
    return { position: [0, OVEN_FLOOR_Y, PIZZA_IN_OVEN_Z], rotation: [0, smooth(range(bake, 0.3, 0.7)) * Math.PI * 0.75, 0], visible: true };
  }
  if (oven > 0) {
    if (oven < 0.25) return { position: [0, 0, 0], rotation: [0, 0, 0], visible: true };
    if (oven < 0.85) {
      const peel = peelPose(p);
      return { position: [peel.position[0], peel.position[1] + PEEL_DROP, peel.position[2]], rotation: [0, 0, 0], visible: true };
    }
    return { position: [0, OVEN_FLOOR_Y, PIZZA_IN_OVEN_Z], rotation: [0, 0, 0], visible: true };
  }
  if (toss > 0 && toss < 1) {
    const t = toss;
    const height = 1.7 * 4 * t * (1 - t);
    return {
      position: [0, height, 0],
      rotation: [Math.sin(Math.PI * t) * 0.35, easeInOut(t) * Math.PI * 4, Math.sin(Math.PI * t * 2) * 0.12],
      visible: true,
    };
  }
  return { position: [0, 0, 0], rotation: [0, 0, 0], visible: true };
}

export function peelPose(p: number): Pose {
  const oven = stageProgress(p, 'oven');
  const out = stageProgress(p, 'out');
  const hidden: Pose = { position: [0, -PEEL_DROP, PEEL_OFFSCREEN_Z], rotation: [0, 0, 0], visible: false };

  if (out > 0) {
    if (out < 0.2) {
      const t = easeInOut(range(out, 0, 0.2));
      return { position: [0, OVEN_FLOOR_Y - PEEL_DROP, lerp(PEEL_OFFSCREEN_Z, PIZZA_IN_OVEN_Z, t)], rotation: [0, 0, 0], visible: true };
    }
    if (out < 0.3) {
      const t = easeInOut(range(out, 0.2, 0.3));
      return { position: [0, lerp(OVEN_FLOOR_Y - PEEL_DROP, 0.22, t), PIZZA_IN_OVEN_Z], rotation: [0, 0, 0], visible: true };
    }
    const t = smooth(range(out, 0.3, 0.72));
    const tilt = smooth(range(out, 0.6, 0.85)) * -0.12;
    return { position: [0, lerp(0.22, 0.42, t), lerp(PIZZA_IN_OVEN_Z, 0.35, t)], rotation: [tilt, 0, 0], visible: true };
  }

  if (oven > 0 && oven < 1) {
    if (oven < 0.25) {
      const t = easeInOut(range(oven, 0, 0.25));
      return { position: [0, -PEEL_DROP, lerp(PEEL_OFFSCREEN_Z, 0, t)], rotation: [0, 0, 0], visible: true };
    }
    if (oven < 0.38) {
      const t = easeInOut(range(oven, 0.25, 0.38));
      return { position: [0, lerp(-PEEL_DROP, 0.3, t), 0], rotation: [0, 0, 0], visible: true };
    }
    if (oven < 0.85) {
      const tz = smooth(range(oven, 0.38, 0.8));
      const ty = smooth(range(oven, 0.55, 0.82));
      return {
        position: [0, lerp(0.3, OVEN_FLOOR_Y - PEEL_DROP, ty), lerp(0, PIZZA_IN_OVEN_Z, tz)],
        rotation: [0, 0, 0],
        visible: true,
      };
    }
    // Slide the peel back out, leaving the pizza on the oven floor.
    const t = easeInOut(range(oven, 0.85, 1));
    return { position: [0, OVEN_FLOOR_Y - PEEL_DROP - 0.01, lerp(PIZZA_IN_OVEN_Z, PEEL_OFFSCREEN_Z, t)], rotation: [0, 0, 0], visible: t < 0.98 };
  }
  return hidden;
}

// ---------------------------------------------------------------- camera

interface CameraKey {
  p: number;
  position: Vec3;
  target: Vec3;
}

export const CAMERA_KEYS: readonly CameraKey[] = [
  { p: 0, position: [0, 1.35, 2.75], target: [0, 0.52, 0] },
  { p: 0.12, position: [0.35, 1.15, 2.2], target: [0, 0.35, 0] },
  { p: 0.17, position: [0.45, 1.45, 3.1], target: [0, 1.15, 0] },
  { p: 0.22, position: [0.2, 1.9, 2.7], target: [0, 0.2, 0] },
  { p: 0.32, position: [0, 2.55, 1.75], target: [0, 0, 0.05] },
  { p: 0.52, position: [0, 2.75, 1.3], target: [0, 0, 0.05] },
  { p: 0.66, position: [0, 2.6, 1.6], target: [0, 0, 0] },
  { p: 0.72, position: [2.1, 1.8, 1.7], target: [0, 0.35, -2.0] },
  { p: 0.79, position: [0.3, 0.8, -1.05], target: [0, 0.18, -4.75] },
  { p: 0.89, position: [0.25, 0.72, -1.35], target: [0, 0.15, -4.75] },
  // Follow the pie as it comes out on the peel...
  { p: 0.94, position: [1.1, 1.5, 1.2], target: [0, 0.4, -1.8] },
  // ...and settle on a hero shot while the finishing touches go on.
  { p: 0.985, position: [0, 2.55, 2.75], target: [0, 0.35, 0.3] },
  { p: 1, position: [0, 2.52, 2.72], target: [0, 0.35, 0.31] },
];

export function cameraAt(p: number): { position: Vec3; target: Vec3 } {
  const v = clamp01(p);
  for (let i = 0; i < CAMERA_KEYS.length - 1; i++) {
    const a = CAMERA_KEYS[i];
    const b = CAMERA_KEYS[i + 1];
    if (v <= b.p) {
      const t = smooth(range(v, a.p, b.p));
      return { position: lerp3(a.position, b.position, t), target: lerp3(a.target, b.target, t) };
    }
  }
  const last = CAMERA_KEYS[CAMERA_KEYS.length - 1];
  return { position: last.position, target: last.target };
}
