import { describe, expect, it } from 'vitest';
import {
  CAMERA_KEYS,
  BAKE_TURN,
  OVEN_FLOOR_Y,
  PEEL_THICK,
  hearthY,
  PIZZA_IN_OVEN_Z,
  STAGES,
  bakeAmount,
  cameraAt,
  cheeseMelt,
  doughShape,
  doughSquash,
  dropState,
  kneadState,
  peelPose,
  pizzaPose,
  portraitFit,
  FRAMED_ASPECT,
  stageAt,
  stageProgress,
} from './timeline';

describe('STAGES', () => {
  it('cover 0..1 contiguously in the planned order', () => {
    expect(STAGES.map((s) => s.id)).toEqual(['knead', 'toss', 'stretch', 'sauce', 'cheese', 'toppings', 'oven', 'bake', 'out']);
    expect(STAGES[0].start).toBe(0);
    expect(STAGES[STAGES.length - 1].end).toBe(1);
    for (let i = 1; i < STAGES.length; i++) expect(STAGES[i].start).toBe(STAGES[i - 1].end);
  });
});

describe('stageAt', () => {
  it('finds the stage and local progress', () => {
    expect(stageAt(0).stage.id).toBe('knead');
    expect(stageAt(0.37).stage.id).toBe('sauce');
    expect(stageAt(0.37).local).toBeCloseTo(0.5);
    expect(stageAt(1).stage.id).toBe('out');
    expect(stageAt(1.5).stage.id).toBe('out');
    expect(stageAt(-1).stage.id).toBe('knead');
  });

  it('stageProgress clamps outside the stage', () => {
    expect(stageProgress(0.1, 'bake')).toBe(0);
    expect(stageProgress(0.95, 'bake')).toBe(1);
  });
});

describe('dough', () => {
  it('goes from ball to pizza and never shrinks back', () => {
    expect(doughShape(0)).toBe(0);
    expect(doughShape(0.32)).toBeCloseTo(1);
    let prev = -1;
    for (let p = 0; p <= 1; p += 0.005) {
      const s = doughShape(p);
      expect(s).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = s;
    }
  });

  it('kneads with a clean ball at the start and end', () => {
    expect(kneadState(0).squash).toBe(0);
    expect(kneadState(0.12).squash).toBe(0);
    const peak = Math.max(...Array.from({ length: 100 }, (_, i) => kneadState((i / 100) * 0.12).squash));
    expect(peak).toBeGreaterThan(0.9);
  });

  it('bakes only in the oven', () => {
    expect(bakeAmount(0.79)).toBe(0);
    expect(bakeAmount(0.95)).toBe(1);
  });
});

describe('pizza and peel', () => {
  it('pizza rests on the counter, goes into the oven, and comes out on the peel', () => {
    expect(pizzaPose(0.5).position).toEqual([0, 0, 0]);
    const inOven = pizzaPose(0.842).position; // bake, between the two turns, resting on the floor
    expect(inOven[1]).toBeCloseTo(OVEN_FLOOR_Y);
    expect(inOven[2]).toBeCloseTo(PIZZA_IN_OVEN_Z);
    const end = pizzaPose(1).position;
    expect(end[2]).toBeGreaterThan(0);
  });

  it('pizza rides on the peel while it moves (no teleporting)', () => {
    for (let p = 0.66; p <= 1; p += 0.002) {
      const a = pizzaPose(p).position;
      const b = pizzaPose(p + 0.002).position;
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.5);
    }
  });

  it('peel is hidden before the oven stage, then stays to turn and fetch the pie', () => {
    expect(peelPose(0.3).visible).toBe(false);
    expect(peelPose(0.7).visible).toBe(true);
    expect(peelPose(0.84).visible).toBe(true);
    expect(peelPose(1).visible).toBe(true);
  });

  it('peel never sinks below the counter, landing or oven floor', () => {
    for (let p = 0.66; p <= 1; p += 0.001) {
      const [, y, z] = peelPose(p).position;
      expect(y).toBeGreaterThanOrEqual(hearthY(z) - 1e-9);
    }
  });

  it('pie turns a quarter turn, then another, during the bake', () => {
    const yaw = (p: number) => pizzaPose(p).rotation[1];
    expect(yaw(0.8)).toBeCloseTo(0);
    expect(yaw(0.842)).toBeCloseTo(BAKE_TURN);
    expect(yaw(0.88)).toBeCloseTo(2 * BAKE_TURN);
    expect(yaw(1)).toBeCloseTo(2 * BAKE_TURN);
  });

  it('pie sits on the peel blade, not inside it', () => {
    // While being carried in, the pie rests exactly on top of the blade.
    const p = 0.75;
    expect(pizzaPose(p).position[1]).toBeCloseTo(peelPose(p).position[1] + PEEL_THICK);
  });
});

describe('cameraAt', () => {
  it('hits keyframes exactly and is continuous', () => {
    for (const key of CAMERA_KEYS) cameraAt(key.p).position.forEach((v, i) => expect(v).toBeCloseTo(key.position[i]));
    for (let p = 0; p < 1; p += 0.001) {
      const a = cameraAt(p).position;
      const b = cameraAt(p + 0.001).position;
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.1);
    }
  });
});

describe('cheeseMelt', () => {
  it('stays solid until the bake, then melts fully', () => {
    expect(cheeseMelt(0.5)).toBe(0);
    expect(cheeseMelt(0.79)).toBe(0);
    expect(cheeseMelt(0.84)).toBeGreaterThan(0);
    expect(cheeseMelt(0.84)).toBeLessThan(1);
    expect(cheeseMelt(0.9)).toBe(1);
  });
});

describe('doughSquash', () => {
  it('is neutral outside the toss and its landing', () => {
    expect(doughSquash(0)).toBe(0);
    expect(doughSquash(0.3)).toBe(0);
    expect(doughSquash(0.6)).toBe(0);
  });

  it('crouches before the toss, stretches in flight and is round at the top of the arc', () => {
    expect(doughSquash(0.118)).toBeLessThan(0);
    expect(doughSquash(0.135)).toBeGreaterThan(0.1);
    expect(doughSquash(0.17)).toBeCloseTo(0, 5);
  });

  it('squashes as it lands', () => {
    expect(doughSquash(0.227)).toBeLessThan(-0.1);
  });

  it('never jumps between stage boundaries', () => {
    for (let p = 0.1; p < 0.25; p += 0.0005) {
      expect(Math.abs(doughSquash(p + 0.0005) - doughSquash(p))).toBeLessThan(0.05);
    }
  });
});

describe('dropState', () => {
  it('falls, lands with a squash, then settles flat', () => {
    expect(dropState(0)).toEqual({ fall: 1, squash: 0 });
    expect(dropState(0.72).fall).toBe(0);
    expect(dropState(0.8).squash).toBeGreaterThan(0.2);
    expect(dropState(1)).toEqual({ fall: 0, squash: 0 });
  });
});

describe('portraitFit', () => {
  it('leaves landscape framing alone', () => {
    expect(portraitFit(16 / 9)).toBe(1);
    expect(portraitFit(FRAMED_ASPECT)).toBe(1);
  });

  it('backs off on portrait screens so the same scene width fits across', () => {
    const phone = 440 / 800;
    expect(portraitFit(phone) * phone).toBeCloseTo(FRAMED_ASPECT);
    expect(portraitFit(0.75)).toBeLessThan(portraitFit(phone));
  });

  it('is capped for absurdly narrow windows', () => {
    expect(portraitFit(0.05)).toBeLessThanOrEqual(2.4);
    expect(Number.isFinite(portraitFit(0))).toBe(true);
  });
});
