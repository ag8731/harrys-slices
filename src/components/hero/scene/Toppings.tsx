import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Recipe } from '../../../data/recipes';
import { range, stageProgress } from '../timeline';
import { CheeseMelt } from './CheeseMelt';
import { toonMaterial } from './toon';
import { buildLayers, honeyRibbon } from './topping-layers';
import { YBillboard } from './YBillboard';
import type { Progress } from './types';

/** Cheese, toppings and post-bake finishes for the current recipe. */
export function Toppings({ progress, recipe }: { progress: Progress; recipe: Recipe }) {
  const built = useMemo(() => buildLayers(recipe), [recipe]);
  useEffect(() => () => built.layers.forEach((l) => l.dispose()), [built]);
  useFrame(() => {
    for (const layer of built.layers) layer.update(progress.p);
  });
  return (
    <>
      <CheeseMelt progress={progress} blobs={built.cheese} color={built.cheeseColor} bakedColor={built.cheeseBakedColor} />
      {built.layers.map((l) => (
        <primitive key={l.key} object={l.mesh} />
      ))}
      {recipe.finish.includes('hot-honey') && <HotHoney progress={progress} recipe={recipe} />}
    </>
  );
}

function HotHoney({ progress, recipe }: { progress: Progress; recipe: Recipe }) {
  const mesh = useRef<THREE.Mesh>(null!);
  const geometry = useMemo(() => honeyRibbon(recipe), [recipe]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const uniforms = useMemo(() => ({ uPour: { value: 0 } }), []);
  const material = useMemo(
    () =>
      toonMaterial({
        color: '#ffffff',
        emissive: '#5a1a00',
        emissiveIntensity: 0.25,
        gloss: 1,
        shininess: 50,
        rim: 0,
        transparent: true,
        depthWrite: false,
        key: 'hot-honey',
        patch: (shader) => {
          Object.assign(shader.uniforms, uniforms);
          // Spread: each bit of honey lands narrow and runs out to full width just after.
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uPour;\nattribute vec3 aSide;\nattribute float aAcross;\nattribute float aPour;\nvarying float vAcross;')
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              float spread = mix(0.45, 1.0, smoothstep(0.0, 0.08, uPour - aPour));
              transformed += aSide * spread;
              vAcross = aAcross;`,
            );
          // Deep spicy amber where it's thick down the middle, golden and clearer at
          // the thin edges, like a glaze of honey rather than a painted line.
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vAcross;')
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
              float edge = abs(vAcross);
              diffuseColor.rgb = mix(vec3(0.7, 0.22, 0.04), vec3(0.95, 0.56, 0.12), smoothstep(0.3, 1.0, edge));
              diffuseColor.a = 0.92 * (1.0 - smoothstep(0.75, 1.0, edge) * 0.45);`,
            );
        },
      }),
    [uniforms],
  );
  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    const t = range(stageProgress(progress.p, 'out'), 0.62, 0.9);
    uniforms.uPour.value = t;
    const segments = geometry.index!.count / 6;
    geometry.setDrawRange(0, Math.floor(t * segments) * 6);
    mesh.current.visible = t > 0;
  });

  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={1} />;
}

// ---------------------------------------------------------------- steam

/**
 * One cartoon steam wisp on a camera-facing card: a wavy, tapering stroke
 * broken into puffs that drift upward, with a soft grey edge so it reads
 * against the light crust (the ink pass skips transparent things).
 */
const steamVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// Note: never write smoothstep with edge0 > edge1; it is undefined in GLSL
// and returns 0 on Windows (ANGLE/HLSL). Use 1.0 - smoothstep(lo, hi, x).
const steamFragment = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uStrength;
varying vec2 vUv;
void main() {
  float y = vUv.y;
  float cx = 0.5 + sin(y * 6.5 - uTime * 1.4 + uSeed) * 0.2 * (0.25 + y);
  float seg = fract(y * 1.5 - uTime * 0.3 + uSeed * 0.37);
  float puff = smoothstep(0.0, 0.18, seg) * (1.0 - smoothstep(0.55, 1.0, seg));
  float width = 0.1 * (1.0 - y * 0.55) * puff;
  float dx = abs(vUv.x - cx);
  float aa = fwidth(dx) * 1.5;
  float a = 1.0 - smoothstep(width - aa, width, dx);
  float edge = smoothstep(width * 0.6 - aa, width * 0.6, dx);
  a *= smoothstep(0.0, 0.25, y) * (1.0 - smoothstep(0.72, 1.0, y)) * uStrength;
  if (a < 0.01) discard;
  vec3 color = mix(vec3(1.0, 0.98, 0.95), vec3(0.8, 0.74, 0.68), edge);
  gl_FragColor = vec4(color, a * 0.75);
}
`;

const WISPS = [
  { x: -0.32, z: 0.1, h: 0.95, seed: 0.0 },
  { x: 0.05, z: -0.22, h: 1.15, seed: 2.1 },
  { x: 0.34, z: 0.16, h: 0.9, seed: 4.4 },
  { x: -0.05, z: 0.32, h: 0.8, seed: 6.3 },
];

function Wisp({ wisp, strength }: { wisp: (typeof WISPS)[number]; strength: { value: number } }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: steamVertex,
        fragmentShader: steamFragment,
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uSeed: { value: wisp.seed }, uStrength: strength },
      }),
    [wisp.seed, strength],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
  });
  return (
    <YBillboard position={[wisp.x, 0.22 + wisp.h / 2, wisp.z]}>
      <mesh material={material} scale={[0.4, wisp.h, 1]}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </YBillboard>
  );
}

/** Wisps of steam rising off the fresh pie. */
export function Steam({ progress }: { progress: Progress }) {
  const group = useRef<THREE.Group>(null!);
  const strength = useMemo(() => ({ value: 0 }), []);
  useFrame(() => {
    strength.value = range(stageProgress(progress.p, 'out'), 0.3, 0.7);
    group.current.visible = strength.value > 0;
  });
  return (
    <group ref={group} visible={false}>
      {WISPS.map((w, i) => (
        <Wisp key={i} wisp={w} strength={strength} />
      ))}
    </group>
  );
}
