import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHEESES, type CheeseId, type FinishId, type Recipe, type ToppingId } from '../../../data/recipes';
import { hashString, mulberry32, scatterInCircle, shuffle, type Rng } from '../../../lib/random';
import { bakeAmount, cheeseMelt, dropState, range, stageProgress, type StageId } from '../timeline';
import { MELT_Y, TOP_Y } from './dough-geometry';
import { toonMaterial } from './toon';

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
  /** Specular highlight strength for wet/shiny toppings. */
  gloss?: number;
  doubleSide?: boolean;
  /**
   * How it ends up resting on the melted cheese:
   * - 'sink': lands at restY (on top of the unmelted cheese), then settles onto
   *   the melt as the cheese melts in the oven.
   * - 'land': goes on after the bake, straight onto the melt (restY is ignored).
   */
  settle?: 'sink' | 'land';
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
  /** Per item: the height at which it sits right on top of the melted cheese. */
  private readonly meltRestY: number[];
  private lastP = -1;
  private lastBake = -1;

  constructor(spec: LayerSpec) {
    this.spec = spec;
    this.key = spec.key;
    const material = toonMaterial({
      color: '#ffffff',
      vertexColors: spec.geometry.hasAttribute('color'),
      gloss: spec.gloss ?? 0,
      shininess: 40,
      rim: 0.3,
      side: spec.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    });
    this.mesh = new THREE.InstancedMesh(spec.geometry, material, spec.items.length);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.base = new THREE.Color(spec.color);
    this.baked = new THREE.Color(spec.bakedColor ?? spec.color);
    this.spotted = new THREE.Color(spec.bakedColor ?? spec.color).multiplyScalar(0.72);
    // Sit each piece's actual underside on the melt (plus a hair, staggered so
    // overlapping pieces don't z-fight), instead of a guessed fixed height.
    spec.geometry.computeBoundingBox();
    const underside = -spec.geometry.boundingBox!.min.y;
    const meltedHeight = spec.melts ? 0.3 : 1; // melting pieces end up this much flatter (see writeMatrices)
    this.meltRestY = spec.items.map((item, i) => MELT_Y + underside * item.scale.y * meltedHeight + 0.0015 + (i % 4) * 0.0012);
    for (let i = 0; i < spec.items.length; i++) this.mesh.setColorAt(i, this.base);
    this.update(0);
  }

  update(p: number) {
    const bake = bakeAmount(p);
    if (p !== this.lastP) this.writeMatrices(p, cheeseMelt(p));
    if (bake !== this.lastBake) this.writeColors(bake);
    this.lastP = p;
    this.lastBake = bake;
  }

  private writeMatrices(p: number, cheese: number) {
    const local = stageProgress(p, this.spec.stage);
    const melt = this.spec.melts ? cheese : 0;
    let anyVisible = false;
    this.spec.items.forEach((item, i) => {
      const d = range(local, item.start, item.start + item.dur);
      if (d <= 0) {
        tmpMatrix.makeScale(0, 0, 0);
      } else {
        anyVisible = true;
        // Fall, land with a cartoon squash, settle.
        const { fall, squash } = dropState(d);
        tmpPos.set(item.x, this.restY(item, i, melt, cheese) + fall * DROP_HEIGHT, item.z);
        tmpEuler.set(item.tilt * fall, item.rot + fall * 2.5, item.tilt * fall * 0.5);
        tmpQuat.setFromEuler(tmpEuler);
        const wide = (1 + squash * 0.5) * (1 + melt * 0.45);
        tmpScale.set(item.scale.x * wide, item.scale.y * (1 - squash) * (1 - melt * 0.7), item.scale.z * wide);
        tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      }
      this.mesh.setMatrixAt(i, tmpMatrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = anyVisible;
  }

  private restY(item: Item, i: number, melt: number, cheese: number): number {
    if (this.spec.settle === 'land') return this.meltRestY[i];
    if (this.spec.settle === 'sink') return item.restY + (this.meltRestY[i] - item.restY) * cheese;
    return item.restY * (1 - melt * 0.4);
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

/**
 * A torn piece of cheese: a squashed sphere with a few big, smooth lobes
 * (low-frequency bumps rather than per-vertex jitter, so it reads as soft).
 */
function tornBlob(rng: Rng): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, 3);
  base.deleteAttribute('normal');
  base.deleteAttribute('uv');
  const g = mergeVertices(base);
  base.dispose();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const p1 = rng() * 6.28;
  const p2 = rng() * 6.28;
  const p3 = rng() * 6.28;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const lobes = 1 + 0.2 * Math.sin(a * 3 + p1) + 0.1 * Math.sin(a * 5 + p2) + 0.06 * Math.sin(y * 4 + a * 2 + p3);
    pos.setXYZ(i, x * lobes, y, z * lobes);
  }
  g.computeVertexNormals();
  return g;
}

/** Pepperoni: a slightly cupped disc with a darker, crisped edge (vertex colors). */
function pepperoniGeometry(): THREE.BufferGeometry {
  const R = 0.09;
  const pts = [
    [0, 0],
    [R * 0.6, 0.001],
    [R * 0.97, 0.004],
    [R, 0.009],
    [R * 0.97, 0.014],
    [R * 0.85, 0.0135],
    [R * 0.5, 0.012],
    [0, 0.0115],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 28);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i)) / R;
    const c = r > 0.8 ? 0.62 : 1;
    colors.set([c, c, c], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.translate(0, -0.006, 0);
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
  gloss?: number;
  scaleY?: number;
}

