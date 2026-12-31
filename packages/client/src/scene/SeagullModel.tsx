import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box } from './geometry-kit';
import { createGull } from './gull-geometry';

const SCALE = 1.9;

/** La voleuse. Envergure d'un mètre cinquante, morale nulle. */
export function SeagullModel() {
  const wings = useRef<Group>(null);
  const body = useMemo(() => mergeGeometries(createGull(SCALE)), []);
  const wing = useMemo(
    () => mergeGeometries([box([0.8, 0.05, 0.42], '#aab7c0', [0.4, 0, 0]), box([0.34, 0.052, 0.3], '#39444d', [0.92, 0, -0.03])]),
    [],
  );
  useFrame(({ clock }) => {
    const angle = Math.sin(clock.elapsedTime * 11) * 0.65 + 0.15;
    const [left, right] = wings.current?.children ?? [];
    if (left) left.rotation.z = angle;
    if (right) right.rotation.z = angle;
  });
  return (
    <>
      <mesh geometry={body} castShadow>
        <meshStandardMaterial vertexColors roughness={0.8} />
      </mesh>
      <group ref={wings} position={[0, 0.12, -0.05]}>
        <group>
          <mesh geometry={wing} castShadow>
            <meshStandardMaterial vertexColors roughness={0.8} />
          </mesh>
        </group>
        {/* Demi-tour plutôt que miroir : une échelle négative retournerait les faces. */}
        <group rotation-y={Math.PI}>
          <mesh geometry={wing} castShadow>
            <meshStandardMaterial vertexColors roughness={0.8} />
          </mesh>
        </group>
      </group>
    </>
  );
}
