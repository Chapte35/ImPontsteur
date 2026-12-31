import { useFrame } from '@react-three/fiber';
import type { StationDef, StationKind } from '@pont/shared';
import { useEffect, useRef } from 'react';
import type { ReactElement } from 'react';
import { MathUtils, Vector3 } from 'three';
import type { Group, Mesh } from 'three';
import { live, onFx } from '../game/live';
import { useGameStore } from '../game/store';
import { useLevel } from '../game/useLevel';
import { PieceMesh } from './BridgeParts';

const STEEL = '#5d6872';
const YELLOW = '#f0b429';
const DARK = '#39444d';

const MODELS: Record<StationKind, (props: { station: StationDef }) => ReactElement> = {
  winch: Winch,
  cannon: Cannon,
  saw: Saw,
  mixer: Mixer,
  crane: CraneControls,
  hook: ContainerYard,
  mast: CraneMast,
  capstan: Capstan,
  buoy: BuoyPost,
};

/** Machines du chantier, différentes selon le pont. */
export function Stations() {
  return useLevel().stations.map((station: StationDef) => {
    const Model = MODELS[station.kind];
    return (
      <group key={station.id} position={[station.position.x, 0, station.position.z]}>
        <Model station={station} />
      </group>
    );
  });
}

function Block({ size, color, position }: { size: [number, number, number]; color: string; position: [number, number, number] }) {
  return (
    <mesh castShadow receiveShadow position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  );
}

/** Treuil à manivelle : tourne quand la pile bouge. */
function Winch() {
  const crank = useRef<Group>(null);
  const height = useRef(0);
  useFrame(() => {
    const total = live.piers.reduce((sum, value) => sum + value, 0);
    if (crank.current) crank.current.rotation.z += (total - height.current) * 40;
    height.current = total;
  });
  return (
    <>
      <Block size={[0.95, 0.24, 0.95]} color={STEEL} position={[0, 0.12, 0]} />
      <Block size={[0.5, 0.8, 0.1]} color={YELLOW} position={[0, 0.6, -0.36]} />
      <Block size={[0.5, 0.8, 0.1]} color={YELLOW} position={[0, 0.6, 0.36]} />
      <group ref={crank} position-y={0.75}>
        <mesh castShadow rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.24, 0.24, 0.62, 12]} />
          <meshStandardMaterial color="#a5723c" roughness={0.9} />
        </mesh>
        <Block size={[0.09, 0.5, 0.09]} color={DARK} position={[0, 0.2, 0.5]} />
        <mesh castShadow position={[0, 0.42, 0.66]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.06, 0.06, 0.3, 8]} />
          <meshStandardMaterial color="#c8502f" />
        </mesh>
      </group>
    </>
  );
}

/** Canon à câble : recule à chaque tir. */
function Cannon() {
  const barrel = useRef<Group>(null);
  const recoil = useRef(0);
  useEffect(
    () =>
      onFx((kind) => {
        if (kind === 'cannon') recoil.current = 1;
      }),
    [],
  );
  useFrame((_, delta) => {
    recoil.current = Math.max(0, recoil.current - delta * 1.8);
    if (barrel.current) barrel.current.position.x = -recoil.current * 0.55;
  });
  return (
    <>
      <Block size={[1.7, 0.25, 0.9]} color="#8a5a34" position={[-0.1, 0.45, 0]} />
      {[-0.55, 0.55].flatMap((z) =>
        [-0.6, 0.55].map((x) => (
          <mesh key={`${x}:${z}`} castShadow position={[x, 0.36, z]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.36, 0.36, 0.14, 12]} />
            <meshStandardMaterial color="#6a4526" roughness={0.9} />
          </mesh>
        )),
      )}
      <group ref={barrel}>
        <group position={[0.1, 0.95, 0]} rotation-z={0.32}>
          <mesh castShadow rotation-z={-Math.PI / 2}>
            <cylinderGeometry args={[0.26, 0.38, 2.1, 14]} />
            <meshStandardMaterial color={DARK} metalness={0.4} roughness={0.45} />
          </mesh>
          <mesh castShadow position={[1.02, 0, 0]} rotation-z={-Math.PI / 2}>
            <cylinderGeometry args={[0.34, 0.34, 0.2, 14]} />
            <meshStandardMaterial color="#d8402a" roughness={0.5} />
          </mesh>
          <mesh castShadow position={[-1.05, 0, 0]}>
            <sphereGeometry args={[0.38, 12, 10]} />
            <meshStandardMaterial color={DARK} metalness={0.4} roughness={0.45} />
          </mesh>
        </group>
      </group>
    </>
  );
}

