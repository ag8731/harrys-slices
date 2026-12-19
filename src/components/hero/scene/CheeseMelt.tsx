import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { cheeseMelt } from '../timeline';
import { MELT_Y, SAUCE_RADIUS } from './dough-geometry';
import { toonMaterial } from './toon';
import type { CheeseBlob } from './topping-layers';
import type { Progress } from './types';

export const MAX_BLOBS = 32;

/**
 * Molten cheese pools. A disc on top of the sauce draws a metaball field
 * around every piece of cheese; as the pie bakes the threshold drops, so the
 * pools spread out from under each piece and run together, with golden
 * blisters on top.
 */
export function CheeseMelt({ progress, blobs, color, bakedColor }: { progress: Progress; blobs: CheeseBlob[]; color: string; bakedColor: string }) {
  const mesh = useRef<THREE.Mesh>(null!);
  const uniforms = useMemo(() => {
    // Disc-local coordinates: the disc is rotated flat, so local y = -world z.
    const data = Array.from({ length: MAX_BLOBS }, (_, i) => {
      const b = blobs[i];
      return b ? new THREE.Vector3(b.x, -b.z, b.size) : new THREE.Vector3(0, 0, 0);
    });
    return { uBlobs: { value: data }, uCount: { value: Math.min(blobs.length, MAX_BLOBS) }, uMelt: { value: 0 } };
  }, [blobs]);

  const material = useMemo(
    () =>
      toonMaterial({
        color: bakedColor,
        rim: 0,
        gloss: 0.35,
        shininess: 20,
        key: 'cheese-melt',
        patch: (shader) => {
          Object.assign(shader.uniforms, uniforms);
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vMeltUv;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMeltUv = position.xy;');
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
              varying vec2 vMeltUv;
              uniform vec3 uBlobs[${MAX_BLOBS}];
              uniform int uCount;
              uniform float uMelt;
              float meltHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.743); }
              float meltNoise(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                f = f * f * (3.0 - 2.0 * f);
                return mix(mix(meltHash(i), meltHash(i + vec2(1.0, 0.0)), f.x), mix(meltHash(i + vec2(0.0, 1.0)), meltHash(i + vec2(1.0, 1.0)), f.x), f.y);
              }`,
            )
            .replace(
              '#include <clipping_planes_fragment>',
              `#include <clipping_planes_fragment>
              float field = 0.0;
              for (int i = 0; i < ${MAX_BLOBS}; i++) {
                if (i >= uCount) break;
                vec2 d = vMeltUv - uBlobs[i].xy;
                // 1/d^4 falloff keeps each pool local: close neighbours merge,
                // but the whole pie doesn't flood once there are 20+ pieces.
                float f = uBlobs[i].z * uBlobs[i].z / max(dot(d, d), 1e-5);
                field += f * f;
              }
              // Each pool's radius grows from half to ~1.35x the piece size.
              float k = mix(0.5, 1.35, uMelt);
              float level = field * k * k * k * k;
              // A wobbly edge, so the pools look poured rather than drawn with a compass.
              level *= 0.9 + 0.2 * meltNoise(vMeltUv * 22.0);
              if (level < 1.0 || length(vMeltUv) > ${(SAUCE_RADIUS * 0.97).toFixed(3)}) discard;`,
            )
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
              // Darker band at the edge of each pool, then golden-brown blisters inside.
              diffuseColor.rgb *= mix(0.86, 1.0, step(1.8, level));
              float blister = step(0.7, meltNoise(vMeltUv * 15.0 + 7.0)) * step(4.0, level) * smoothstep(0.4, 1.0, uMelt);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.6, 0.26), blister * 0.8);`,
            );
        },
      }),
    [uniforms, bakedColor],
  );
  useEffect(() => () => material.dispose(), [material]);

  const raw = useMemo(() => new THREE.Color(color), [color]);
  const baked = useMemo(() => new THREE.Color(bakedColor), [bakedColor]);

  useFrame(() => {
    const melt = cheeseMelt(progress.p);
    uniforms.uMelt.value = melt;
    material.color.copy(raw).lerp(baked, Math.min(1, melt * 1.5));
    mesh.current.visible = melt > 0;
  });

  return (
    <mesh ref={mesh} material={material} rotation-x={-Math.PI / 2} position-y={MELT_Y} visible={false} receiveShadow>
      <circleGeometry args={[SAUCE_RADIUS, 96]} />
    </mesh>
  );
}
