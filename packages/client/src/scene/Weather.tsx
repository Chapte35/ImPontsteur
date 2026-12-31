import type { Weather as WeatherKind } from '@pont/shared';
import { useFrame } from '@react-three/fiber';
import { useQuality } from '../game/useQuality';
import { useMemo, useRef } from 'react';
import { InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';

interface WeatherSpec {
  count: number;
  color: string;
  size: [number, number, number];
  fall: number;
  drift: number;
  spin: number;
}

const SPECS: Record<Exclude<WeatherKind, 'clear'>, WeatherSpec> = {
  snow: { count: 420, color: '#ffffff', size: [0.07, 0.07, 0.07], fall: 1.6, drift: 0.9, spin: 1 },
  rain: { count: 520, color: '#c3dbe2', size: [0.018, 0.55, 0.018], fall: 19, drift: 0, spin: 0 },
  petals: { count: 170, color: '#ffc2d6', size: [0.13, 0.015, 0.1], fall: 0.9, drift: 2, spin: 2.4 },
  ash: { count: 220, color: '#ff9a55', size: [0.06, 0.06, 0.06], fall: -0.7, drift: 1.4, spin: 2 },
  sand: { count: 200, color: '#f3d59b', size: [0.5, 0.012, 0.012], fall: 0.35, drift: 3.4, spin: 0 },
  fireflies: { count: 70, color: '#ffe98a', size: [0.08, 0.08, 0.08], fall: 0.12, drift: 2.2, spin: 1 },
  leaves: { count: 130, color: '#e08a2e', size: [0.17, 0.02, 0.12], fall: 1.1, drift: 1.8, spin: 3 },
};

/** Volume de précipitations qui suit la caméra : pas la peine de faire pleuvoir là où on ne regarde pas. */
const AREA = { x: 46, y: 22, z: 34 };
const wrap = (value: number, size: number): number => ((value % size) + size) % size;

export function Weather({ kind }: { kind: WeatherKind }) {
  const { density } = useQuality();
  if (kind === 'clear') return null;
  const count = Math.round(SPECS[kind].count * density);
  return <Precipitation key={`${kind}:${count}`} spec={SPECS[kind]} count={count} />;
}

function Precipitation({ spec, count }: { spec: WeatherSpec; count: number }) {
  const ref = useRef<InstancedMesh>(null);
  const seeds = useMemo(
    () => Array.from({ length: count }, () => new Vector3(Math.random() * AREA.x, Math.random() * AREA.y, Math.random() * AREA.z)),
    [count],
  );
  const scratch = useMemo(() => ({ matrix: new Matrix4(), position: new Vector3(), rotation: new Quaternion(), axis: new Vector3(0.5, 0.7, 0.5).normalize() }), []);
  useFrame(({ clock, camera }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    const { matrix, position, rotation, axis } = scratch;
    const one = ONE;
    seeds.forEach((seed, i) => {
      const x = seed.x + Math.sin(t * 0.7 + i) * spec.drift;
      const y = seed.y - t * spec.fall * (0.8 + (i % 5) * 0.1);
      const z = seed.z + Math.cos(t * 0.6 + i * 1.3) * spec.drift;
      // Chaque goutte reste fixe dans le monde, et réapparaît de l'autre côté du volume.
      position.set(
        camera.position.x - AREA.x / 2 + wrap(x - camera.position.x, AREA.x),
        camera.position.y - AREA.y / 2 + wrap(y - camera.position.y, AREA.y),
        camera.position.z - AREA.z / 2 + wrap(z - camera.position.z, AREA.z),
      );
      if (spec.spin > 0) rotation.setFromAxisAngle(axis, t * spec.spin + i);
      mesh.setMatrixAt(i, matrix.compose(position, rotation, one));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={spec.size} />
      <meshBasicMaterial color={spec.color} transparent opacity={0.8} />
    </instancedMesh>
  );
}

const ONE = new Vector3(1, 1, 1);