/** Scie circulaire : la lame s'emballe quand elle mord. */
function Saw() {
  const blade = useRef<Mesh>(null);
  const speed = useRef(1.5);
  useEffect(
    () =>
      onFx((kind) => {
        if (kind === 'saw') speed.current = 26;
      }),
    [],
  );
  useFrame((_, delta) => {
    speed.current += (1.5 - speed.current) * Math.min(1, delta * 1.6);
    if (blade.current) blade.current.rotation.y += delta * speed.current;
  });
  return (
    <>
      <Block size={[2.4, 0.16, 1.3]} color="#b97e40" position={[0, 0.85, 0]} />
      {[-1, 1].flatMap((x) =>
        [-0.5, 0.5].map((z) => <Block key={`${x}:${z}`} size={[0.14, 0.8, 0.14]} color="#8a5a34" position={[x, 0.4, z]} />),
      )}
      <group position-y={0.95} rotation-x={Math.PI / 2}>
        <mesh ref={blade} castShadow>
          <cylinderGeometry args={[0.55, 0.55, 0.05, 9]} />
          <meshStandardMaterial color="#cdd6dc" metalness={0.6} roughness={0.3} />
        </mesh>
      </group>
      <Block size={[0.5, 0.5, 0.4]} color="#d8402a" position={[-0.8, 0.5, 0]} />
    </>
  );
}

/** Bétonnière, éternellement occupée. */
function Mixer() {
  const drum = useRef<Group>(null);
  useFrame((_, delta) => {
    if (drum.current) drum.current.rotation.y += delta * 1.4;
  });
  return (
    <>
      <Block size={[1.3, 0.2, 1.1]} color={STEEL} position={[0, 0.25, 0]} />
      <Block size={[0.12, 1, 0.9]} color={YELLOW} position={[-0.45, 0.75, 0]} />
      <Block size={[0.12, 1, 0.9]} color={YELLOW} position={[0.45, 0.75, 0]} />
      <group position={[0, 1.15, 0]} rotation-x={0.6}>
        <group ref={drum}>
          <mesh castShadow>
            <cylinderGeometry args={[0.34, 0.62, 0.7, 10]} />
            <meshStandardMaterial color="#e07b28" roughness={0.6} />
          </mesh>
          <mesh castShadow position-y={-0.55}>
            <cylinderGeometry args={[0.62, 0.36, 0.42, 10]} />
            <meshStandardMaterial color="#c9671c" roughness={0.6} />
          </mesh>
          <Block size={[0.1, 0.7, 1.16]} color="#f4f1e8" position={[0, -0.1, 0]} />
        </group>
      </group>
    </>
  );
}

/** Pupitre de la grue. Personne n'a jamais retrouvé le manuel. */
function CraneControls() {
  const lever = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (lever.current) lever.current.rotation.x = live.crane > 0 ? Math.sin(clock.elapsedTime * 6) * 0.4 : 0;
  });
  return (
    <>
      <Block size={[1.1, 0.9, 0.7]} color={YELLOW} position={[0, 0.45, 0]} />
      <Block size={[1, 0.1, 0.6]} color={DARK} position={[0, 0.95, 0]} />
      <group ref={lever} position={[-0.25, 0.98, 0]}>
        <Block size={[0.07, 0.4, 0.07]} color={STEEL} position={[0, 0.2, 0]} />
        <mesh castShadow position-y={0.42}>
          <sphereGeometry args={[0.09, 8, 6]} />
          <meshStandardMaterial color="#d8402a" />
        </mesh>
      </group>
      {['#4f9d3c', '#d8402a', '#f5c400'].map((color, i) => (
        <mesh key={color} position={[0.08 + i * 0.16, 1.02, 0]}>
          <cylinderGeometry args={[0.055, 0.055, 0.05, 8]} />
          <meshBasicMaterial color={color} />
        </mesh>
      ))}
    </>
  );
}

/** Parc à blocs : on élingue ici. */
function ContainerYard() {
  const { itemSizes } = useLevel();
  const size = itemSizes.container;
  if (!size) return <></>;
  return (
    <>
      {[[0.3, -0.45], [0.3, 0.5], [0.92, 0.02]].map(([y = 0, z = 0], i) => (
        <group key={i} position={[0, y, z]}>
          <PieceMesh item="container" size={size} />
        </group>
      ))}
    </>
  );
}

const MAST_HEIGHT = 10;
const REST_HEIGHT = 2;

