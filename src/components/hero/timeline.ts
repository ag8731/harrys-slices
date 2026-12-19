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

/** How far the cheese has melted into pools: 0 separate pieces, 1 fully molten. */
export function cheeseMelt(p: number): number {
  return smooth(range(bakeAmount(p), 0.05, 0.75));
}

// ---------------------------------------------------------------- squash & stretch

/**
 * Cartoon squash (< 0) and stretch (> 0) of the dough: a little crouch before
 * the toss, stretched while it flies fast (launch and catch), round at the top
 * of the arc, then a squash as it lands back on the counter.
 */
export function doughSquash(p: number): number {
  const knead = stageProgress(p, 'knead');
  const toss = stageProgress(p, 'toss');
  const stretch = stageProgress(p, 'stretch');
  if (toss > 0 && toss < 1) {
    const speed = Math.abs(1 - 2 * toss);
    const ramp = smooth(range(toss, 0, 0.06)) * (1 - smooth(range(toss, 0.94, 1)));
    return 0.24 * speed * speed * ramp;
  }
  if (stretch > 0 && stretch < 0.14) return -0.22 * Math.sin(Math.PI * range(stretch, 0, 0.14));
  if (knead > 0.94 && knead < 1) return -0.14 * Math.sin(Math.PI * range(knead, 0.94, 1));
  return 0;
}

/**
 * A topping dropping onto the pie over d in [0, 1]: it falls for most of the
 * time (fall goes 1 -> 0), then lands with a squash (0 -> ~0.3 -> 0) and settles.
 */
export function dropState(d: number): { fall: number; squash: number } {
  const air = range(d, 0, 0.72);
  const settle = range(d, 0.72, 1);
  return { fall: 1 - air * air, squash: 0.8 * Math.sin(Math.PI * settle) * (1 - settle) };
}

// ---------------------------------------------------------------- pizza + peel

export const OVEN_Z = -5;
export const OVEN_FLOOR_Y = 0.05;
/** Where the pizza sits inside the oven (a bit in front of center, away from the fire). */
export const PIZZA_IN_OVEN_Z = OVEN_Z + 0.25;
/** Peel blade thickness. The peel's origin is the underside of its blade, so a pizza on it sits this much higher. */
export const PEEL_THICK = 0.03;
/** Each turn of the pie during the bake (the caption: "a quarter turn, then another"). */
export const BAKE_TURN = Math.PI / 2;
const PEEL_HALF = 1.05; // half the blade's length
const PIZZA_R = 1;
const PEEL_OFFSCREEN_Z = 4.2;
/** Front edge of the stone landing in front of the oven mouth (matches Oven.tsx). */
export const LANDING_FRONT_Z = OVEN_Z + 3.35;
/**
 * Where the peel waits between turns: pulled back through the mouth until its
 * blade is just below the bottom of the frame while the camera looks into the oven.
 */
const PEEL_PARK_Z = OVEN_Z + 3.8;

export interface Pose {
  position: Vec3;
  rotation: Vec3;
  visible: boolean;
}

/**
 * Height the peel rests at when slid flat along the work surfaces, given where
 * its blade's center is: the oven floor and landing, or the counter once the
 * whole blade has cleared the landing's front edge.
 */
export function hearthY(peelZ: number): number {
  const clear = LANDING_FRONT_Z + PEEL_HALF;
  return lerp(OVEN_FLOOR_Y, 0, smooth(range(peelZ, clear, clear + 0.2)));
}

/** 0..1: how far a peel blade has slid under a pizza (0 = not touching, 1 = front edge past the pie's center). */
function peelUnder(peelZ: number, pizzaZ: number): number {
  return smooth(range(pizzaZ + PIZZA_R - (peelZ - PEEL_HALF), 0, PIZZA_R));
}

/** The two quarter turns during the bake: when the peel is under the pie, and how far it has turned. */
const TURNS = [
  { in: [0.12, 0.22], spin: [0.22, 0.38], out: [0.38, 0.48] },
  { in: [0.58, 0.68], spin: [0.68, 0.84], out: [0.84, 0.94] },
] as const;

function bakeTurns(bake: number): { peelZ: number; wiggle: number; turned: number } {
  let peelZ = PEEL_PARK_Z;
  let wiggle = 0;
  let turned = 0;
  for (const t of TURNS) {
    const spin = range(bake, t.spin[0], t.spin[1]);
    turned += smooth(spin);
    if (bake >= t.in[0] && bake < t.out[1]) {
      const going = easeInOut(range(bake, t.in[0], t.in[1]));
      const back = easeInOut(range(bake, t.out[0], t.out[1]));
      peelZ = lerp(PEEL_PARK_Z, PIZZA_IN_OVEN_Z, going - back);
      // A little back-and-forth of the wrists while the pie spins on the blade.
      wiggle = Math.sin(spin * Math.PI * 2) * 0.07;
    }
  }
  return { peelZ, wiggle, turned: turned * BAKE_TURN };
}

