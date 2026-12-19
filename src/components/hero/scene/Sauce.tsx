import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SAUCES, type SauceId } from '../../../data/recipes';
import { bakeAmount, range, smooth, stageProgress } from '../timeline';
import { SAUCE_RADIUS, TOP_Y } from './dough-geometry';
import { toonMaterial, useToon } from './toon';
import type { Progress } from './types';

/** Laps the ladle makes spiralling out from the center; it then circles once along the rim. */
const OUTWARD_TURNS = 3;
const TOTAL_TURNS = OUTWARD_TURNS + 1;
/** Ladle bowl radius, in sauce units (the sauce disc has radius 1). */
const BOWL = 0.13 / SAUCE_RADIUS;

/** How far the sauce has been spread, 0..1. The sauce and the ladle both use this. */
function sauceReveal(p: number): number {
  return smooth(range(stageProgress(p, 'sauce'), 0.08, 0.85));
}

/**
 * The ladle's path, in the sauce disc's own plane (x, y), radius 1 at the rim:
 * an outward spiral, then one lap around the rim so the whole disc gets covered.
 * The sauce shader repeats this formula, so keep the two in step.
 */
function ladlePath(reveal: number): { theta: number; x: number; y: number } {
  const theta = reveal * TOTAL_TURNS * Math.PI * 2;
  const r = Math.min(theta / (Math.PI * 2 * OUTWARD_TURNS), 1) * (1 - BOWL);
  return { theta, x: Math.cos(theta) * r, y: Math.sin(theta) * r };
}

/** Sauce spread by the ladle: exactly the area its bowl has swept so far. */
export function Sauce({ progress, sauce }: { progress: Progress; sauce: SauceId }) {
  const mesh = useRef<THREE.Mesh>(null!);
  const uniforms = useMemo(() => ({ uTheta: { value: 0 }, uLadle: { value: new THREE.Vector2() } }), []);
  const baseColor = useMemo(() => new THREE.Color(SAUCES[sauce].color), [sauce]);
  const bakedColor = useMemo(() => new THREE.Color(SAUCES[sauce].color).multiplyScalar(0.72), [sauce]);

  const material = useMemo(() => {
    return toonMaterial({
      rim: 0,
      key: 'sauce',
      patch: (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vSauceUv;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSauceUv = position.xy;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vSauceUv;\nuniform float uTheta;\nuniform vec2 uLadle;')
          .replace(
            '#include <clipping_planes_fragment>',
            `#include <clipping_planes_fragment>
            float sr = length(vSauceUv);
            float sa = atan(vSauceUv.y, vSauceUv.x) / 6.2831853 + 0.5;
            float edge = 0.965 + 0.025 * sin(sa * 6.2831853 * 7.0) + 0.012 * sin(sa * 6.2831853 * 19.0 + 1.3);
            if (sr > edge) discard;
            // Sauce is wherever the ladle bowl has been: inside the spiral it has
            // traced so far (see ladlePath), plus the bowl's own round footprint.
            float phi = atan(vSauceUv.y, vSauceUv.x);
            float passed = uTheta - mod(uTheta - phi, 6.2831853); // ladle angle when it last swept this direction
            float pathR = min(passed / (6.2831853 * ${OUTWARD_TURNS.toFixed(1)}), 1.0) * ${(1 - BOWL).toFixed(4)};
            float reach = passed < 0.0 ? 0.0 : pathR + ${BOWL.toFixed(4)} + 0.012 * sin(phi * 9.0 + passed);
            if (sr > reach && distance(vSauceUv, uLadle) > ${BOWL.toFixed(4)}) discard;`,
          )
          // Painted look: a flat darker swirl tone, a hard thin edge band, and a
          // few glossy highlight dashes.
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float swirl = sin(sr * 38.0 + sa * 6.2831853 * 3.0) * sin(sr * 17.0 - sa * 6.2831853 * 5.0);
            diffuseColor.rgb *= mix(1.0, 0.93, step(0.45, swirl));
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.7 + vec3(0.1, 0.05, 0.02), smoothstep(0.885, 0.9, sr));
            float dash = smoothstep(0.93, 0.95, sin(sr * 47.0 + sin(sa * 6.2831853 * 3.0) * 2.5));
            dash *= step(0.62, fract(sa * 9.0 + sr * 3.0)) * step(sr, 0.8) * step(0.15, sr);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.4 + vec3(0.12, 0.1, 0.08), dash * 0.85);`,
          );
      },
    });
  }, [uniforms]);

  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    const p = progress.p;
    const reveal = sauceReveal(p);
    const ladle = ladlePath(reveal);
    uniforms.uTheta.value = ladle.theta;
    uniforms.uLadle.value.set(ladle.x, ladle.y);
    mesh.current.visible = reveal > 0;
    material.color.copy(baseColor).lerp(bakedColor, bakeAmount(p));
  });

  return (
    <mesh ref={mesh} material={material} rotation-x={-Math.PI / 2} position-y={TOP_Y + 0.003} scale={SAUCE_RADIUS} receiveShadow>
      <circleGeometry args={[1, 128]} />
    </mesh>
  );
}

/** The ladle spreading the sauce. Mount it in the same group as <Sauce>. */
export function Ladle({ progress, sauce }: { progress: Progress; sauce: SauceId }) {
  const group = useRef<THREE.Group>(null!);
  const steel = useToon({ color: '#c3c7cc', gloss: 0.9, shininess: 24, rim: 0.4, rimColor: '#ffffff' });
  const steelInside = useToon({ color: '#c3c7cc', gloss: 0.9, shininess: 24, rim: 0.4, rimColor: '#ffffff', side: THREE.DoubleSide });
  const sauceTop = useToon({ color: SAUCES[sauce].color, gloss: 0.6, rim: 0 }, [sauce]);
  useFrame(() => {
    const local = stageProgress(progress.p, 'sauce');
    const visible = local > 0.02 && local < 0.97;
    group.current.visible = visible;
    if (!visible) return;
    const enter = smooth(range(local, 0.02, 0.1)) * (1 - smooth(range(local, 0.86, 0.97)));
    const { theta, x, y } = ladlePath(sauceReveal(progress.p));
    // The sauce disc lies flat (rotated -90° about X), so its local y is our -z.
    group.current.position.set(x * SAUCE_RADIUS, TOP_Y + 0.012 + (1 - enter) * 0.6, -y * SAUCE_RADIUS);
    // Keep the handle pointing out from the center, toward the hand holding it.
    group.current.rotation.set(0, Math.atan2(Math.cos(theta), -Math.sin(theta)), 0);
  });

  return (
    <group ref={group} visible={false}>
      {/* bowl, sitting face-down on the sauce */}
      <mesh castShadow position-y={0.13} rotation-x={Math.PI} material={steelInside}>
        <sphereGeometry args={[0.13, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh position-y={0.11} rotation-x={-Math.PI / 2} material={sauceTop}>
        <circleGeometry args={[0.125, 24]} />
      </mesh>
      {/* handle rising up and back from the bowl's rim */}
      <mesh castShadow position={[0, 0.435, 0.327]} rotation-x={0.6} material={steel}>
        <cylinderGeometry args={[0.014, 0.014, 0.75, 10]} />
      </mesh>
    </group>
  );
}
