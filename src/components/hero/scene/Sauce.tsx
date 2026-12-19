import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SAUCES, type SauceId } from '../../../data/recipes';
import { bakeAmount, range, smooth, stageProgress } from '../timeline';
import { SAUCE_RADIUS, TOP_Y } from './dough-geometry';
import type { Progress } from './types';

const SPIRAL = 0.18;

/** Sauce spread in a ladle spiral from the center outward. */
export function Sauce({ progress, sauce }: { progress: Progress; sauce: SauceId }) {
  const mesh = useRef<THREE.Mesh>(null!);
  const uniforms = useMemo(() => ({ uReveal: { value: 0 } }), []);
  const baseColor = useMemo(() => new THREE.Color(SAUCES[sauce].color), [sauce]);
  const bakedColor = useMemo(() => new THREE.Color(SAUCES[sauce].color).multiplyScalar(0.72), [sauce]);

  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0, transparent: false });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uReveal = uniforms.uReveal;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSauceUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSauceUv = position.xy;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSauceUv;\nuniform float uReveal;')
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          float sr = length(vSauceUv);
          float sa = atan(vSauceUv.y, vSauceUv.x) / 6.2831853 + 0.5;
          float edge = 0.965 + 0.025 * sin(sa * 6.2831853 * 7.0) + 0.012 * sin(sa * 6.2831853 * 19.0 + 1.3);
          if (sr > edge) discard;
          if (sr + sa * ${SPIRAL.toFixed(3)} > uReveal * ${(1 + SPIRAL + 0.02).toFixed(3)}) discard;`,
        )
        // Hand-spread texture: slightly darker swirls and a thinner edge.
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float swirl = sin(sr * 38.0 + sa * 6.2831853 * 3.0) * sin(sr * 17.0 - sa * 6.2831853 * 5.0);
          diffuseColor.rgb *= 0.9 + 0.1 * swirl;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.75 + vec3(0.12, 0.06, 0.02), smoothstep(0.85, 0.97, sr));`,
        );
    };
    return m;
  }, [uniforms]);

  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    const p = progress.p;
    const reveal = smooth(range(stageProgress(p, 'sauce'), 0.08, 0.85));
    uniforms.uReveal.value = reveal;
    mesh.current.visible = reveal > 0;
    material.color.copy(baseColor).lerp(bakedColor, bakeAmount(p));
  });

  return (
    <mesh ref={mesh} material={material} rotation-x={-Math.PI / 2} position-y={TOP_Y + 0.003} scale={SAUCE_RADIUS} receiveShadow>
      <circleGeometry args={[1, 128]} />
    </mesh>
  );
}

/** A ladle that follows the spreading edge of the sauce. */
export function Ladle({ progress, sauce }: { progress: Progress; sauce: SauceId }) {
  const group = useRef<THREE.Group>(null!);
  useFrame(() => {
    const local = stageProgress(progress.p, 'sauce');
    const reveal = smooth(range(local, 0.08, 0.85));
    const visible = local > 0.02 && local < 0.97;
    group.current.visible = visible;
    if (!visible) return;
    const enter = smooth(range(local, 0.02, 0.1)) * (1 - smooth(range(local, 0.86, 0.97)));
    const angle = reveal * Math.PI * 2 * 4;
    const r = Math.min(0.72, reveal * (1 + SPIRAL) * SAUCE_RADIUS * 0.92);
    group.current.position.set(Math.cos(angle) * r, TOP_Y + 0.012 + (1 - enter) * 0.6, Math.sin(angle) * r);
    group.current.rotation.set(0, -angle + Math.PI / 2, 0);
  });

  return (
    <group ref={group} visible={false}>
      {/* bowl, sitting face-down on the sauce */}
      <mesh castShadow position-y={0.13} rotation-x={Math.PI}>
        <sphereGeometry args={[0.13, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#b9bcc0" metalness={0.85} roughness={0.28} side={THREE.DoubleSide} />
      </mesh>
      <mesh position-y={0.11} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.125, 24]} />
        <meshStandardMaterial color={SAUCES[sauce].color} roughness={0.4} />
      </mesh>
      {/* handle rising up and back */}
      <mesh castShadow position={[0, 0.45, 0.24]} rotation-x={-0.6}>
        <cylinderGeometry args={[0.014, 0.014, 0.75, 10]} />
        <meshStandardMaterial color="#b9bcc0" metalness={0.85} roughness={0.28} />
      </mesh>
    </group>
  );
}
