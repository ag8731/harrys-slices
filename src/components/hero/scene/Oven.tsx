import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { OVEN_FLOOR_Y, OVEN_Z, PIZZA_IN_OVEN_Z, pizzaPose, range, stageProgress } from '../timeline';
import { brickTexture, softDotTexture } from './textures';
import { toonMaterial, useToon } from './toon';
import { YBillboard } from './YBillboard';
import type { Progress } from './types';

const DOME_RADIUS = 2.6;
const DOME_SQUASH = 0.5;
const MOUTH_HALF_WIDTH = 1.2;
const MOUTH_SIDE_HEIGHT = 0.36;
const MOUTH_ARCH = 0.32;
const FACADE_Z = 2.1;
const FACADE_DEPTH = 0.55;

/** A wood-fired dome oven with a live fire, built from primitives. */
export function Oven({ progress }: { progress: Progress }) {
  const textures = useMemo(() => {
    const dome = brickTexture();
    dome.repeat.set(14, 3);
    const facade = brickTexture();
    facade.repeat.set(1.2, 1.2);
    return { dome, facade };
  }, []);
  useEffect(() => () => Object.values(textures).forEach((t) => t.dispose()), [textures]);

  const domeMaterial = useMemo(
    () =>
      toonMaterial({
        map: textures.dome,
        color: '#c9a898',
        side: THREE.DoubleSide,
        rim: 0.25,
        key: 'oven-dome',
        patch: (shader) => {
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vOvenPos;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>\nvOvenPos = vec3(position.x, position.y * ${DOME_SQUASH.toFixed(3)}, position.z);`);
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vOvenPos;')
            .replace(
              '#include <clipping_planes_fragment>',
              `#include <clipping_planes_fragment>
              float ox = abs(vOvenPos.x);
              float archTop = ${MOUTH_SIDE_HEIGHT.toFixed(3)} + sqrt(max(0.0, ${(MOUTH_HALF_WIDTH ** 2).toFixed(4)} - ox * ox)) * ${(MOUTH_ARCH / MOUTH_HALF_WIDTH).toFixed(4)};
              if (vOvenPos.z > 1.0 && ox < ${MOUTH_HALF_WIDTH.toFixed(3)} && vOvenPos.y < archTop) discard;`,
            )
            // Soot-blackened inside of the dome.
            .replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= vec3(0.42, 0.33, 0.29);');
        },
      }),
    [textures],
  );
  useEffect(() => () => domeMaterial.dispose(), [domeMaterial]);

  const facadeGeometry = useMemo(() => {
    // One arch-shaped outline rather than a slab with a hole: a hole's bottom edge
    // would leave a bevelled sill across the mouth for the peel to catch on.
    const shape = new THREE.Shape();
    shape.moveTo(-1.6, 0);
    shape.lineTo(-MOUTH_HALF_WIDTH, 0);
    shape.lineTo(-MOUTH_HALF_WIDTH, MOUTH_SIDE_HEIGHT);
    shape.absellipse(0, MOUTH_SIDE_HEIGHT, MOUTH_HALF_WIDTH, MOUTH_ARCH, Math.PI, 0, true, 0);
    shape.lineTo(MOUTH_HALF_WIDTH, 0);
    shape.lineTo(1.6, 0);
    shape.lineTo(1.6, 1.25);
    shape.quadraticCurveTo(0, 1.8, -1.6, 1.25);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: FACADE_DEPTH, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 24 });
  }, []);
  useEffect(() => () => facadeGeometry.dispose(), [facadeGeometry]);

  const floor = useToon({ color: '#6b5247', rim: 0 });
  const landing = useToon({ color: '#5e4b42', rim: 0.2 });
  const facade = useToon({ map: textures.facade, color: '#e0c2b2', rim: 0.3 }, [textures]);
  const chimney = useToon({ color: '#4a362d', rim: 0.35 });

  return (
    <group position={[0, 0, OVEN_Z]}>
      {/* cooking floor */}
      <mesh position-y={OVEN_FLOOR_Y / 2} receiveShadow>
        <cylinderGeometry args={[DOME_RADIUS - 0.02, DOME_RADIUS - 0.02, OVEN_FLOOR_Y, 64]} />
        <primitive object={floor} attach="material" />
      </mesh>
      <OvenShadow progress={progress} />
      {/* floor through the mouth, filling the gap between the round floor and the landing */}
      <mesh position={[0, OVEN_FLOOR_Y / 2, FACADE_Z + FACADE_DEPTH / 2 - 0.2]} receiveShadow>
        <boxGeometry args={[MOUTH_HALF_WIDTH * 2, OVEN_FLOOR_Y, FACADE_DEPTH + 0.4]} />
        <primitive object={floor} attach="material" />
      </mesh>
      {/* landing in front of the mouth */}
      <mesh position={[0, OVEN_FLOOR_Y / 2, FACADE_Z + FACADE_DEPTH + 0.35]} receiveShadow castShadow>
        <boxGeometry args={[2.8, OVEN_FLOOR_Y, 0.7]} />
        <primitive object={landing} attach="material" />
      </mesh>
      {/* dome */}
      <mesh material={domeMaterial} position-y={OVEN_FLOOR_Y} scale={[1, DOME_SQUASH, 1]} castShadow receiveShadow>
        <sphereGeometry args={[DOME_RADIUS, 72, 36, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* arched brick entrance */}
      <mesh geometry={facadeGeometry} material={facade} position={[0, OVEN_FLOOR_Y, FACADE_Z]} castShadow receiveShadow />
      {/* chimney */}
      <mesh position={[0, OVEN_FLOOR_Y + 1.95, FACADE_Z + 0.25]} castShadow>
        <cylinderGeometry args={[0.16, 0.2, 0.9, 20]} />
        <primitive object={chimney} attach="material" />
      </mesh>
      <Fire progress={progress} />
    </group>
  );
}

/** Soft contact shadow under the pie while it sits on the oven floor. */
function OvenShadow({ progress }: { progress: Progress }) {
  const mesh = useRef<THREE.Mesh>(null!);
  const texture = useMemo(() => softDotTexture(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(() => {
    const [, y, z] = pizzaPose(progress.p).position;
    mesh.current.visible = Math.abs(z - PIZZA_IN_OVEN_Z) < 0.01 && y < OVEN_FLOOR_Y + 0.01;
  });
  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} position={[0, OVEN_FLOOR_Y + 0.002, PIZZA_IN_OVEN_Z - OVEN_Z]} visible={false}>
      <planeGeometry args={[2.5, 2.5]} />
      <meshBasicMaterial map={texture} color="#000000" transparent opacity={0.6} depthWrite={false} />
    </mesh>
  );
}

const FLAMES = [
  { x: -0.1, z: 0.02, w: 0.55, h: 0.72, seed: 0.0, speed: 1.0 },
  { x: 0.18, z: -0.1, w: 0.42, h: 0.56, seed: 3.7, speed: 1.25 },
  { x: -0.32, z: 0.16, w: 0.38, h: 0.48, seed: 7.1, speed: 1.1 },
  { x: 0.06, z: 0.22, w: 0.32, h: 0.38, seed: 11.3, speed: 1.4 },
];

/**
 * A cartoon flame on a camera-facing card: a teardrop pushed around by
 * scrolling noise, filled in three hard bands (red rim, orange, yellow core).
 */
const flameVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const flameFragment = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uBoost;
uniform vec3 uRim;
uniform vec3 uOuter;
uniform vec3 uMid;
uniform vec3 uCore;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

// Signed "inside" amount for a teardrop of the given height and width (> 0 inside).
float tear(float x, float y, float h, float w) {
  float yy = y / h;
  float width = min(sqrt(clamp(yy / 0.25, 0.0, 1.0)), (1.0 - yy) / 0.75) * w;
  return width - abs(x);
}

void main() {
  float y = vUv.y;
  float x = (vUv.x - 0.5) * 2.0;
  float t = uTime;
  // Sway more toward the tip, and let noise lick at the edges.
  x -= (noise(vec2(uSeed, y * 2.0 - t * 1.6)) - 0.5) * 0.8 * y;
  float lick = (noise(vec2(x * 3.0 + uSeed, y * 4.0 - t * 3.0)) - 0.5) * 0.35 * y;
  float outer = tear(x, y, 1.0, 0.9) + lick;
  float mid = tear(x, y + 0.02, 0.74, 0.62) + lick * 0.8;
  float core = tear(x, y + 0.04, 0.46, 0.36) + lick * 0.5;
  float aa = fwidth(outer) * 1.2;
  float alpha = smoothstep(0.0, aa, outer);
  if (alpha < 0.01) discard;
  vec3 color = mix(uRim, uOuter, smoothstep(0.06, 0.06 + aa, outer));
  color = mix(color, uMid, smoothstep(0.0, aa, mid));
  color = mix(color, uCore, smoothstep(0.0, aa, core));
  gl_FragColor = vec4(color * uBoost, alpha);
}
`;

function Flame({ flame, progressBoost }: { flame: (typeof FLAMES)[number]; progressBoost: { value: number } }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: flameVertex,
        fragmentShader: flameFragment,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: flame.seed },
          uBoost: progressBoost,
          uRim: { value: new THREE.Color('#b8290f') },
          uOuter: { value: new THREE.Color('#f05a1e') },
          uMid: { value: new THREE.Color('#ff9a2e') },
          uCore: { value: new THREE.Color('#ffe27a') },
        },
      }),
    [flame.seed, progressBoost],
  );
  useEffect(() => () => material.dispose(), [material]);
  const mesh = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime * flame.speed;
    const s = 1 + 0.06 * Math.sin(clock.elapsedTime * 5.3 * flame.speed + flame.seed);
    mesh.current.scale.set(flame.w * (2 - s), flame.h * s * Math.sqrt(progressBoost.value), 1);
    mesh.current.position.y = (flame.h * s * Math.sqrt(progressBoost.value)) / 2 + 0.04;
  });
  return (
    <YBillboard position={[flame.x, 0, flame.z]}>
      <mesh ref={mesh} material={material}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </YBillboard>
  );
}

