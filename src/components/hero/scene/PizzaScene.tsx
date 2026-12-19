import { useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import type { Recipe } from '../../../data/recipes';
import { cameraAt, pizzaPose, range, smooth } from '../timeline';
import { Dough } from './Dough';
import { Kitchen, Peel } from './Kitchen';
import { Oven } from './Oven';
import { Ladle, Sauce } from './Sauce';
import { Steam, Toppings } from './Toppings';
import type { Progress } from './types';

interface Props {
  progress: Progress;
  recipe: Recipe;
  active: boolean;
  /** No caption-avoiding offset; used to render clean product shots. */
  clean?: boolean;
}

export default function PizzaScene({ progress, recipe, active, clean = false }: Props) {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.75]}
      frameloop={active ? 'always' : 'never'}
      camera={{ fov: 38, near: 0.05, far: 40, position: [0, 1, 2] }}
      gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: clean }}
      aria-hidden
    >
      <color attach="background" args={['#16110e']} />
      <fog attach="fog" args={['#16110e', 7.5, 17]} />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={1.6} color="#ffe2c0" position={[0, 5, 2]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
        <Lightformer intensity={0.8} color="#ff9a52" position={[-4, 1, -4]} rotation-y={Math.PI / 3} scale={[4, 2, 1]} />
        <Lightformer intensity={0.5} color="#fff5e6" position={[4, 2, 3]} rotation-y={-Math.PI / 3} scale={[3, 3, 1]} />
      </Environment>
      <Kitchen />
      <Oven progress={progress} />
      <Peel progress={progress} />
      <Pizza progress={progress} recipe={recipe} />
      <Ladle progress={progress} sauce={recipe.sauce} />
      <CameraRig progress={progress} clean={clean} />
    </Canvas>
  );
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
      <Toppings progress={progress} recipe={recipe} />
      <Steam progress={progress} />
    </group>
  );
}

const lookTarget = new THREE.Vector3();

function CameraRig({ progress, clean }: { progress: Progress; clean: boolean }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const pointer = useRef({ x: 0, y: 0 });

  useFrame((state, delta) => {
    const { position, target } = cameraAt(progress.p);
    // Portrait screens: back the camera off so the pizza still fits across.
    const aspect = size.width / Math.max(1, size.height);
    const fit = aspect < 1 ? 1 + (1 / aspect - 1) * 0.6 : 1;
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
