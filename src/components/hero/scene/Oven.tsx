import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { OVEN_FLOOR_Y, OVEN_Z, PIZZA_IN_OVEN_Z, pizzaPose, range, stageProgress } from '../timeline';
import { brickTexture, softDotTexture } from './textures';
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

  const domeMaterial = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: textures.dome, color: '#b09484', roughness: 0.95, side: THREE.DoubleSide });
    m.onBeforeCompile = (shader) => {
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
        .replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= vec3(0.4, 0.33, 0.3);');
    };
    return m;
  }, [textures]);
  useEffect(() => () => domeMaterial.dispose(), [domeMaterial]);

  const facadeGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-1.6, 0);
    shape.lineTo(1.6, 0);
    shape.lineTo(1.6, 1.25);
    shape.quadraticCurveTo(0, 1.8, -1.6, 1.25);
    shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-MOUTH_HALF_WIDTH, 0);
    hole.lineTo(-MOUTH_HALF_WIDTH, MOUTH_SIDE_HEIGHT);
    hole.absellipse(0, MOUTH_SIDE_HEIGHT, MOUTH_HALF_WIDTH, MOUTH_ARCH, Math.PI, 0, true, 0);
    hole.lineTo(MOUTH_HALF_WIDTH, 0);
    hole.closePath();
    shape.holes.push(hole);
    return new THREE.ExtrudeGeometry(shape, { depth: FACADE_DEPTH, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 24 });
  }, []);
  useEffect(() => () => facadeGeometry.dispose(), [facadeGeometry]);

  return (
    <group position={[0, 0, OVEN_Z]}>
      {/* cooking floor */}
      <mesh position-y={OVEN_FLOOR_Y / 2} receiveShadow>
        <cylinderGeometry args={[DOME_RADIUS - 0.02, DOME_RADIUS - 0.02, OVEN_FLOOR_Y, 64]} />
        <meshStandardMaterial color="#5c4d45" roughness={0.95} />
      </mesh>
      <OvenShadow progress={progress} />
      {/* landing in front of the mouth */}
      <mesh position={[0, OVEN_FLOOR_Y / 2, FACADE_Z + FACADE_DEPTH + 0.35]} receiveShadow castShadow>
        <boxGeometry args={[2.8, OVEN_FLOOR_Y, 0.7]} />
        <meshStandardMaterial color="#4f423b" roughness={0.95} />
      </mesh>
      {/* dome */}
      <mesh material={domeMaterial} position-y={OVEN_FLOOR_Y} scale={[1, DOME_SQUASH, 1]} castShadow receiveShadow>
        <sphereGeometry args={[DOME_RADIUS, 72, 36, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* arched brick entrance */}
      <mesh geometry={facadeGeometry} position={[0, OVEN_FLOOR_Y, FACADE_Z]} castShadow receiveShadow>
        <meshStandardMaterial map={textures.facade} color="#c4a596" roughness={0.92} />
      </mesh>
      {/* chimney */}
      <mesh position={[0, OVEN_FLOOR_Y + 1.95, FACADE_Z + 0.25]} castShadow>
        <cylinderGeometry args={[0.16, 0.2, 0.9, 20]} />
        <meshStandardMaterial color="#3b2c25" roughness={0.9} />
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
  { x: -0.15, z: 0.05, h: 0.7, r: 0.2, color: '#ff6a1a', speed: 7.1 },
  { x: 0.12, z: -0.08, h: 0.55, r: 0.17, color: '#ff8a26', speed: 8.3 },
  { x: -0.02, z: 0.18, h: 0.48, r: 0.15, color: '#ff7a1f', speed: 6.2 },
  { x: -0.05, z: 0.0, h: 0.38, r: 0.1, color: '#ffd166', speed: 9.4 },
  { x: 0.1, z: 0.12, h: 0.3, r: 0.08, color: '#ffe08a', speed: 10.7 },
];

function Fire({ progress }: { progress: Progress }) {
  const light = useRef<THREE.PointLight>(null!);
  const flames = useRef<THREE.Group>(null!);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // The fire is stoked a little harder while the pizza is in.
    const boost = 1 + 0.6 * range(stageProgress(progress.p, 'oven'), 0.6, 1) * (1 - range(stageProgress(progress.p, 'out'), 0.2, 0.6));
    light.current.intensity = (12 + Math.sin(t * 13) * 1.2 + Math.sin(t * 7.3) * 1.5 + Math.sin(t * 23.1) * 0.6) * boost;
    flames.current.children.forEach((child, i) => {
      const f = FLAMES[i];
      const flicker = 0.8 + 0.2 * Math.sin(t * f.speed + i) + 0.1 * Math.sin(t * f.speed * 2.3);
      child.scale.set(1 + 0.08 * Math.sin(t * f.speed * 1.7), flicker * boost ** 0.5, 1 + 0.08 * Math.cos(t * f.speed * 1.3));
    });
  });

  return (
    <group position={[-1.3, OVEN_FLOOR_Y, -1.0]}>
      {/* logs */}
      {[
        [0, 0.06, 0, 0.25],
        [0.05, 0.06, 0.12, -0.9],
        [-0.08, 0.15, 0.05, 1.3],
      ].map(([x, y, z, ry], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[0, ry, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.065, 0.075, 0.75, 10]} />
          <meshStandardMaterial color="#2b1a10" emissive="#ff4a10" emissiveIntensity={0.25} roughness={1} />
        </mesh>
      ))}
      <group ref={flames}>
        {FLAMES.map((f, i) => (
          <mesh key={i} position={[f.x, f.h / 2 + 0.08, f.z]}>
            <coneGeometry args={[f.r, f.h, 12, 1, true]} />
            <meshBasicMaterial color={f.color} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <pointLight ref={light} position={[0.1, 0.45, 0.2]} color="#ff8a3d" intensity={12} distance={0} decay={2} castShadow={false} />
      <Sparkles count={36} scale={[1.6, 1.1, 1.6]} position={[0.4, 0.6, 0.6]} size={3.5} speed={0.6} color="#ffb35c" opacity={0.9} noise={1.2} />
    </group>
  );
}