/** Grue à tour : la flèche suit le bloc, et le bloc suit les deux qui tiennent leur poste. */
function CraneMast({ station }: { station: StationDef }) {
  const { slots, stations, itemSizes } = useLevel();
  const filled = useGameStore((state) => state.game.filledSlots);
  const jib = useRef<Group>(null);
  const load = useRef<Group>(null);
  const trolley = useRef<Group>(null);
  const target = useRef(new Vector3());
  const hook = stations.find((item) => item.kind === 'hook');
  const next = slots.find(
    (slot) => slot.item === 'container' && !filled.includes(slot.id) && slot.requires.every((id) => filled.includes(id)),
  );
  const { position } = station;
  useFrame((_, delta) => {
    if (!hook || !jib.current || !load.current || !trolley.current) return;
    const t = MathUtils.smoothstep(live.crane, 0, 1);
    const goal = next?.center ?? hook.position;
    // Le bloc monte, traverse, puis redescend pile sur ses appuis.
    target.current.set(
      MathUtils.lerp(hook.position.x, goal.x, t) - position.x,
      MathUtils.lerp(REST_HEIGHT, goal.y, t) + Math.sin(t * Math.PI) * 4.5,
      MathUtils.lerp(hook.position.z, goal.z, t) - position.z,
    );
    load.current.position.lerp(target.current, 1 - Math.exp(-delta * 9));
    const { x, y, z } = load.current.position;
    jib.current.rotation.y = -Math.atan2(z, x);
    trolley.current.position.set(Math.hypot(x, z), 0, 0);
    trolley.current.scale.y = Math.max(0.1, MAST_HEIGHT - y);
  });
  const size = itemSizes.container;
  return (
    <>
      <Block size={[1.6, 0.4, 1.6]} color={STEEL} position={[0, 0.2, 0]} />
      {[-0.4, 0.4].flatMap((x) =>
        [-0.4, 0.4].map((z) => <Block key={`${x}:${z}`} size={[0.12, MAST_HEIGHT, 0.12]} color={YELLOW} position={[x, MAST_HEIGHT / 2, z]} />),
      )}
      {Array.from({ length: 8 }, (_, i) => (
        <Block key={i} size={[0.86, 0.08, 0.86]} color="#d99a1f" position={[0, 0.9 + i * 1.2, 0]} />
      ))}
      <group ref={jib} position-y={MAST_HEIGHT}>
        <Block size={[1.2, 1, 1.1]} color="#d8402a" position={[0.1, 0.4, 0]} />
        <Block size={[27, 0.22, 0.22]} color={YELLOW} position={[10, 0.95, 0]} />
        <Block size={[27, 0.12, 0.12]} color="#d99a1f" position={[10, 1.45, 0]} />
        <Block size={[1.6, 1, 0.8]} color={DARK} position={[-3, 0.6, 0]} />
        <group ref={trolley}>
          <mesh position-y={-0.5}>
            <boxGeometry args={[0.05, 1, 0.05]} />
            <meshStandardMaterial color={DARK} />
          </mesh>
        </group>
      </group>
      <group ref={load} position={[-7, REST_HEIGHT, 2]}>
        {next && size && <PieceMesh item="container" size={size} />}
      </group>
    </>
  );
}

/** Cabestan du pont-levis : les barres tournent quand le tablier bouge. */
function Capstan() {
  const drum = useRef<Group>(null);
  const previous = useRef(0);
  useFrame(() => {
    if (drum.current) drum.current.rotation.y += (live.lift - previous.current) * 9;
    previous.current = live.lift;
  });
  return (
    <>
      <mesh castShadow receiveShadow position-y={0.12}>
        <cylinderGeometry args={[0.62, 0.7, 0.24, 10]} />
        <meshStandardMaterial color="#6a4526" roughness={0.9} />
      </mesh>
      <group ref={drum}>
        <mesh castShadow position-y={0.6}>
          <cylinderGeometry args={[0.26, 0.34, 0.8, 9]} />
          <meshStandardMaterial color="#8a5a34" roughness={0.9} flatShading />
        </mesh>
        <mesh castShadow position-y={1.02}>
          <cylinderGeometry args={[0.34, 0.34, 0.14, 9]} />
          <meshStandardMaterial color={DARK} roughness={0.5} />
        </mesh>
        <Block size={[1.7, 0.09, 0.09]} color="#c98f4e" position={[0, 0.92, 0]} />
        <Block size={[0.09, 0.09, 1.7]} color="#c98f4e" position={[0, 0.92, 0]} />
      </group>
    </>
  );
}

/** Bouée de sauvetage. Elle saute sur place dès que quelqu'un barbote. */
function BuoyPost() {
  const ring = useRef<Group>(null);
  const isNeeded = useRef(false);
  useFrame(({ clock }) => {
    isNeeded.current = Object.values(live.poses).includes('swim');
    const beat = isNeeded.current ? 1 + Math.abs(Math.sin(clock.elapsedTime * 6)) * 0.25 : 1;
    ring.current?.scale.setScalar(beat);
  });
  return (
    <>
      <Block size={[0.14, 1.5, 0.14]} color="#f4f1e8" position={[0, 0.75, 0]} />
      <Block size={[0.1, 0.7, 0.8]} color="#2e86ab" position={[0, 1.25, 0]} />
      <group ref={ring} position={[-0.1, 1.2, 0]} rotation-y={Math.PI / 2}>
        <mesh castShadow>
          <torusGeometry args={[0.32, 0.1, 8, 16]} />
          <meshStandardMaterial color="#ff6a1f" roughness={0.6} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation-z={(i * Math.PI) / 2 + 0.3}>
            <torusGeometry args={[0.32, 0.108, 8, 6, 0.45]} />
            <meshStandardMaterial color="#ffffff" roughness={0.6} />
          </mesh>
        ))}
      </group>
    </>
  );
}
