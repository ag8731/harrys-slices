import { useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const camLocal = new THREE.Vector3();

/**
 * Turns its children about the vertical axis to face the camera (a
 * "cylindrical" billboard, right for flames and steam). Aims at the camera's
 * position in the parent's space, so it stays correct however the parent is
 * rotated, unlike decomposing the camera quaternion into locked Euler angles.
 */
export function YBillboard({ position, children }: { position: [number, number, number]; children: ReactNode }) {
  const group = useRef<THREE.Group>(null!);
  useFrame(({ camera }) => {
    const g = group.current;
    if (!g.parent) return;
    camera.getWorldPosition(camLocal);
    g.parent.worldToLocal(camLocal);
    g.rotation.set(0, Math.atan2(camLocal.x - g.position.x, camLocal.z - g.position.z), 0);
  });
  return (
    <group ref={group} position={position}>
      {children}
    </group>
  );
}
