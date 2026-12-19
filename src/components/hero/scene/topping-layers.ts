import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHEESES, type CheeseId, type FinishId, type Recipe, type ToppingId } from '../../../data/recipes';
import { hashString, mulberry32, scatterInCircle, shuffle, type Rng } from '../../../lib/random';
import { bakeAmount, range, stageProgress, type StageId } from '../timeline';
import { TOP_Y } from './dough-geometry';

/**
 * Cheese, toppings and finishing touches are all "things that drop onto the
 * pizza". Each kind is one InstancedMesh, animated from scroll progress.
 */

interface Item {
  x: number;
  z: number;
  rot: number;
  tilt: number;
  scale: THREE.Vector3;
  restY: number;
  start: number;
  dur: number;
  spot: boolean;
}

interface LayerSpec {
  key: string;
  stage: StageId;
  geometry: THREE.BufferGeometry;
  color: string;
  bakedColor?: string;
  /** Melts flat in the oven (cheese, ricotta). */
  melts?: boolean;
  roughness?: number;
  doubleSide?: boolean;
  items: Item[];
}

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpColor = new THREE.Color();
const DROP_HEIGHT = 0.75;

export class InstancedLayer {
  readonly mesh: THREE.InstancedMesh;
  readonly key: string;
  private readonly spec: LayerSpec;
  private readonly base: THREE.Color;
  private readonly baked: THREE.Color;
  private readonly spotted: THREE.Color;
  private lastP = -1;
  private lastBake = -1;

  constructor(spec: LayerSpec) {
    this.spec = spec;
    this.key = spec.key;
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: spec.roughness ?? 0.6,
      side: spec.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    });
    this.mesh = new THREE.InstancedMesh(spec.geometry, material, spec.items.length);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.base = new THREE.Color(spec.color);
    this.baked = new THREE.Color(spec.bakedColor ?? spec.color);
    this.spotted = new THREE.Color(spec.bakedColor ?? spec.color).multiplyScalar(0.72);
    for (let i = 0; i < spec.items.length; i++) this.mesh.setColorAt(i, this.base);
    this.update(0);
  }

  update(p: number) {
    const bake = bakeAmount(p);
    if (p !== this.lastP) this.writeMatrices(p, bake);
    if (bake !== this.lastBake) this.writeColors(bake);
    this.lastP = p;
    this.lastBake = bake;
  }

  private writeMatrices(p: number, bake: number) {
    const local = stageProgress(p, this.spec.stage);
    const melt = this.spec.melts ? bake : 0;
    let anyVisible = false;
    this.spec.items.forEach((item, i) => {
      const d = range(local, item.start, item.start + item.dur);
      if (d <= 0) {
        tmpMatrix.makeScale(0, 0, 0);
      } else {
        anyVisible = true;
        const fall = 1 - d * d;
        tmpPos.set(item.x, item.restY * (1 - melt * 0.35) + fall * DROP_HEIGHT, item.z);
        tmpEuler.set(item.tilt * fall, item.rot + fall * 2.5, item.tilt * fall * 0.5);
        tmpQuat.setFromEuler(tmpEuler);
        tmpScale.copy(item.scale);
        if (melt > 0) tmpScale.set(item.scale.x * (1 + melt * 0.55), item.scale.y * (1 - melt * 0.55), item.scale.z * (1 + melt * 0.55));
        tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      }
      this.mesh.setMatrixAt(i, tmpMatrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = anyVisible;
  }

  private writeColors(bake: number) {
    this.spec.items.forEach((item, i) => {
      tmpColor.copy(this.base).lerp(item.spot ? this.spotted : this.baked, bake);
      this.mesh.setColorAt(i, tmpColor);
    });
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

// ---------------------------------------------------------------- geometry

function lumpy(radius: number, detail: number, rng: Rng, amount = 0.25): THREE.BufferGeometry {
  // Icosahedrons come non-indexed (flat-shaded); weld them so the lumps shade smoothly.
  const base = new THREE.IcosahedronGeometry(radius, detail);
  base.deleteAttribute('normal');
  base.deleteAttribute('uv');
  const g = mergeVertices(base);
  base.dispose();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const f = 1 + (rng() - 0.5) * amount;
    pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f, pos.getZ(i) * f);
  }
  g.computeVertexNormals();
  return g;
}

function flat(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.rotateX(-Math.PI / 2);
  return g;
}

function mushroomGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.022, -0.06);
  s.lineTo(0.022, -0.06);
  s.lineTo(0.024, 0);
  s.absarc(0, 0, 0.07, 0, Math.PI, false);
  s.lineTo(-0.024, 0);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 18 });
  g.center();
  return flat(g);
}

function basilGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.055, 0.05, 0, 0.14);
  s.quadraticCurveTo(-0.055, 0.05, 0, 0);
  const g = new THREE.ShapeGeometry(s, 10);
  g.translate(0, -0.07, 0);
  // Gentle curl along the leaf.
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.abs(pos.getX(i)) * 0.35);
  g.computeVertexNormals();
  return flat(g);
}

interface ToppingDef {
  count: number;
  geometry: (rng: Rng) => THREE.BufferGeometry;
  color: string;
  bakedColor: string;
  height: number;
  melts?: boolean;
  roughness?: number;
  scaleY?: number;
}

const TOPPING_DEFS: Record<ToppingId, ToppingDef> = {
  pepperoni: { count: 16, geometry: () => new THREE.CylinderGeometry(0.1, 0.1, 0.016, 28), color: '#c4472d', bakedColor: '#8e2416', height: 0.008, roughness: 0.5 },
  sausage: { count: 22, geometry: (rng) => lumpy(0.038, 2, rng, 0.55), color: '#8a5539', bakedColor: '#5e3420', height: 0.02, scaleY: 0.7, roughness: 0.75 },
  mushroom: { count: 14, geometry: () => mushroomGeometry(), color: '#d6c1a2', bakedColor: '#a5835c', height: 0.008 },
  'red-pepper': { count: 9, geometry: () => flat(new THREE.TorusGeometry(0.075, 0.013, 6, 16, 1.7)), color: '#c93322', bakedColor: '#9c2414', height: 0.012, roughness: 0.35 },
  'yellow-pepper': { count: 9, geometry: () => flat(new THREE.TorusGeometry(0.075, 0.013, 6, 16, 1.7)), color: '#e8b52c', bakedColor: '#c98a1a', height: 0.012, roughness: 0.35 },
  'red-onion': { count: 10, geometry: () => flat(new THREE.TorusGeometry(0.085, 0.007, 5, 22, 2.6)), color: '#a5548f', bakedColor: '#7c3a67', height: 0.008, roughness: 0.4 },
  olive: { count: 14, geometry: () => flat(new THREE.TorusGeometry(0.028, 0.013, 8, 18)), color: '#2f2725', bakedColor: '#211a18', height: 0.012, roughness: 0.3 },
  'cherry-tomato': {
    count: 11,
    geometry: () => new THREE.SphereGeometry(0.05, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    color: '#d63b25',
    bakedColor: '#a52a17',
    height: 0,
    roughness: 0.25,
    scaleY: 0.7,
  },
  ricotta: { count: 10, geometry: (rng) => lumpy(0.07, 2, rng, 0.3), color: '#fffcf3', bakedColor: '#f3dca6', height: 0.02, melts: true, roughness: 0.75, scaleY: 0.55 },
};

const CHEESE_DEFS: Record<CheeseId, { count: number; size: number }> = {
  'fior-di-latte': { count: 20, size: 0.088 },
  'cashew-mozz': { count: 26, size: 0.072 },
};

// ---------------------------------------------------------------- builders

function seededRng(recipe: Recipe, salt: string): Rng {
  return mulberry32(hashString(`${recipe.id}:${salt}`));
}

function jitterScale(rng: Rng, base: number, scaleY = 1): THREE.Vector3 {
  const s = base * (0.85 + rng() * 0.3);
  return new THREE.Vector3(s, s * scaleY, s);
}

function cheeseLayer(recipe: Recipe): LayerSpec {
  const rng = seededRng(recipe, 'cheese');
  const def = CHEESE_DEFS[recipe.cheese];
  const pts = scatterInCircle(rng, def.count, 0.64, def.size * 1.7);
  const geometry = lumpy(1, 3, rng, 0.3);
  const items: Item[] = pts.map(([x, z], i) => {
    const s = def.size * (0.8 + rng() * 0.45);
    return {
      x,
      z,
      rot: rng() * Math.PI * 2,
      tilt: (rng() - 0.5) * 1.2,
      scale: new THREE.Vector3(s, s * 0.42, s * (0.8 + rng() * 0.3)),
      restY: TOP_Y + 0.006 + s * 0.2,
      start: 0.06 + (i / def.count) * 0.6,
      dur: 0.16,
      spot: rng() < 0.35,
    };
  });
  return {
    key: `cheese-${recipe.cheese}`,
    stage: 'cheese',
    geometry,
    color: CHEESES[recipe.cheese].color,
    bakedColor: recipe.cheese === 'cashew-mozz' ? '#ecc98a' : '#f2d391',
    melts: true,
    roughness: 0.55,
    items,
  };
}

function toppingLayers(recipe: Recipe): LayerSpec[] {
  if (recipe.toppings.length === 0) return [];
  const rng = seededRng(recipe, 'toppings');
  const defs = recipe.toppings.map((id) => [id, TOPPING_DEFS[id]] as const);
  const total = defs.reduce((sum, [, d]) => sum + d.count, 0);
  const spots = shuffle(rng, scatterInCircle(rng, total, 0.66, 0.1));
  const groups = defs.length;
  let cursor = 0;
  return defs.map(([id, def], g) => {
    const windowStart = 0.05 + (g / groups) * 0.55;
    const items: Item[] = [];
    for (let i = 0; i < def.count; i++) {
      const [x, z] = spots[cursor++];
      items.push({
        x,
        z,
        rot: rng() * Math.PI * 2,
        tilt: (rng() - 0.5) * 1.4,
        scale: jitterScale(rng, 1, def.scaleY),
        restY: TOP_Y + 0.03 + def.height + rng() * 0.008,
        start: windowStart + (i / def.count) * 0.25,
        dur: 0.12,
        spot: rng() < 0.3,
      });
    }
    return {
      key: `topping-${id}`,
      stage: 'toppings' as const,
      geometry: def.geometry(rng),
      color: def.color,
      bakedColor: def.bakedColor,
      melts: def.melts,
      roughness: def.roughness,
      items,
    };
  });
}

function finishLayers(recipe: Recipe): LayerSpec[] {
  const layers: LayerSpec[] = [];
  const rng = seededRng(recipe, 'finish');
  const has = (f: FinishId) => recipe.finish.includes(f);
  if (has('basil')) {
    const pts = scatterInCircle(rng, 7, 0.55, 0.22);
    layers.push({
      key: 'finish-basil',
      stage: 'out',
      geometry: basilGeometry(),
      color: '#3e7f2c',
      doubleSide: true,
      roughness: 0.45,
      items: pts.map(([x, z], i) => ({
        x,
        z,
        rot: rng() * Math.PI * 2,
        tilt: (rng() - 0.5) * 0.8,
        scale: jitterScale(rng, 1.1),
        restY: TOP_Y + 0.07,
        start: 0.62 + i * 0.035,
        dur: 0.1,
        spot: false,
      })),
    });
  }
  if (has('chili-flakes')) {
    const pts = scatterInCircle(rng, 70, 0.7, 0.03);
    layers.push({
      key: 'finish-chili',
      stage: 'out',
      geometry: new THREE.BoxGeometry(0.014, 0.004, 0.009),
      color: '#b3311b',
      roughness: 0.6,
      items: pts.map(([x, z], i) => ({
        x,
        z,
        rot: rng() * Math.PI * 2,
        tilt: (rng() - 0.5) * 1.5,
        scale: jitterScale(rng, 1),
        restY: TOP_Y + 0.075,
        start: 0.72 + (i / 70) * 0.15,
        dur: 0.06,
        spot: false,
      })),
    });
  }
  return layers;
}

export function buildLayers(recipe: Recipe): InstancedLayer[] {
  return [cheeseLayer(recipe), ...toppingLayers(recipe), ...finishLayers(recipe)].map((spec) => new InstancedLayer(spec));
}

/** Zig-zag drizzle path for hot honey. */
export function honeyCurve(recipe: Recipe): THREE.CatmullRomCurve3 {
  const rng = seededRng(recipe, 'honey');
  const pts: THREE.Vector3[] = [];
  const passes = 9;
  for (let k = 0; k <= passes; k++) {
    const x = -0.6 + (k / passes) * 1.2;
    const half = Math.sqrt(Math.max(0, 0.66 ** 2 - x * x)) * 0.85;
    const z = (k % 2 ? 1 : -1) * half + (rng() - 0.5) * 0.08;
    pts.push(new THREE.Vector3(x + (rng() - 0.5) * 0.05, TOP_Y + 0.075, z));
  }
  return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.3);
}

