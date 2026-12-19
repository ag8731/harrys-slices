import * as THREE from 'three';
import { lerp, smooth } from '../timeline';

/**
 * The dough is one surface of revolution. Its 2D profile (radius, height) is
 * morphed between a round ball and a stretched pizza with a puffy crust, so
 * the same mesh can be kneaded, tossed, stretched and baked.
 */

export const PROFILE_POINTS = 72;
export const SEGMENTS = 128;
export const PIZZA_RADIUS = 1;
export const TOP_Y = 0.035;
/** Top surface of the melted cheese pools; baked toppings and finishes rest on this. */
export const MELT_Y = TOP_Y + 0.008;
/** Inner edge of the crust: sauce and toppings stay inside this. */
export const SAUCE_RADIUS = 0.76;

type P2 = [number, number];

function resample(poly: P2[], n: number): P2[] {
  const lengths = [0];
  for (let i = 1; i < poly.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
  }
  const total = lengths[lengths.length - 1];
  const out: P2[] = [];
  let seg = 1;
  for (let k = 0; k < n; k++) {
    const target = (k / (n - 1)) * total;
    while (seg < poly.length - 1 && lengths[seg] < target) seg++;
    const span = lengths[seg] - lengths[seg - 1] || 1;
    const t = Math.min(1, Math.max(0, (target - lengths[seg - 1]) / span));
    out.push([lerp(poly[seg - 1][0], poly[seg][0], t), lerp(poly[seg - 1][1], poly[seg][1], t)]);
  }
  return out;
}

export function ballProfile(n = PROFILE_POINTS, radius = 0.34): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i <= 64; i++) {
    const theta = (i / 64) * Math.PI;
    // Slightly squat with a flattened bottom, like a proofed dough ball.
    const r = radius * Math.sin(theta) * 1.06;
    const y = radius * (1 - Math.cos(theta)) * 0.86;
    pts.push([r, y]);
  }
  return resample(pts, n);
}

