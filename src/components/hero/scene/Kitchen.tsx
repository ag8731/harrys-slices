import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { PEEL_THICK, peelPose } from '../timeline';
import { brickTexture, flourTexture, woodTexture } from './textures';
import { useToon } from './toon';
import type { Progress } from './types';

const WALL_WIDTH = 28;
const WALL_HEIGHT = 13;

export function Kitchen() {
  const textures = useMemo(() => {
    const counter = woodTexture();
    counter.repeat.set(2.2, 3);
    const wall = brickTexture();
    // Same brick size as before (7 x 3 repeats over 16 x 7), over the larger wall.
    wall.repeat.set((7 / 16) * WALL_WIDTH, (3 / 7) * WALL_HEIGHT);
    return { counter, wall, flour: flourTexture() };
  }, []);
  useEffect(() => () => Object.values(textures).forEach((t) => t.dispose()), [textures]);

  const counter = useToon({ map: textures.counter, rim: 0 }, [textures]);
  const wall = useToon({ map: textures.wall, color: '#8a6a5c', rim: 0 }, [textures]);
  const flour = useToon({ map: textures.flour, rim: 0, transparent: true, depthWrite: false }, [textures]);

  return (
    <>
      <hemisphereLight args={['#ffe3bd', '#3b2416', 1.5]} />
      <directionalLight
        position={[2.5, 6, 3.5]}
        intensity={2.6}
        color="#fff0d6"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={4}
        shadow-camera-bottom={-6.5}
        shadow-camera-near={1}
        shadow-camera-far={18}
      />
      {/* counter */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.002, -2.5]} material={counter} receiveShadow>
        <planeGeometry args={[9, 12]} />
      </mesh>
      {/* dusting of flour where the dough is worked; lit so it darkens in the dough's shadow */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.0008, 0]} material={flour} receiveShadow>
        <planeGeometry args={[3.4, 3.4]} />
      </mesh>
      {/* back wall: big enough to fill the frame even when the camera looks up at the toss */}
      <mesh position={[0, WALL_HEIGHT / 2 - 0.5, -8.5]} material={wall} receiveShadow>
        <planeGeometry args={[WALL_WIDTH, WALL_HEIGHT]} />
      </mesh>
      <Shelf position={[-3.6, 1.9, -8.3]} />
      <Shelf position={[3.6, 1.6, -8.3]} flip />
    </>
  );
}

/** A plank shelf with a few pantry things, so the back wall isn't empty. */
function Shelf({ position, flip = false }: { position: [number, number, number]; flip?: boolean }) {
  const wood = useToon({ color: '#7a4e2c', rim: 0.2 });
  const tin = useToon({ color: '#c0392b', gloss: 0.5, shininess: 30 });
  const label = useToon({ color: '#f4ecdf', rim: 0 });
  const jar = useToon({ color: '#efe3cc', rim: 0.35 });
  const oil = useToon({ color: '#6f8f55', gloss: 0.6, shininess: 40 });
  const basil = useToon({ color: '#4f6b3a', rim: 0.25 });
  const pot = useToon({ color: '#b5643c', rim: 0.25 });
  const s = flip ? -1 : 1;
  return (
    <group position={position}>
      <mesh material={wood} castShadow receiveShadow>
        <boxGeometry args={[2.6, 0.08, 0.45]} />
      </mesh>
      {/* tomato tins */}
      {[-0.95, -0.62].map((x) => (
        <group key={x} position={[x * s, 0.24, 0]}>
          <mesh material={tin} castShadow>
            <cylinderGeometry args={[0.15, 0.15, 0.4, 20]} />
          </mesh>
          <mesh material={label}>
            <cylinderGeometry args={[0.152, 0.152, 0.18, 20]} />
          </mesh>
        </group>
      ))}
      {/* flour jar */}
      <mesh material={jar} position={[-0.12 * s, 0.34, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.2, 0.6, 24]} />
      </mesh>
      <mesh material={wood} position={[-0.12 * s, 0.68, 0]}>
        <cylinderGeometry args={[0.21, 0.21, 0.08, 24]} />
      </mesh>
      {/* olive oil bottle */}
      <group position={[0.38 * s, 0.04, 0]}>
        <mesh material={oil} position-y={0.3} castShadow>
          <cylinderGeometry args={[0.11, 0.12, 0.6, 16]} />
        </mesh>
        <mesh material={oil} position-y={0.7}>
          <cylinderGeometry args={[0.035, 0.08, 0.22, 12]} />
        </mesh>
      </group>
      {/* basil plant */}
      <group position={[0.9 * s, 0.04, 0]}>
        <mesh material={pot} position-y={0.14} castShadow>
          <cylinderGeometry args={[0.17, 0.13, 0.28, 16]} />
        </mesh>
        {[
          [0, 0.42, 0, 0.2],
          [-0.1, 0.36, 0.05, 0.15],
          [0.11, 0.37, -0.03, 0.16],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} material={basil} position={[x, y, z]} castShadow>
            <icosahedronGeometry args={[r, 1]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Wooden pizza peel that carries the pie in and out of the oven. */
const HANDLE_LENGTH = 2.4;
const HANDLE_PITCH = 0.1;
/** Handle starts just above the neck (clear of the surface by its own radius) and rises toward +z. */
const HANDLE_START: [number, number, number] = [0, 0.06, 1.25];
const HANDLE_CENTER: [number, number, number] = [
  0,
  HANDLE_START[1] + (HANDLE_LENGTH / 2) * Math.sin(HANDLE_PITCH),
  HANDLE_START[2] + (HANDLE_LENGTH / 2) * Math.cos(HANDLE_PITCH),
];

export function Peel({ progress }: { progress: Progress }) {
  const group = useRef<THREE.Group>(null!);
  const wood = useMemo(() => {
    const t = woodTexture('#d4a46c', '#e3b986', '#a87644');
    t.repeat.set(0.6, 0.6);
    return t;
  }, []);
  useEffect(() => () => wood.dispose(), [wood]);
  const blade = useToon({ map: wood, rim: 0.25 }, [wood]);
  const handle = useToon({ map: wood, color: '#e8cba4', rim: 0.3 }, [wood]);

  useFrame(() => {
    const pose = peelPose(progress.p);
    group.current.visible = pose.visible;
    group.current.position.set(...pose.position);
    group.current.rotation.set(...pose.rotation);
  });

  return (
    <group ref={group} visible={false}>
      {/* The group's origin is the underside of the blade, so poses place it right on a surface. */}
      <RoundedBox args={[2.1, PEEL_THICK, 2.1]} radius={0.014} smoothness={3} position-y={PEEL_THICK / 2} material={blade} castShadow receiveShadow />
      {/* neck */}
      <mesh position={[0, PEEL_THICK / 2, 1.18]} rotation-x={-Math.PI / 2} material={blade} castShadow>
        <boxGeometry args={[0.36, 0.3, PEEL_THICK]} />
      </mesh>
      {/* handle, angled up from the neck toward the hand so it never drags on the floor */}
      <mesh position={HANDLE_CENTER} rotation-x={Math.PI / 2 - HANDLE_PITCH} material={handle} castShadow>
        <cylinderGeometry args={[0.05, 0.055, HANDLE_LENGTH, 14]} />
      </mesh>
    </group>
  );
}
