import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { useGameStore } from '../game/store';
import { Baked } from './Baked';
import { Block } from './Block';

/** Téléphone de chantier. Quand il sonne, il le fait savoir. */
export function PhoneBooth() {
  const handset = useRef<Group>(null);
  const isRinging = useGameStore((state) => state.game.isPhoneRinging);
  useFrame(({ clock }) => {
    if (!handset.current) return;
    const t = clock.elapsedTime;
    // Deux secousses, une pause : tout le monde sait lire un téléphone.
    const shake = isRinging && t % 1.6 < 1 ? Math.sin(t * 60) * 0.12 : 0;
    handset.current.rotation.z = shake;
    handset.current.position.y = 1.36 + Math.abs(shake) * 0.4;
  });
  return (
    <>
      <Baked>
        <Block size={[0.14, 1.5, 0.14]} color="#5d6872" position={[0, 0.75, 0]} />
        <Block size={[0.5, 0.62, 0.3]} color="#f0b429" position={[0, 1.3, 0.12]} />
        <Block size={[0.72, 0.08, 0.6]} color="#39444d" position={[0, 1.86, 0]} />
        <Block size={[0.06, 0.5, 0.5]} color="#39444d" position={[0.33, 1.62, 0]} />
        <Block size={[0.06, 0.5, 0.5]} color="#39444d" position={[-0.33, 1.62, 0]} />
      </Baked>
      <group ref={handset} position={[0, 1.36, -0.09]}>
        <Block size={[0.12, 0.4, 0.09]} color="#d8402a" position={[0, 0, 0]} />
        <Block size={[0.16, 0.11, 0.14]} color="#d8402a" position={[0, 0.2, -0.03]} />
        <Block size={[0.16, 0.11, 0.14]} color="#d8402a" position={[0, -0.2, -0.03]} />
      </group>
      {isRinging && (
        <Html center position={[0, 2.5, 0]} className="ringing" zIndexRange={[6, 0]}>
          DRING !
        </Html>
      )}
    </>
  );
}
