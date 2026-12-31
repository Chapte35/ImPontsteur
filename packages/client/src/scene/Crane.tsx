import { CRANE, PHYSICS } from '@pont/shared';
import type { StationDef } from '@pont/shared';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Quaternion, Vector3 } from 'three';
import type { Group, Mesh, MeshBasicMaterial } from 'three';
import { live } from '../game/live';
import { useGameStore } from '../game/store';
import { useLevel } from '../game/useLevel';
import { Baked } from './Baked';
import { PieceMesh } from './BridgeParts';
import { Block } from './Block';

const STEEL = '#5d6872';
const YELLOW = '#f0b429';
const DARK = '#39444d';
const COUNTER_JIB = 4;
const UP = new Vector3(0, 1, 0);
/** Rattrape la cadence des instantanés sans traîner derrière le bloc. */
const FOLLOW = 22;

/** Pupitre de la grue. Personne n'a jamais retrouvé le manuel. */
export function CraneConsole() {
  const lever = useRef<Group>(null);
  const last = useRef(0);
  useFrame((_, delta) => {
    if (!lever.current || !live.crane) return;
    const [, , , x, z] = live.crane;
    const speed = Math.abs(x + z - last.current) / Math.max(delta, 1 / PHYSICS.tickRate);
    last.current = x + z;
    lever.current.rotation.x += (Math.min(0.5, speed * 0.1) - lever.current.rotation.x) * Math.min(1, delta * 8);
  });
  return (
    <>
      <Baked>
        <Block size={[1.1, 0.9, 0.7]} color={YELLOW} position={[0, 0.45, 0]} />
        <Block size={[1, 0.1, 0.6]} color={DARK} position={[0, 0.95, 0]} />
        {['#4f9d3c', '#d8402a', '#2e86ab'].map((color, i) => (
          <Block key={color} size={[0.1, 0.06, 0.1]} color={color} position={[0.08 + i * 0.16, 1.02, 0]} />
        ))}
      </Baked>
      <group ref={lever} position={[-0.25, 0.98, 0]}>
        <Block size={[0.07, 0.4, 0.07]} color={STEEL} position={[0, 0.2, 0]} />
        <mesh castShadow position-y={0.42}>
          <sphereGeometry args={[0.09, 8, 6]} />
          <meshStandardMaterial color="#d8402a" />
        </mesh>
      </group>
    </>
  );
}

/** Parc à blocs : on en accroche un en passant le crochet au-dessus. */
export function ContainerYard() {
  const { itemSizes } = useLevel();
  const size = itemSizes.container;
  if (!size) return <></>;
  return (
    <Baked>
      {[[0.3, -0.45], [0.3, 0.5], [0.92, 0.02]].map(([y = 0, z = 0], i) => (
        <group key={i} position={[0, y, z]}>
          <PieceMesh item="container" size={size} />
        </group>
      ))}
    </Baked>
  );
}

/** Mât, flèche, câble et crochet. Tout suit la position donnée par le serveur ; le bloc, lui, est une pièce comme une autre. */
export function CraneMast({ station }: { station: StationDef }) {
  const { gorge } = useLevel();
  const jib = useRef<Group>(null);
  const trolley = useRef<Group>(null);
  const cable = useRef<Mesh>(null);
  const hook = useRef<Group>(null);
  const mark = useRef<Mesh>(null);
  const scratch = useRef({ top: new Vector3(), end: new Vector3(), along: new Vector3(), turn: new Quaternion() });
  const { position } = station;
  const length = gorge.right + 3 - position.x;

  useFrame((_, delta) => {
    if (!live.crane || !jib.current || !trolley.current || !cable.current || !hook.current || !mark.current) return;
    const [x, y, z, trolleyX, trolleyZ] = live.crane;
    const { top, end, along, turn } = scratch.current;
    const blend = 1 - Math.exp(-delta * FOLLOW);
    end.lerp(along.set(x - position.x, y, z - position.z), blend);
    top.lerp(along.set(trolleyX - position.x, CRANE.mastHeight + 0.75, trolleyZ - position.z), blend);
    jib.current.rotation.y = -Math.atan2(top.z, top.x);
    trolley.current.position.x = Math.hypot(top.x, top.z);
    along.subVectors(top, end);
    cable.current.position.copy(end).addScaledVector(along, 0.5);
    cable.current.scale.y = along.length();
    cable.current.quaternion.copy(turn.setFromUnitVectors(UP, along.normalize()));
    hook.current.position.copy(end);
    // Mire au sol : viser au jugé à dix mètres de haut, c'est drôle deux minutes.
    const isOverGorge = x > gorge.left && x < gorge.right;
    mark.current.position.set(end.x, isOverGorge ? -0.05 : 0.06, end.z);
    const { crane } = useGameStore.getState().me;
    mark.current.visible = crane !== null;
    (mark.current.material as MeshBasicMaterial).color.set(crane?.canPlace || crane?.canGrab ? '#7dff6b' : '#ffffff');
  });

  return (
    <>
      <Baked key={length}>
        <Block size={[1.6, 0.4, 1.6]} color={STEEL} position={[0, 0.2, 0]} />
        {[-0.4, 0.4].flatMap((x) =>
          [-0.4, 0.4].map((z) => (
            <Block key={`${x}:${z}`} size={[0.12, CRANE.mastHeight, 0.12]} color={YELLOW} position={[x, CRANE.mastHeight / 2, z]} />
          )),
        )}
        {Array.from({ length: 8 }, (_, i) => (
          <Block key={i} size={[0.84, 0.08, 0.84]} color="#d99a1f" position={[0, 0.9 + i * 1.2, 0]} />
        ))}
      </Baked>
      <group ref={jib} position-y={CRANE.mastHeight}>
        <Baked key={length}>
          <Block size={[1.2, 1, 1.1]} color="#d8402a" position={[0.1, 0.4, 0]} />
          <Block size={[length + COUNTER_JIB, 0.22, 0.22]} color={YELLOW} position={[(length - COUNTER_JIB) / 2, 0.95, 0]} />
          <Block size={[length + COUNTER_JIB, 0.12, 0.12]} color="#d99a1f" position={[(length - COUNTER_JIB) / 2, 1.45, 0]} />
          {Array.from({ length: Math.floor(length / 2) }, (_, i) => (
            <Block key={i} size={[0.08, 0.4, 0.08]} color="#d99a1f" position={[1.5 + i * 2, 1.2, 0]} />
          ))}
          <Block size={[1.6, 1, 0.8]} color={DARK} position={[-3, 0.6, 0]} />
        </Baked>
        <group ref={trolley}>
          <Block size={[0.6, 0.22, 0.42]} color={DARK} position={[0, 0.78, 0]} />
        </group>
      </group>
      <mesh ref={cable}>
        <cylinderGeometry args={[0.03, 0.03, 1, 5]} />
        <meshStandardMaterial color={DARK} />
      </mesh>
      <group ref={hook}>
        <Block size={[0.3, 0.34, 0.22]} color={YELLOW} position={[0, 0.2, 0]} />
        <mesh castShadow position-y={-0.1}>
          <torusGeometry args={[0.15, 0.045, 6, 14, Math.PI * 1.55]} />
          <meshStandardMaterial color={STEEL} metalness={0.4} roughness={0.4} />
        </mesh>
      </group>
      <mesh ref={mark} rotation-x={-Math.PI / 2} visible={false} renderOrder={2}>
        <ringGeometry args={[0.5, 0.68, 28]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthTest={false} />
      </mesh>
    </>
  );
}
