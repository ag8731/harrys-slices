import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/**
 * Shared cel-shading kit. Every lit surface in the hero uses `toonMaterial`,
 * so the whole scene gets the same hard light bands, painted rim highlight and
 * (for wet or shiny things) a crisp specular dot.
 */

/** Light bands as [dot(N, L) threshold, brightness], ascending. */
const BANDS: readonly (readonly [number, number])[] = [
  [-1, 0.38],
  [0.08, 0.7],
  [0.42, 1],
];

let gradient: THREE.DataTexture | null = null;

/** A tiny lookup texture with nearest filtering, so lighting snaps into bands. Shared; never disposed. */
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const N = 64;
  const data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const dotNL = ((i + 0.5) / N) * 2 - 1;
    let value = BANDS[0][1];
    for (const [threshold, v] of BANDS) if (dotNL >= threshold) value = v;
    data.set([value * 255, value * 255, value * 255, 255], i * 4);
  }
  gradient = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

type Shader = THREE.WebGLProgramParametersWithUniforms;

export interface ToonOptions extends THREE.MeshToonMaterialParameters {
  /** Strength of the light painted along silhouette edges (0 = off). */
  rim?: number;
  rimColor?: THREE.ColorRepresentation;
  /** Strength of a hard specular dot, for sauce, tomatoes, olives, honey, metal. */
  gloss?: number;
  /** Higher = smaller highlight. */
  shininess?: number;
  /** Extra shader edits, applied after the toon extras. */
  patch?: (shader: Shader) => void;
  /** Distinguishes compiled programs when `patch` differs between materials. */
  key?: string;
}

const TOON_EXTRAS = /* glsl */ `
  {
    vec3 toonView = normalize(vViewPosition);
    float toonFacing = clamp(dot(normal, toonView), 0.0, 1.0);
    float toonRim = smoothstep(0.66, 0.7, 1.0 - toonFacing);
    outgoingLight = mix(outgoingLight, diffuseColor.rgb * uRimColor, toonRim * uRim);
    #if NUM_DIR_LIGHTS > 0
      vec3 toonHalf = normalize(directionalLights[0].direction + toonView);
      float toonSpec = pow(max(dot(normal, toonHalf), 0.0), uShininess);
      outgoingLight = mix(outgoingLight, vec3(1.0, 0.97, 0.9), smoothstep(0.55, 0.6, toonSpec) * uGloss);
    #endif
  }
`;

export function toonMaterial({ rim = 0.3, rimColor = '#ffe2b8', gloss = 0, shininess = 60, patch, key, ...params }: ToonOptions = {}): THREE.MeshToonMaterial {
  const material = new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...params });
  const uniforms = {
    uRim: { value: rim },
    uRimColor: { value: new THREE.Color(rimColor) },
    uGloss: { value: gloss },
    uShininess: { value: shininess },
  };
  material.userData.toon = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform vec3 uRimColor;\nuniform float uGloss;\nuniform float uShininess;')
      .replace('#include <opaque_fragment>', `${TOON_EXTRAS}\n#include <opaque_fragment>`);
    patch?.(shader);
  };
  // All toon materials share this onBeforeCompile source, so tell three when the patch differs.
  const cacheKey = `toon:${key ?? patch?.toString() ?? ''}`;
  material.customProgramCacheKey = () => cacheKey;
  return material;
}

/** Memoized toon material for JSX (`<mesh material={useToon({...})}>`), disposed on unmount. */
export function useToon(options: ToonOptions, deps: readonly unknown[] = []): THREE.MeshToonMaterial {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass the deps that matter
  const material = useMemo(() => toonMaterial(options), deps);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}