const TOPPING_DEFS: Record<ToppingId, ToppingDef> = {
  pepperoni: { count: 16, geometry: () => pepperoniGeometry(), color: '#cf4a2e', bakedColor: '#9c2a18', height: 0.008, gloss: 0.5 },
  sausage: { count: 22, geometry: (rng) => lumpy(0.038, 2, rng, 0.45), color: '#8f583a', bakedColor: '#643822', height: 0.02, scaleY: 0.7 },
  mushroom: { count: 14, geometry: () => mushroomGeometry(), color: '#dcc6a4', bakedColor: '#ad8b62', height: 0.008 },
  'red-pepper': { count: 9, geometry: () => flat(new THREE.TorusGeometry(0.075, 0.013, 6, 16, 1.7)), color: '#d63a26', bakedColor: '#a82a16', height: 0.012, gloss: 0.5 },
  'yellow-pepper': { count: 9, geometry: () => flat(new THREE.TorusGeometry(0.075, 0.013, 6, 16, 1.7)), color: '#f0bd2e', bakedColor: '#d6951c', height: 0.012, gloss: 0.5 },
  'red-onion': { count: 10, geometry: () => flat(new THREE.TorusGeometry(0.085, 0.007, 5, 22, 2.6)), color: '#a8508f', bakedColor: '#7e3868', height: 0.008, gloss: 0.3 },
  olive: { count: 14, geometry: () => flat(new THREE.TorusGeometry(0.028, 0.013, 8, 18)), color: '#3a2f2c', bakedColor: '#2a211e', height: 0.012, gloss: 0.8 },
  'cherry-tomato': {
    count: 11,
    geometry: () => new THREE.SphereGeometry(0.05, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    color: '#e0402a',
    bakedColor: '#b82e1a',
    height: 0,
    gloss: 0.9,
    scaleY: 0.7,
  },
  ricotta: { count: 10, geometry: (rng) => tornBlob(rng).scale(0.07, 0.07, 0.07), color: '#fffcf3', bakedColor: '#f6e2b0', height: 0.02, melts: true, scaleY: 0.55 },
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

function cheeseBakedColor(recipe: Recipe): string {
  return recipe.cheese === 'cashew-mozz' ? '#f0d49a' : '#f6dc9f';
}

function cheeseLayer(recipe: Recipe): LayerSpec {
  const rng = seededRng(recipe, 'cheese');
  const def = CHEESE_DEFS[recipe.cheese];
  const pts = scatterInCircle(rng, def.count, 0.64, def.size * 1.7);
  const geometry = tornBlob(rng);
  const items: Item[] = pts.map(([x, z], i) => {
    const s = def.size * (0.8 + rng() * 0.45);
    return {
      x,
      z,
      rot: rng() * Math.PI * 2,
      tilt: (rng() - 0.5) * 1.2,
      scale: new THREE.Vector3(s, s * 0.34, s * (0.8 + rng() * 0.3)),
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
    bakedColor: cheeseBakedColor(recipe),
    melts: true,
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
      settle: 'sink' as const,
      gloss: def.gloss,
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
      color: '#3f8a2c',
      doubleSide: true,
      settle: 'land',
      items: pts.map(([x, z], i) => ({
        x,
        z,
        rot: rng() * Math.PI * 2,
        tilt: (rng() - 0.5) * 0.8,
        scale: jitterScale(rng, 1.1),
        restY: MELT_Y, // settle: 'land' places it from the leaf's thickness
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
      color: '#c0361d',
      settle: 'land',
      items: pts.map(([x, z], i) => ({
        x,
        z,
        rot: rng() * Math.PI * 2,
        tilt: (rng() - 0.5) * 1.5,
        scale: jitterScale(rng, 1),
        restY: MELT_Y, // settle: 'land' places it from the flake's thickness
        start: 0.72 + (i / 70) * 0.15,
        dur: 0.06,
        spot: false,
      })),
    });
  }
  return layers;
}

export interface CheeseBlob {
  x: number;
  z: number;
  size: number;
}

export interface Layers {
  layers: InstancedLayer[];
  /** Where each cheese piece landed, for the melt pools. */
  cheese: CheeseBlob[];
  cheeseColor: string;
  cheeseBakedColor: string;
}

export function buildLayers(recipe: Recipe): Layers {
  const cheese = cheeseLayer(recipe);
  return {
    layers: [cheese, ...toppingLayers(recipe), ...finishLayers(recipe)].map((spec) => new InstancedLayer(spec)),
    cheese: cheese.items.map((item) => ({ x: item.x, z: item.z, size: item.scale.x })),
    cheeseColor: cheese.color,
    cheeseBakedColor: cheeseBakedColor(recipe),
  };
}

/** Hot honey drizzle path, sampled into this many points. */
const HONEY_SAMPLES = 480;
/** Height of the honey glaze: over the melt and the flattened ricotta it's drizzled on. */
const HONEY_Y = MELT_Y + 0.032;

/**
 * Hot honey as a flat, glossy ribbon of liquid lying on the pie, not a tube:
 * loose back-and-forth passes whose width wanders and swells into little pools
 * where the pour turns. Attributes for the shader in <HotHoney>:
 * - position: the centre line (both edge vertices share it)
 * - aSide: offset from the centre line to this edge at full spread
 * - aAcross: -1 / +1 for the two edges, for edge shading
 * - aPour: 0..1 along the pour, so it can be revealed and spread over time
 */
export function honeyRibbon(recipe: Recipe): THREE.BufferGeometry {
  const rng = seededRng(recipe, 'honey');
  const passes = 5;
  const pts: THREE.Vector3[] = [];
  for (let k = 0; k < passes; k++) {
    const x0 = -0.48 + (k / (passes - 1)) * 0.96;
    const dir = k % 2 ? 1 : -1;
    const half = Math.sqrt(Math.max(0, 0.62 ** 2 - x0 * x0)) * 0.85;
    const steps = 6;
    for (let s = 0; s <= steps; s++) {
      if (k > 0 && s === 0) continue;
      const t = s / steps;
      // A lazy sweep across the pie, bowing and wobbling like a hand-poured line.
      const bow = Math.sin(Math.PI * t) * 0.09 * dir + (rng() - 0.5) * 0.05;
      pts.push(new THREE.Vector3(x0 + bow, HONEY_Y, dir * (half - 2 * half * t)));
    }
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const centre = curve.getSpacedPoints(HONEY_SAMPLES - 1);

  const phase = [rng() * 10, rng() * 10];
  const pools = Array.from({ length: 3 }, () => 0.1 + rng() * 0.8);
  const halfWidth = (s: number) => {
    let w = 0.034 * (0.75 + 0.4 * Math.sin(s * 41 + phase[0]) * Math.sin(s * 17 + phase[1]));
    // Swells where the pour turns around at each end of a pass, and in a few random spots.
    for (let k = 1; k < passes; k++) w *= 1 + 0.9 * Math.exp(-(((s - k / passes) / 0.018) ** 2));
    for (const c of pools) w *= 1 + 0.5 * Math.exp(-(((s - c) / 0.012) ** 2));
    return w;
  };

  const n = centre.length;
  const position = new Float32Array(n * 2 * 3);
  const side = new Float32Array(n * 2 * 3);
  const normal = new Float32Array(n * 2 * 3);
  const across = new Float32Array(n * 2);
  const pour = new Float32Array(n * 2);
  const tangent = new THREE.Vector3();
  const out = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    tangent.subVectors(centre[Math.min(n - 1, i + 1)], centre[Math.max(0, i - 1)]).setY(0).normalize();
    out.set(-tangent.z, 0, tangent.x);
    const w = halfWidth(s);
    for (let e = 0; e < 2; e++) {
      const sign = e === 0 ? -1 : 1;
      const v = i * 2 + e;
      position.set([centre[i].x, centre[i].y, centre[i].z], v * 3);
      side.set([out.x * w * sign, 0, out.z * w * sign], v * 3);
      // Domed across its width, so the light catches it like a bead of liquid.
      nrm.set(out.x * sign * 0.7, 1, out.z * sign * 0.7).normalize();
      normal.set([nrm.x, nrm.y, nrm.z], v * 3);
      across[v] = sign;
      pour[v] = s;
    }
  }
  const index: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('aSide', new THREE.BufferAttribute(side, 3));
  g.setAttribute('aAcross', new THREE.BufferAttribute(across, 1));
  g.setAttribute('aPour', new THREE.BufferAttribute(pour, 1));
  g.setIndex(index);
  return g;
}
