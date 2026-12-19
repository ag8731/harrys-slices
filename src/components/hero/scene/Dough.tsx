import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { bakeAmount, doughShape, doughSquash, kneadState, range, stageProgress } from '../timeline';
import { DoughGeometry, charTexture } from './dough-geometry';
import { toonMaterial } from './toon';
import type { Progress } from './types';

export function Dough({ progress }: { progress: Progress }) {
  const mesh = useRef<THREE.Mesh>(null!);
  const dough = useMemo(() => new DoughGeometry(), []);
  useEffect(() => () => dough.dispose(), [dough]);

  const { material, uniforms } = useMemo(() => {
    const u = { uChar: { value: charTexture() }, uBake: { value: 0 } };
    const m = toonMaterial({
      vertexColors: true,
      rim: 0.35,
      rimColor: '#fff1d6',
      key: 'dough',
      patch: (shader) => {
        Object.assign(shader.uniforms, u);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec2 charUv;\nvarying vec2 vCharUv;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCharUv = charUv;');
        // Two flat tones, like paint: a toasty blush, then crisp leopard spots.
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D uChar;\nuniform float uBake;\nvarying vec2 vCharUv;')
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float charTex = texture2D(uChar, vCharUv).r;
            float toast = smoothstep(0.1, 0.14, charTex) * smoothstep(0.1, 0.6, uBake);
            float spot = smoothstep(0.5, 0.56, charTex) * smoothstep(0.35, 0.9, uBake);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.9, 0.76, 0.6), toast);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.1, 0.05), spot);`,
          );
      },
    });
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
    const sq = doughSquash(p);
    // Press down and push forward, then fold and turn a quarter. On top of
    // that, squash/stretch keeps the volume roughly constant.
    mesh.current.scale.set((1 + 0.12 * k.squash) * (1 - sq * 0.5), (1 - 0.38 * k.squash) * (1 + sq), (1 + 0.3 * k.squash) * (1 - sq * 0.5));
    mesh.current.rotation.set(-0.22 * k.squash, k.turn, 0);
    mesh.current.position.set(0, 0, 0.06 * k.squash);

    // Gentle rubbery wobble while stretching.
    const stretch = stageProgress(p, 'stretch');
    if (stretch > 0.14 && stretch < 1) {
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

const GRAINS = 900;
const HAZE = 70;

const DUST_VERTEX = /* glsl */ `
uniform float uT;      // 0..1 through one puff
uniform float uSpin;   // turns each burst so no two kneads look alike
uniform float uScale;  // framebuffer pixels per world unit at distance 1
attribute vec4 aSeed;  // angle, speed, rise, size
attribute float aHaze; // 0 = fine grain, 1 = soft cloud
varying float vAlpha;
varying float vHaze;
varying float vSeed;
void main() {
  float t = clamp(uT, 0.0, 1.0);
  float a = aSeed.x + uSpin;
  // Shoots out fast, then hangs in the air (air drag).
  float drag = 1.0 - exp(-5.0 * t);
  float r = mix(0.3, 0.4, aHaze) + aSeed.y * drag;
  // Grains arc up and settle back on the counter; the cloud keeps billowing up.
  float grainY = max(0.004, 0.02 + aSeed.z * drag - 0.35 * t * t);
  float hazeY = 0.03 + aSeed.z * drag + 0.06 * t;
  vec3 pos = vec3(cos(a) * r, mix(grainY, hazeY, aHaze), sin(a) * r);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float grow = mix(1.0, 0.4 + 1.2 * drag, aHaze);
  gl_PointSize = aSeed.w * grow * uScale / -mv.z;
  // The cloud thins out before the grains have landed.
  float fadeOut = 1.0 - smoothstep(mix(0.55, 0.2, aHaze), 1.0, t);
  vAlpha = smoothstep(0.0, 0.05, t) * fadeOut;
  vHaze = aHaze;
  vSeed = aSeed.x;
}`;

const DUST_FRAGMENT = /* glsl */ `
varying float vAlpha;
varying float vHaze;
varying float vSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
void main() {
  vec2 pc = gl_PointCoord - 0.5;
  float d = length(pc) * 2.0;
  // Grains are small crisp dots. The cloud is many faint, ragged-edged blobs
  // that overlap into one continuous haze rather than reading as separate puffs.
  float grain = (1.0 - smoothstep(0.5, 1.0, d)) * 0.9;
  float wisp = noise(pc * 4.0 + vSeed * 7.0) * 0.6 + noise(pc * 9.0 - vSeed * 3.0) * 0.4;
  float haze = (1.0 - smoothstep(0.0, 1.0, d + (wisp - 0.5) * 0.7)) * 0.11;
  float a = mix(grain, haze, vHaze) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(1.0, 0.985, 0.96), a);
}`;

/**
 * A burst of fine flour dust each time the dough is pressed: a spray of tiny
 * grains that settle back down, inside a faint cloud that drifts up and thins.
 * It doesn't write depth, so the ink pass leaves it unoutlined, like real dust.
 */
function FlourPuff({ progress }: { progress: Progress }) {
  const points = useRef<THREE.Points>(null!);
  const { geometry, material } = useMemo(() => {
    const total = GRAINS + HAZE;
    const seed = new Float32Array(total * 4);
    const haze = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const isHaze = i >= GRAINS;
      const angle = Math.random() * Math.PI * 2;
      // Most grains stay close; a few fly far. The cloud spreads less.
      const speed = isHaze ? 0.05 + Math.random() * 0.32 : 0.1 + Math.random() ** 2 * 0.8;
      const rise = isHaze ? 0.06 + Math.random() * 0.3 : 0.03 + Math.random() * 0.32;
      const size = isHaze ? 0.3 + Math.random() * 0.4 : 0.007 + Math.random() ** 2 * 0.02;
      seed.set([angle, speed, rise, size], i * 4);
      haze[i] = isHaze ? 1 : 0;
    }
    const g = new THREE.BufferGeometry();
    // Positions are computed in the shader; this attribute just sets the count.
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('aHaze', new THREE.BufferAttribute(haze, 1));
    const m = new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX,
      fragmentShader: DUST_FRAGMENT,
      uniforms: { uT: { value: 0 }, uSpin: { value: 0 }, uScale: { value: 1 } },
      transparent: true,
      depthWrite: false,
    });
    return { geometry: g, material: m };
  }, []);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame((state) => {
    const k = kneadState(progress.p);
    // Bursts as the press peaks and drifts until the next press.
    const t = range(k.phase, 0.4, 1);
    material.uniforms.uT.value = t;
    material.uniforms.uSpin.value = k.cycle * 2.4;
    material.uniforms.uScale.value = (state.size.height * state.viewport.dpr) / 2;
    points.current.visible = k.phase > 0 && t > 0 && t < 1;
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} />;
}