export function pizzaPose(p: number): Pose {
  const toss = stageProgress(p, 'toss');
  const oven = stageProgress(p, 'oven');
  const bake = stageProgress(p, 'bake');
  const out = stageProgress(p, 'out');
  const peel = peelPose(p);
  const onPeel = (tilt = 0, yaw = 0): Pose => ({
    position: [peel.position[0], peel.position[1] + PEEL_THICK, peel.position[2]],
    rotation: [tilt, yaw, 0],
    visible: true,
  });
  /** Resting on a surface, lifted onto the blade as the peel slides underneath. */
  const resting = (y: number, z: number, yaw: number): Pose => ({
    position: [0, y + PEEL_THICK * (peel.visible ? peelUnder(peel.position[2], z) : 0), z],
    rotation: [0, yaw, 0],
    visible: true,
  });

  if (out > 0) {
    if (out < 0.2) return resting(OVEN_FLOOR_Y, PIZZA_IN_OVEN_Z, 2 * BAKE_TURN);
    return onPeel(peel.rotation[0], 2 * BAKE_TURN);
  }
  if (bake > 0) return resting(OVEN_FLOOR_Y, PIZZA_IN_OVEN_Z, bakeTurns(bake).turned);
  if (oven > 0) {
    if (oven < 0.25) return resting(0, 0, 0);
    if (oven < 0.85) return onPeel();
    return resting(OVEN_FLOOR_Y, PIZZA_IN_OVEN_Z, 0);
  }
  if (toss > 0 && toss < 1) {
    const t = toss;
    return {
      position: [0, tossHeight(t), 0],
      rotation: [Math.sin(Math.PI * t) * 0.35, easeInOut(t) * Math.PI * 4, Math.sin(Math.PI * t * 2) * 0.12],
      visible: true,
    };
  }
  return { position: [0, 0, 0], rotation: [0, 0, 0], visible: true };
}

/** The peel always slides flat along whatever surface it's over, never through it. */
export function peelPose(p: number): Pose {
  const oven = stageProgress(p, 'oven');
  const bake = stageProgress(p, 'bake');
  const out = stageProgress(p, 'out');
  const sliding = (z: number, yaw = 0): Pose => ({ position: [0, hearthY(z), z], rotation: [0, yaw, 0], visible: true });

  if (out > 0) {
    if (out < 0.2) return sliding(lerp(PEEL_PARK_Z, PIZZA_IN_OVEN_Z, easeInOut(range(out, 0, 0.2))));
    if (out < 0.3) {
      const t = easeInOut(range(out, 0.2, 0.3));
      return { position: [0, lerp(OVEN_FLOOR_Y, 0.22, t), PIZZA_IN_OVEN_Z], rotation: [0, 0, 0], visible: true };
    }
    const t = smooth(range(out, 0.3, 0.72));
    const tilt = smooth(range(out, 0.6, 0.85)) * -0.12;
    return { position: [0, lerp(0.22, 0.42, t), lerp(PIZZA_IN_OVEN_Z, 0.35, t)], rotation: [tilt, 0, 0], visible: true };
  }

  if (bake > 0) {
    const { peelZ, wiggle } = bakeTurns(bake);
    return sliding(peelZ, wiggle);
  }

  if (oven > 0) {
    if (oven < 0.25) return sliding(lerp(PEEL_OFFSCREEN_Z, 0, easeInOut(range(oven, 0, 0.25))));
    if (oven < 0.38) {
      const t = easeInOut(range(oven, 0.25, 0.38));
      return { position: [0, lerp(0, 0.3, t), 0], rotation: [0, 0, 0], visible: true };
    }
    if (oven < 0.85) {
      const tz = smooth(range(oven, 0.38, 0.8));
      const ty = smooth(range(oven, 0.55, 0.82));
      return { position: [0, lerp(0.3, OVEN_FLOOR_Y, ty), lerp(0, PIZZA_IN_OVEN_Z, tz)], rotation: [0, 0, 0], visible: true };
    }
    // Slide the peel back to just in front of the pie, leaving it on the oven floor.
    return sliding(lerp(PIZZA_IN_OVEN_Z, PEEL_PARK_Z, easeInOut(range(oven, 0.85, 1))));
  }
  return { position: [0, 0, PEEL_OFFSCREEN_Z], rotation: [0, 0, 0], visible: false };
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

/** The camera keys are framed for screens at least this wide (width / height). */
export const FRAMED_ASPECT = 1.1;
const MAX_FIT = 2.4;

/**
 * How much further back the camera sits than its keyframe on a narrow screen,
 * so the same width of scene (the whole pie) still fits across a portrait phone.
 * 1 on anything at least FRAMED_ASPECT wide.
 */
export function portraitFit(aspect: number): number {
  return Math.min(MAX_FIT, Math.max(1, FRAMED_ASPECT / Math.max(aspect, 1e-3)));
}

/** Height of the dough above the counter at toss progress t (a simple throw-and-catch arc). */
export function tossHeight(t: number): number {
  return 1.7 * 4 * t * (1 - t);
}

/**
 * During the toss the camera drops low and pulls back while tilting up to follow
 * the dough: it stays in shot, and seen from below the throw reads big. Both
 * offsets are zero at the start and end of the toss, so the keyframes either
 * side still line up.
 */
function tossOffset(p: number): { position: Vec3; target: Vec3 } {
  const t = stageProgress(p, 'toss');
  if (t <= 0 || t >= 1) return { position: [0, 0, 0], target: [0, 0, 0] };
  const s = Math.sin(Math.PI * t);
  return { position: [0.3 * s, -0.75 * s, 0.6 * s], target: [0, 0.88 * tossHeight(t) + 0.08 * s, 0] };
}

export function cameraAt(p: number): { position: Vec3; target: Vec3 } {
  const base = keyframedCamera(p);
  const toss = tossOffset(p);
  return {
    position: [base.position[0] + toss.position[0], base.position[1] + toss.position[1], base.position[2] + toss.position[2]],
    target: [base.target[0] + toss.target[0], base.target[1] + toss.target[1], base.target[2] + toss.target[2]],
  };
}

function keyframedCamera(p: number): { position: Vec3; target: Vec3 } {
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
