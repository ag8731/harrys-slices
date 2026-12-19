import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { peelPose } from '../timeline';
import { brickTexture, flourTexture, woodTexture } from './textures';
import type { Progress } from './types';

export function Kitchen() {
  const textures = useMemo(() => {
    const counter = woodTexture();
    counter.repeat.set(2.2, 3);
    const wall = brickTexture();
    wall.repeat.set(7, 3);
    return { counter, wall, flour: flourTexture() };
  }, []);
  useEffect(() => () => Object.values(textures).forEach((t) => t.dispose()), [textures]);

  return (
    <>
      <hemisphereLight args={['#ffe6c4', '#2a1a10', 0.7]} />
      <directionalLight
        position={[2.5, 6, 3.5]}
        intensity={2.1}
        color="#fff1dc"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-2.5}
        shadow-camera-right={2.5}
        shadow-camera-top={2.5}
        shadow-camera-bottom={-2.5}
        shadow-camera-near={1}
        shadow-camera-far={14}
      />
      {/* counter */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.002, -2.5]} receiveShadow>
        <planeGeometry args={[9, 12]} />
        <meshStandardMaterial map={textures.counter} roughness={0.78} />
      </mesh>
      {/* dusting of flour where the dough is worked */}
      <mesh rotation-x={-Math.PI / 2} position={[0.1, 0.0008, 0.15]}>
        <planeGeometry args={[3.2, 3.2]} />
        <meshStandardMaterial map={textures.flour} transparent depthWrite={false} roughness={1} />
      </mesh>
      {/* back wall */}
      <mesh position={[0, 3, -8.5]} receiveShadow>
        <planeGeometry args={[16, 7]} />
        <meshStandardMaterial map={textures.wall} color="#9a7666" roughness={1} />
      </mesh>
    </>
  );
}

/** Wooden pizza peel that carries the pie in and out of the oven. */
export function Peel({ progress }: { progress: Progress }) {
  const group = useRef<THREE.Group>(null!);
  const wood = useMemo(() => {
    const t = woodTexture('#c89660', '#ddb07a', '#9c6c3e');
    t.repeat.set(0.6, 0.6);
    return t;
  }, []);
  useEffect(() => () => wood.dispose(), [wood]);

  useFrame(() => {
    const pose = peelPose(progress.p);
    group.current.visible = pose.visible;
    group.current.position.set(...pose.position);
    group.current.rotation.set(...pose.rotation);
  });

  return (
    <group ref={group} visible={false}>
      <RoundedBox args={[2.1, 0.03, 2.1]} radius={0.014} smoothness={3} castShadow receiveShadow>
        <meshStandardMaterial map={wood} roughness={0.7} />
      </RoundedBox>
      {/* neck */}
      <mesh position={[0, 0, 1.18]} rotation-x={-Math.PI / 2} castShadow>
        <boxGeometry args={[0.36, 0.3, 0.03]} />
        <meshStandardMaterial map={wood} roughness={0.7} />
      </mesh>
      {/* handle */}
      <mesh position={[0, 0, 2.48]} rotation-x={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.05, 0.055, 2.4, 14]} />
        <meshStandardMaterial map={wood} roughness={0.65} color="#e2c29a" />
      </mesh>
    </group>
  );
}