function Fire({ progress }: { progress: Progress }) {
  const light = useRef<THREE.PointLight>(null!);
  const boost = useMemo(() => ({ value: 1 }), []);
  const log = useToon({ color: '#2e1a10', emissive: '#ff4a10', emissiveIntensity: 0.12, rim: 0.5, rimColor: '#ff9a52' });

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // The fire is stoked a little harder while the pizza is in.
    boost.value = 1 + 0.5 * range(stageProgress(progress.p, 'oven'), 0.6, 1) * (1 - range(stageProgress(progress.p, 'out'), 0.2, 0.6));
    light.current.intensity = (12 + Math.sin(t * 13) * 1.2 + Math.sin(t * 7.3) * 1.5 + Math.sin(t * 23.1) * 0.6) * boost.value;
  });

  return (
    <group position={[-1.3, OVEN_FLOOR_Y, -1.0]}>
      {/* logs */}
      {[
        [0, 0.06, 0, 0.25],
        [0.05, 0.06, 0.12, -0.9],
        [-0.08, 0.15, 0.05, 1.3],
      ].map(([x, y, z, ry], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[0, ry, Math.PI / 2]} material={log} castShadow>
          <cylinderGeometry args={[0.065, 0.075, 0.75, 10]} />
        </mesh>
      ))}
      {FLAMES.map((f, i) => (
        <Flame key={i} flame={f} progressBoost={boost} />
      ))}
      <pointLight ref={light} position={[0.1, 0.45, 0.2]} color="#ff8a3d" intensity={12} distance={0} decay={2} castShadow={false} />
      <Sparkles count={36} scale={[1.6, 1.1, 1.6]} position={[0.4, 0.6, 0.6]} size={3.5} speed={0.6} color="#ffb35c" opacity={0.9} noise={1.2} />
    </group>
  );
}