export function pizzaProfile(n = PROFILE_POINTS): { points: P2[]; crust: number[] } {
  const R = PIZZA_RADIUS;
  const cx = R - 0.12;
  const cy = 0.075;
  const rx = 0.12;
  const ry = 0.075;
  const pts: P2[] = [[0, 0], [cx, 0]];
  const endAngle = Math.PI + Math.asin((cy - TOP_Y) / ry);
  for (let i = 1; i <= 32; i++) {
    const a = -Math.PI / 2 + (i / 32) * (endAngle + Math.PI / 2);
    pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  pts.push([0, TOP_Y]);
  const points = resample(pts, n);
  // Crust weight: 1 on the raised rim, fading to 0 on the flat parts.
  const crust = points.map(([r, y]) => smooth(Math.min(1, Math.max(0, (r - (cx - rx * 0.9)) / (rx * 0.6)))) * (y > 0.002 || r > cx ? 1 : 0.5));
  return { points, crust };
}

const RAW = new THREE.Color('#f1dcb2');
const BAKED_TOP = new THREE.Color('#eccb92');
const BAKED_CRUST = new THREE.Color('#e0a861');

/**
 * Leopard-spot char map in (around, along-profile) UV space. Spots are drawn
 * as ellipses so they come out round on the actual crust surface.
 */
export function charTexture(): THREE.CanvasTexture {
  const { points, crust } = pizzaProfile();
  // Arc length along the profile, normalized like the v coordinate.
  const arc = [0];
  for (let j = 1; j < points.length; j++) arc.push(arc[j - 1] + Math.hypot(points[j][0] - points[j - 1][0], points[j][1] - points[j - 1][1]));
  const total = arc[arc.length - 1];
  const W = 2048;
  const H = 512;
  const pxPerUnitU = W / (2 * Math.PI * (PIZZA_RADIUS - 0.08));
  const pxPerUnitV = H / total;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  // Crust rows, weighted toward the top of the rim where the heat hits.
  const rows = points.map((_, j) => ({ v: j / (points.length - 1), w: crust[j] * (points[j][1] > 0.03 ? 1 : 0.35) })).filter((r) => r.w > 0.2);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const spot = (u: number, v: number, r: number, alpha: number) => {
    for (const du of [-W, 0, W]) {
      g.save();
      g.translate(u * W + du, v * H);
      g.scale(r * pxPerUnitU, r * pxPerUnitV);
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      // Mostly flat with a short falloff: the shader thresholds it into crisp spots.
      grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
      grad.addColorStop(0.7, `rgba(255,255,255,${alpha * 0.9})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, 1, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  };
  // Broad toasty patches, then small dark leopard spots.
  for (let k = 0; k < 70; k++) {
    const row = rows[Math.floor(rnd() * rows.length)];
    spot(rnd(), row.v, 0.05 + rnd() * 0.06, 0.25 * row.w);
  }
  for (let k = 0; k < 300; k++) {
    const row = rows[Math.floor(rnd() * rows.length)];
    if (rnd() > row.w) continue;
    spot(rnd(), row.v + (rnd() - 0.5) * 0.01, 0.014 + rnd() * 0.022, 0.75 + rnd() * 0.25);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export class DoughGeometry {
  readonly geometry = new THREE.BufferGeometry();
  private readonly ball = ballProfile();
  private readonly pizza = pizzaProfile();
  /** Outward direction from the middle of the rim tube, per profile point (for crust bubbles). */
  private readonly rimDir: P2[];
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private lastShape = -1;
  private lastBake = -1;

  constructor() {
    const count = PROFILE_POINTS * (SEGMENTS + 1);
    this.positions = new Float32Array(count * 3);
    this.colors = new Float32Array(count * 3);
    const cx = PIZZA_RADIUS - 0.12;
    const cy = 0.075;
    this.rimDir = this.pizza.points.map(([r, y]) => {
      const len = Math.hypot(r - cx, y - cy) || 1;
      return [(r - cx) / len, (y - cy) / len];
    });
    const indices: number[] = [];
    const row = SEGMENTS + 1;
    for (let j = 0; j < PROFILE_POINTS - 1; j++) {
      for (let i = 0; i < SEGMENTS; i++) {
        const a = j * row + i;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    this.geometry.setIndex(indices);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const charUv = new Float32Array(count * 2);
    for (let j = 0; j < PROFILE_POINTS; j++) {
      for (let i = 0; i <= SEGMENTS; i++) {
        const k = (j * row + i) * 2;
        charUv[k] = i / SEGMENTS;
        charUv[k + 1] = j / (PROFILE_POINTS - 1);
      }
    }
    this.geometry.setAttribute('charUv', new THREE.BufferAttribute(charUv, 2));
    this.update(0, 0);
  }

  /** shape: 0 ball → 1 pizza. bake: 0 raw → 1 leopard-spotted. */
  update(shape: number, bake: number) {
    const shapeChanged = Math.abs(shape - this.lastShape) > 1e-4 || Math.abs(bake - this.lastBake) > 1e-4;
    if (shapeChanged) this.writePositions(shape, bake);
    if (Math.abs(bake - this.lastBake) > 1e-4) this.writeColors(bake);
    this.lastShape = shape;
    this.lastBake = bake;
  }

  private writePositions(shape: number, bake: number) {
    const row = SEGMENTS + 1;
    const s = smooth(shape);
    for (let j = 0; j < PROFILE_POINTS; j++) {
      const [br, by] = this.ball[j];
      const [pr, py] = this.pizza.points[j];
      const w = this.pizza.crust[j] * bake;
      // The cornicione puffs up in the heat.
      const r = lerp(br, pr, s) + w * 0.025;
      const y = lerp(by, py, s) * (1 + w * 0.45);
      // Air bubbles in the cornicione: blobby bumps that grow in the oven.
      const [dr, dy] = this.rimDir[j];
      // Only on the upper side of the rim, so the bottom stays flat on the counter.
      const bubbleAmp = s * this.pizza.crust[j] * (0.011 + 0.016 * bake) * Math.min(1, Math.max(0, dy + 0.5));
      for (let i = 0; i <= SEGMENTS; i++) {
        const a = (i / SEGMENTS) * Math.PI * 2;
        // A little hand-stretched irregularity on the rim once it's a pizza.
        const wobble = 1 + s * this.pizza.crust[j] * 0.012 * Math.sin(a * 5 + 1.1) * Math.sin(a * 3);
        const bump = Math.max(0, Math.sin(a * 9 + j * 0.31) * Math.sin(a * 5 - j * 0.17 + 1.3) + 0.25 * Math.sin(a * 17 + 0.4));
        const rr = r * wobble + bubbleAmp * bump * dr;
        const k = (j * row + i) * 3;
        this.positions[k] = rr * Math.cos(a);
        this.positions[k + 1] = y + bubbleAmp * bump * dy;
        this.positions[k + 2] = rr * Math.sin(a);
      }
    }
    const attr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.fixSeamNormals();
    this.geometry.computeBoundingSphere();
  }

  private fixSeamNormals() {
    const normals = this.geometry.getAttribute('normal') as THREE.BufferAttribute;
    const n = normals.array as Float32Array;
    const row = SEGMENTS + 1;
    for (let j = 0; j < PROFILE_POINTS; j++) {
      const a = j * row * 3;
      const b = (j * row + SEGMENTS) * 3;
      for (let c = 0; c < 3; c++) {
        const avg = (n[a + c] + n[b + c]) / 2;
        n[a + c] = avg;
        n[b + c] = avg;
      }
    }
    // Poles point straight down / up.
    for (const [j, ny] of [[0, -1], [PROFILE_POINTS - 1, 1]] as const) {
      for (let i = 0; i <= SEGMENTS; i++) {
        const k = (j * row + i) * 3;
        n[k] = 0;
        n[k + 1] = ny;
        n[k + 2] = 0;
      }
    }
    normals.needsUpdate = true;
  }

  private writeColors(bake: number) {
    const row = SEGMENTS + 1;
    const c = new THREE.Color();
    const base = new THREE.Color();
    for (let j = 0; j < PROFILE_POINTS; j++) {
      const w = this.pizza.crust[j];
      base.copy(BAKED_TOP).lerp(BAKED_CRUST, w);
      for (let i = 0; i <= SEGMENTS; i++) {
        c.copy(RAW).lerp(base, bake);
        const k = (j * row + i) * 3;
        this.colors[k] = c.r;
        this.colors[k + 1] = c.g;
        this.colors[k + 2] = c.b;
      }
    }
    (this.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
  }
}
