import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { EffectComposer, SMAA } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { Recipe } from '../../../data/recipes';
import { cameraAt, pizzaPose, portraitFit, range, smooth } from '../timeline';
import { Dough } from './Dough';
import { INK_FADE, InkOutlineEffect } from './InkOutline';
import { Kitchen, Peel } from './Kitchen';
import { Oven } from './Oven';
import { Ladle, Sauce } from './Sauce';
import { backdropTexture } from './textures';
import { Steam, Toppings } from './Toppings';
import type { Progress } from './types';

interface Props {
  progress: Progress;
  recipe: Recipe;
  active: boolean;
  /** No caption-avoiding offset; used to render clean product shots. */
  clean?: boolean;
}

/** Fog blends distant things into the middle of the backdrop gradient. */
const FOG = '#2a1c14';
const FOG_RANGE = [7.5, 17] as const;

/**
 * Render scale to start at. Small viewports (phones) have few CSS pixels on a
 * 3x screen, so they can afford 2x, which keeps the ink lines crisp instead of
 * stair-stepped. Big desktop windows stay at 1.5x.
 */
function startDpr(): number {
  const small = window.innerWidth * window.innerHeight <= 1.2e6;
  return Math.max(1, Math.min(window.devicePixelRatio || 1, small ? 2 : 1.5));
}

export default function PizzaScene({ progress, recipe, active, clean = false }: Props) {
  // Start sharp; PerformanceMonitor steps down toward 1x on devices that can't keep up.
  const [maxDpr] = useState(() => (clean ? 2 : startDpr()));
  const [dpr, setDpr] = useState(maxDpr);
  return (
    <Canvas
      flat
      shadows="percentage"
      dpr={dpr}
      frameloop={active ? 'always' : 'never'}
      camera={{ fov: 38, near: 0.1, far: 40, position: [0, 1, 2] }}
      gl={{ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: clean }}
      aria-hidden
    >
      {!clean && (
        <PerformanceMonitor
          onDecline={() => setDpr((d) => Math.max(1, d - 0.5))}
          onIncline={() => setDpr((d) => Math.min(maxDpr, d + 0.5))}
          flipflops={3}
          onFallback={() => setDpr(1)}
        />
      )}
      <Backdrop />
      <Fog />
      <Kitchen />
      <Oven progress={progress} />
      <Peel progress={progress} />
      <Pizza progress={progress} recipe={recipe} />
      <CameraRig progress={progress} clean={clean} />
      <EffectComposer multisampling={0}>
        <Ink />
        <SMAA />
      </EffectComposer>
    </Canvas>
  );
}

/** Warm painted glow behind everything, instead of a flat fill. */
function Backdrop() {
  const scene = useThree((s) => s.scene);
  const texture = useMemo(() => backdropTexture(), []);
  useEffect(() => {
    scene.background = texture;
    return () => {
      scene.background = null;
      texture.dispose();
    };
  }, [scene, texture]);
  return null;
}

/** How far the camera backs off from its keyframes to fit a portrait screen. */
function useFit(): number {
  const size = useThree((s) => s.size);
  return portraitFit(size.width / Math.max(1, size.height));
}

/** Fog distances stretch with the camera, so a phone sees the same haze as a desktop. */
function Fog() {
  const fit = useFit();
  return <fog attach="fog" args={[FOG, FOG_RANGE[0] * fit, FOG_RANGE[1] * fit]} />;
}

function Ink() {
  const effect = useMemo(() => new InkOutlineEffect(), []);
  const pixelRatio = useThree((s) => s.viewport.dpr);
  const fit = useFit();
  useEffect(() => {
    effect.thickness = Math.max(1, Math.round(pixelRatio));
  }, [effect, pixelRatio]);
  useEffect(() => {
    effect.setFade(INK_FADE[0] * fit, INK_FADE[1] * fit);
  }, [effect, fit]);
  useEffect(() => () => effect.dispose(), [effect]);
  return <primitive object={effect} dispose={null} />;
}

function Pizza({ progress, recipe }: { progress: Progress; recipe: Recipe }) {
  const group = useRef<THREE.Group>(null!);
  useFrame(() => {
    const pose = pizzaPose(progress.p);
    group.current.position.set(...pose.position);
    group.current.rotation.set(...pose.rotation);
  });
  return (
    <group ref={group}>
      <Dough progress={progress} />
      <Sauce progress={progress} sauce={recipe.sauce} />
      <Ladle progress={progress} sauce={recipe.sauce} />
      <Toppings progress={progress} recipe={recipe} />
      <Steam progress={progress} />
    </group>
  );
}

const lookTarget = new THREE.Vector3();

function CameraRig({ progress, clean }: { progress: Progress; clean: boolean }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const fit = useFit();
  const pointer = useRef({ x: 0, y: 0 });

  useFrame((state, delta) => {
    const { position, target } = cameraAt(progress.p);
    // Portrait screens: back the camera off so the pizza still fits across.
    // A touch of pointer parallax on desktop.
    const k = 1 - Math.exp(-delta * 3);
    pointer.current.x += (state.pointer.x - pointer.current.x) * k;
    pointer.current.y += (state.pointer.y - pointer.current.y) * k;
    camera.position.set(
      target[0] + (position[0] - target[0]) * fit + pointer.current.x * 0.08,
      target[1] + (position[1] - target[1]) * fit + pointer.current.y * 0.05,
      target[2] + (position[2] - target[2]) * fit,
    );
    lookTarget.set(...target);
    camera.lookAt(lookTarget);

    // Make room for the caption card once it appears: on wide screens it sits
    // on the left, so slide the image right; on phones it sits at the bottom,
    // so slide the image up.
    const cam = camera as THREE.PerspectiveCamera;
    const ramp = clean ? 0 : smooth(range(progress.p, 0, 0.03));
    const wide = size.width >= 640;
    const dx = wide ? -Math.min(0.14 * size.width, 200) * ramp : 0;
    const dy = wide ? 0 : size.height * 0.15 * ramp;
    const v = cam.view;
    if (!v || v.offsetX !== dx || v.offsetY !== dy || v.fullWidth !== size.width || v.fullHeight !== size.height) {
      cam.setViewOffset(size.width, size.height, dx, dy, size.width, size.height);
    }
  });
  return null;
}
