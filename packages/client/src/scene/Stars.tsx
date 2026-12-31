import { useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { createRandom } from './landscape';

const COUNT = 500;
const DISTANCE = 235;

/** Ciel de nuit : des étoiles et une lune, pour ceux qui trouvent le temps de lever la tête. */
export function Stars() {
  const geometry = useMemo(() => {
    const random = createRandom(99);
    const positions = Array.from({ length: COUNT }, () => {
      const angle = random() * Math.PI * 2;
      const height = 0.08 + random() * 0.9;
      const radius = Math.sqrt(1 - height * height);
      return [Math.cos(angle) * radius * DISTANCE, height * DISTANCE, Math.sin(angle) * radius * DISTANCE];
    }).flat();
    return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3));
  }, []);
  return (
    <>
      <points geometry={geometry} frustumCulled={false}>
        <pointsMaterial color="#ffffff" size={2.2} sizeAttenuation={false} fog={false} />
      </points>
      <mesh position={[150, 85, -110]}>
        <icosahedronGeometry args={[13, 2]} />
        <meshBasicMaterial color="#f4f0dc" fog={false} />
      </mesh>
    </>
  );
}
