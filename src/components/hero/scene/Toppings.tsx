import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Recipe } from '../../../data/recipes';
import { range, stageProgress } from '../timeline';
import { softDotTexture } from './textures';
import { buildLayers, honeyCurve } from './topping-layers';
import type { Progress } from './types';

/** Cheese, toppings and post-bake finishes for the current recipe. */
export function Toppings({ progress, recipe }: { progress: Progress; recipe: Recipe }) {
  const layers = useMemo(() => buildLayers(recipe), [recipe]);
  useEffect(() => () => layers.forEach((l) => l.dispose()), [layers]);
  useFrame(() => {
    for (const layer of layers) layer.update(progress.p);
  });
  return (
    <>
      {layers.map((l) => (
        <primitive key={l.key} object={l.mesh} />
      ))}
      {recipe.finish.includes('hot-honey') && <HotHoney progress={progress} recipe={recipe} />}
    </>
  );
}

function HotHoney({ progress, recipe }: { progress: Progress; recipe: Recipe }) {
  const mesh = useRef<THREE.Mesh>(null!);
  const geometry = useMemo(() => new THREE.TubeGeometry(honeyCurve(recipe), 320, 0.009, 6, false), [recipe]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(() => {
    const t = range(stageProgress(progress.p, 'out'), 0.62, 0.9);
    const total = geometry.index!.count;
    const perSegment = 6 * 6; // radialSegments * 6 indices
    geometry.setDrawRange(0, Math.floor((t * total) / perSegment) * perSegment);
    mesh.current.visible = t > 0;
  });

  return (
    <mesh ref={mesh} geometry={geometry} castShadow>
      <meshStandardMaterial color="#e28c1c" emissive="#6b2f00" emissiveIntensity={0.35} roughness={0.15} transparent opacity={0.92} />
    </mesh>
  );
}

const STEAM_COUNT = 40;

/** Wisps of steam rising off the fresh pie. */
export function Steam({ progress }: { progress: Progress }) {
  const points = useRef<THREE.Points>(null!);
  const { geometry, material, seeds } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STEAM_COUNT * 3), 3));
    const s = Array.from({ length: STEAM_COUNT }, () => ({
      x: (Math.random() - 0.5) * 1.2,
      z: (Math.random() - 0.5) * 1.2,
      offset: Math.random(),
      speed: 0.12 + Math.random() * 0.1,
    }));
    const m = new THREE.PointsMaterial({ size: 0.16, map: softDotTexture(), transparent: true, depthWrite: false, opacity: 0, color: '#ffffff' });
    return { geometry: g, material: m, seeds: s };
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame(({ clock }) => {
    const strength = range(stageProgress(progress.p, 'out'), 0.3, 0.7);
    points.current.visible = strength > 0;
    if (strength <= 0) return;
    material.opacity = 0.22 * strength;
    const arr = (geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
    const time = clock.elapsedTime;
    seeds.forEach((s, i) => {
      const life = (time * s.speed + s.offset) % 1;
      arr[i * 3] = s.x + Math.sin(time + i) * 0.05 * life;
      arr[i * 3 + 1] = 0.1 + life * 0.9;
      arr[i * 3 + 2] = s.z;
    });
    geometry.getAttribute('position').needsUpdate = true;
  });

  return <points ref={points} geometry={geometry} material={material} />;
}
