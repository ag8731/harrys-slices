import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { bakeAmount, doughShape, kneadState, range, stageProgress } from '../timeline';
import { DoughGeometry, charTexture } from './dough-geometry';
import { softDotTexture } from './textures';
import type { Progress } from './types';

export function Dough({ progress }: { progress: Progress }) {
  const mesh = useRef<THREE.Mesh>(null!);
  const dough = useMemo(() => new DoughGeometry(), []);
  useEffect(() => () => dough.dispose(), [dough]);

  const { material, uniforms } = useMemo(() => {
    const u = { uChar: { value: charTexture() }, uBake: { value: 0 } };
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 charUv;\nvarying vec2 vCharUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCharUv = charUv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uChar;\nuniform float uBake;\nvarying vec2 vCharUv;')
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\nfloat charAmt = texture2D(uChar, vCharUv).r * uBake;\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.09, 0.05), charAmt);',
        );
    };
    return { material: m, uniforms: u };
  }, []);
  useEffect(
    () => () => {
      uniforms.uChar.value.dispose();
      material.dispose();
    },
    [material, uniforms],
  );

  useFrame(() => {
    const p = progress.p;
    const bake = bakeAmount(p);
    dough.update(doughShape(p), bake);
    uniforms.uBake.value = bake;

    const k = kneadState(p);
    // Press down and push forward, then fold and turn a quarter.
    mesh.current.scale.set(1 + 0.12 * k.squash, 1 - 0.38 * k.squash, 1 + 0.3 * k.squash);
    mesh.current.rotation.set(-0.22 * k.squash, k.turn, 0);
    mesh.current.position.set(0, 0, 0.06 * k.squash);

    // Gentle rubbery wobble while stretching.
    const stretch = stageProgress(p, 'stretch');
    if (stretch > 0 && stretch < 1) {
      const w = Math.sin(stretch * Math.PI * 6) * 0.04 * (1 - stretch);
      mesh.current.scale.set(1 + w, 1, 1 - w);
    }
  });

  return (
    <>
      <mesh ref={mesh} geometry={dough.geometry} material={material} castShadow receiveShadow />
      <FlourPuff progress={progress} />
    </>
  );
}

const PUFF_COUNT = 90;

/** Little bursts of flour each time the dough is pressed. */
function FlourPuff({ progress }: { progress: Progress }) {
  const points = useRef<THREE.Points>(null!);
  const { geometry, dirs, material } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFF_COUNT * 3), 3));
    const d: number[] = [];
    for (let i = 0; i < PUFF_COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 0.35 + Math.random() * 0.5;
      d.push(Math.cos(a) * speed, 0.15 + Math.random() * 0.45, Math.sin(a) * speed);
    }
    const m = new THREE.PointsMaterial({
      size: 0.035,
      map: softDotTexture(),
      transparent: true,
      depthWrite: false,
      color: '#fffaf0',
      opacity: 0,
    });
    return { geometry: g, dirs: d, material: m };
  }, []);

  useEffect(
    () => () => {
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame(() => {
    const k = kneadState(progress.p);
    // Puff starts as the press peaks and drifts out as the dough is folded.
    const t = range(k.phase, 0.4, 1);
    const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < PUFF_COUNT; i++) {
      const spread = 0.25 + t * 0.9;
      arr[i * 3] = dirs[i * 3] * spread;
      arr[i * 3 + 1] = 0.04 + dirs[i * 3 + 1] * t * 0.9 - t * t * 0.25;
      arr[i * 3 + 2] = dirs[i * 3 + 2] * spread;
    }
    pos.needsUpdate = true;
    material.opacity = k.phase > 0 && t > 0 ? Math.sin(Math.PI * t) * 0.75 : 0;
    points.current.visible = material.opacity > 0.01;
  });

  return <points ref={points} geometry={geometry} material={material} />;
}
