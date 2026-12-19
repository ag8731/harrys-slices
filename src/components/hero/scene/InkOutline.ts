import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import * as THREE from 'three';

/**
 * Hand-inked outlines from the depth buffer, plus a little paper grain.
 *
 * 1/z is linear across any flat surface in screen space, so its Laplacian is
 * ~0 on planes, small on gentle curves, larger at creases and huge at
 * silhouettes. Thresholding it (relative to 1/z, so it works at any distance)
 * gives clean ink lines without a separate normal pass. That keeps it cheap on
 * phones, and it respects shader discards (the oven mouth, the spreading
 * sauce) and skips transparent things like steam and flames.
 */
const fragment = /* glsl */ `
uniform vec3 uInk;
uniform float uThickness;
uniform float uFadeNear;
uniform float uFadeFar;
uniform float uGrain;
uniform float uLow;
uniform float uHigh;

float invZ(const in vec2 uv) {
  return 1.0 / max(-getViewZ(readDepth(uv)), 1e-4);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  // Sample the (nearest-filtered) depth buffer at exact texel centers, a whole
  // number of texels apart. An offset that lands on a texel boundary gets
  // rounded either way depending on the GPU (Apple GPUs flip row by row), which
  // makes the stencil lopsided and draws false ink stripes across flat floors.
  vec2 c = (floor(uv * resolution) + 0.5) * texelSize;
  vec2 o = texelSize * max(1.0, floor(uThickness + 0.5));
  float zc = max(-getViewZ(readDepth(c)), 1e-4);
  float ic = 1.0 / zc;
  float l = invZ(c + vec2(-o.x, 0.0));
  float r = invZ(c + vec2(o.x, 0.0));
  float d = invZ(c + vec2(0.0, -o.y));
  float u = invZ(c + vec2(0.0, o.y));
  float ld = invZ(c + vec2(-o.x, -o.y));
  float rd = invZ(c + vec2(o.x, -o.y));
  float lu = invZ(c + vec2(-o.x, o.y));
  float ru = invZ(c + vec2(o.x, o.y));
  float lap = abs(12.0 * ic - 2.0 * (l + r + d + u) - (ld + rd + lu + ru)) / ic;
  float edge = smoothstep(uLow, uHigh, lap);
  // Fade by the nearest surface in the neighbourhood, so a silhouette against
  // a far background is inked on both sides, but distant clutter fades out.
  float nearest = 1.0 / max(max(max(ic, l), max(r, d)), max(max(u, ld), max(rd, max(lu, ru))));
  edge *= 1.0 - smoothstep(uFadeNear, uFadeFar, nearest);

  vec3 color = mix(inputColor.rgb, uInk, edge * 0.92);
  // Static paper grain: reads as printed illustration rather than film noise.
  color *= 1.0 + (hash12(floor(uv * resolution)) - 0.5) * uGrain;
  outputColor = vec4(color, inputColor.a);
}
`;

/** Default view distances over which lines fade out. */
export const INK_FADE = [8, 14] as const;

export interface InkOutlineOptions {
  ink?: THREE.ColorRepresentation;
  /** Line width in pixels (scale with device pixel ratio). */
  thickness?: number;
  fadeNear?: number;
  fadeFar?: number;
  grain?: number;
}

export class InkOutlineEffect extends Effect {
  constructor({ ink = '#2b1a10', thickness = 1, fadeNear = INK_FADE[0], fadeFar = INK_FADE[1], grain = 0.05 }: InkOutlineOptions = {}) {
    super('InkOutlineEffect', fragment, {
      attributes: EffectAttribute.DEPTH,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ['uInk', new THREE.Uniform(new THREE.Color(ink))],
        ['uThickness', new THREE.Uniform(thickness)],
        ['uFadeNear', new THREE.Uniform(fadeNear)],
        ['uFadeFar', new THREE.Uniform(fadeFar)],
        ['uGrain', new THREE.Uniform(grain)],
        ['uLow', new THREE.Uniform(0.006)],
        ['uHigh', new THREE.Uniform(0.02)],
      ]),
    });
  }

  /** Line width in pixels; rounded to whole pixels in the shader. */
  set thickness(value: number) {
    this.uniforms.get('uThickness')!.value = value;
  }

  /** View distances over which lines fade out (scale with the camera when it backs off). */
  setFade(near: number, far: number) {
    this.uniforms.get('uFadeNear')!.value = near;
    this.uniforms.get('uFadeFar')!.value = far;
  }
}
