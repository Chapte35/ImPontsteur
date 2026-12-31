import { PLAYER } from '@pont/shared';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Mesh } from 'three';
import { useLevel } from '../game/useLevel';
import { useQuality } from '../game/useQuality';

const GROUND_Y = 0.04;
const FEET = PLAYER.halfHeight + PLAYER.radius;
const STEP = 0.3;

/** Rond sombre sous les pieds quand les ombres sont coupées : sans lui, impossible de juger un saut. */
export function GroundMark() {
  const { shadows } = useQuality();
  return shadows === 0 ? <Mark /> : null;
}

function Mark() {
  const ref = useRef<Mesh>(null);
  const { gorge } = useLevel();
  useFrame(() => {
    const body = ref.current?.parent;
    if (!ref.current || !body) return;
    const { x, y } = body.position;
    const height = y - FEET;
    // Au-dessus du ravin, rien ne dit qu'il y a un plancher : on ne marque que si les pieds sont posés.
    const isOverGorge = x > gorge.left && x < gorge.right;
    ref.current.visible = height > -STEP && (!isOverGorge || height < STEP);
    ref.current.position.y = GROUND_Y - y;
    ref.current.scale.setScalar(1 / (1 + Math.max(0, height) * 0.35));
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} renderOrder={1}>
      <circleGeometry args={[0.42, 14]} />
      <meshBasicMaterial color="#10202a" transparent opacity={0.3} depthWrite={false} />
    </mesh>
  );
}
