import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { MathUtils, Quaternion, Vector3 } from 'three';
import type { BufferGeometry, Group } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snapshots } from '../game/snapshots';
import { useLevel } from '../game/useLevel';
import { Baked } from './Baked';
import { box, post, range } from './geometry-kit';
import { InstancedField } from './models';
import type { Placement } from './models';

const SEGMENT = 2.4;
/** La route passe ici, barrée par une barrière levante. */
const ROAD_GAP = 3.4;
/** À gauche de cette ligne c'est le camp ; à droite, le chantier commence et la clôture change de tête. */
const SITE_X = -33;

/** Clôture de pâture : deux lisses et un poteau. */
const createPasture = (): BufferGeometry =>
  mergeGeometries([
    post(0.1, 1.35, '#7a5230', [-SEGMENT / 2, 0.67, 0], 6),
    box([SEGMENT, 0.13, 0.07], '#a5723c', [0, 1.05, 0]),
    box([SEGMENT, 0.13, 0.07], '#96683a', [0, 0.6, 0.01]),
  ]);

/** Barrière de chantier rouge et blanche. */
const createWorks = (): BufferGeometry =>
  mergeGeometries([
    ...range(6).map((i) => box([SEGMENT / 6, 0.34, 0.06], i % 2 ? '#f4f1e8' : '#d8402a', [-SEGMENT / 2 + (SEGMENT / 6) * (i + 0.5), 1.02, 0])),
    ...[-0.95, 0.95].flatMap((x) => [box([0.08, 1.2, 0.08], '#5d6872', [x, 0.6, 0]), box([0.12, 0.08, 0.7], '#39444d', [x, 0.04, 0])]),
    box([SEGMENT - 0.3, 0.07, 0.05], '#8d9ca8', [0, 0.45, 0]),
  ]);

const HALF_PI = Math.PI / 2;

export function Fences() {
  const { gorge, area } = useLevel();
  const pasture = useMemo(createPasture, []);
  const works = useMemo(createWorks, []);
  const lines = useMemo(() => {
    const result: { pasture: Placement[]; works: Placement[] } = { pasture: [], works: [] };
    const add = (from: number, to: number, place: (at: number) => Omit<Placement, 'y' | 'scale'>): void => {
      const count = Math.round(Math.abs(to - from) / SEGMENT);
      for (let i = 0; i < count; i++) {
        const spot = place(MathUtils.lerp(from, to, (i + 0.5) / count));
        const isSite = spot.x > SITE_X && spot.x < gorge.right + 6;
        result[isSite ? 'works' : 'pasture'].push({ ...spot, y: 0, scale: 1 });
      }
    };
    for (const side of [-1, 1]) {
      const z = side * area.halfDepth;
      add(area.left, gorge.left - 0.3, (x) => ({ x, z, rotation: 0 }));
      add(gorge.right + 0.3, area.right, (x) => ({ x, z, rotation: 0 }));
      for (const x of [area.left, area.right]) add(side * ROAD_GAP, side * area.halfDepth, (at) => ({ x, z: at, rotation: HALF_PI }));
    }
    return result;
  }, [gorge, area]);
  return (
    <>
      {([['pasture', pasture], ['works', works]] as const).map(([name, geometry]) => (
        <InstancedField key={name} geometry={geometry} placements={lines[name]}>
          <meshStandardMaterial vertexColors roughness={0.85} />
        </InstancedField>
      ))}
      <RoadGate x={area.left} />
      <RoadGate x={area.right} />
    </>
  );
}

const OPEN_DISTANCE = 34;
const position = new Vector3();
const rotation = new Quaternion();

/** Barrière levante : elle se lève pour le convoi, jamais pour les ouvriers. */
function RoadGate({ x }: { x: number }) {
  const arm = useRef<Group>(null);
  useFrame((_, delta) => {
    if (!arm.current) return;
    const isOpen = snapshots.sample('vehicle', position, rotation) && Math.abs(position.x - x) < OPEN_DISTANCE;
    arm.current.rotation.x = MathUtils.damp(arm.current.rotation.x, isOpen ? -1.35 : 0, 5, delta);
  });
  return (
    <group position={[x, 0, 0]}>
      <Baked>
        <mesh castShadow position={[0, 0.6, ROAD_GAP]}>
          <boxGeometry args={[0.45, 1.2, 0.45]} />
          <meshStandardMaterial color="#f0b429" />
        </mesh>
        <mesh castShadow position={[0, 0.5, -ROAD_GAP]}>
          <boxGeometry args={[0.2, 1, 0.2]} />
          <meshStandardMaterial color="#5d6872" />
        </mesh>
      </Baked>
      <group ref={arm} position={[0, 1.05, ROAD_GAP]}>
      <Baked>
          {range(8).map((i) => (
            <mesh key={i} castShadow position={[0, 0, -(i + 0.5) * ((ROAD_GAP * 2) / 8)]}>
              <boxGeometry args={[0.12, 0.16, (ROAD_GAP * 2) / 8]} />
              <meshStandardMaterial color={i % 2 ? '#f4f1e8' : '#d8402a'} />
            </mesh>
          ))}
      </Baked>
      </group>
    </group>
  );
}
