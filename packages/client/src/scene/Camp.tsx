import { JOB_STANDS, PLAYGROUND, getJob } from '@pont/shared';
import type { JobId } from '@pont/shared';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AnimationMixer, BufferGeometry, Float32BufferAttribute } from 'three';
import type { Group, PointLight } from 'three';
import { onFx } from '../game/live';
import { useGameStore } from '../game/store';
import { useLevel } from '../game/useLevel';
import { useQuality } from '../game/useQuality';
import { Baked } from './Baked';
import { ANIMATIONS_URL, useModel, workerUrl } from './models';
import { createRig } from './person-rig';
import { useSign } from './sign';
import { Tavern } from './Tavern';

/** Camp de base : vestiaire, foot, trampoline, feu de camp. Personne n'y a jamais rien construit. */
export function Camp() {
  const isLobby = useGameStore((state) => state.game.phase === 'lobby');
  return (
    <>
      <Goal />
      <Tavern />
      <Trampoline />
      <Campfire />
      <Banner />
      {isLobby && JOB_STANDS.map(({ job, x, z }) => <JobStand key={job} job={job} x={x} z={z} />)}
    </>
  );
}

const NET_STEP = 0.24;

/** Filet : des lignes sur le fond, le toit et les deux côtés. */
function createNet(width: number, height: number, depth: number): BufferGeometry {
  const points: number[] = [];
  const line = (...ends: [number, number, number, number, number, number]): void => void points.push(...ends);
  const steps = (length: number): number[] => {
    const count = Math.round(length / NET_STEP);
    return Array.from({ length: count + 1 }, (_, i) => (i / count) * length);
  };
  const half = width / 2;
  for (const z of steps(width)) {
    line(-depth, 0, z - half, -depth, height, z - half);
    line(-depth, height, z - half, 0, height, z - half);
  }
  for (const y of steps(height)) {
    line(-depth, y, -half, -depth, y, half);
    for (const z of [-half, half]) line(-depth, y, z, 0, y, z);
  }
  for (const x of steps(depth)) {
    line(-x, height, -half, -x, height, half);
    for (const z of [-half, half]) line(-x, 0, z, -x, height, z);
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
}

/** Le but, le vrai : deux poteaux, une barre, une armature et un filet qui ressemble à un filet. */
function Goal() {
  const goals = useGameStore((state) => state.game.goals);
  const { x, z, width, height, depth } = PLAYGROUND.goal;
  const net = useMemo(() => createNet(width, height, depth), [width, height, depth]);
  const half = width / 2;
  const tube = (position: [number, number, number], length: number, axis: 'x' | 'y' | 'z', radius: number) => (
    <mesh castShadow position={position} rotation={[axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0]}>
      <cylinderGeometry args={[radius, radius, length, 10]} />
      <meshStandardMaterial color="#ffffff" roughness={0.4} />
    </mesh>
  );
  return (
    <group position={[x, 0, z]}>
      <Baked>
        {[-half, half].map((side) => (
          <group key={side}>
            {tube([0, height / 2, side], height, 'y', 0.08)}
            {tube([-depth, height / 2, side], height, 'y', 0.045)}
            {tube([-depth / 2, height, side], depth, 'x', 0.045)}
            {tube([-depth / 2, 0.05, side], depth, 'x', 0.045)}
          </group>
        ))}
        {tube([0, height, 0], width + 0.16, 'z', 0.08)}
        {tube([-depth, height, 0], width, 'z', 0.045)}
      </Baked>
      <lineSegments geometry={net}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.75} />
      </lineSegments>
      <Html center position={[0, height + 0.6, 0]} className="supply-label" zIndexRange={[4, 0]}>
        {goals === 0 ? 'Le but, c’est là' : `${goals} but${goals > 1 ? 's' : ''}`}
      </Html>
    </group>
  );
}

function Trampoline() {
  const pad = useRef<Group>(null);
  const bounce = useRef(0);
  useEffect(
    () =>
      onFx((kind) => {
        if (kind === 'boing') bounce.current = 1;
      }),
    [],
  );
  useFrame(({ clock }, delta) => {
    bounce.current = Math.max(0, bounce.current - delta * 2.4);
    if (pad.current) pad.current.position.y = 0.5 - Math.abs(Math.sin(clock.elapsedTime * 22)) * bounce.current * 0.28;
  });
  const { x, z, radius } = PLAYGROUND.trampoline;
  return (
    <group position={[x, 0, z]}>
      <Baked>
        <mesh castShadow position-y={0.5} rotation-x={Math.PI / 2}>
          <torusGeometry args={[radius, 0.11, 8, 26]} />
          <meshStandardMaterial color="#2e86ab" roughness={0.5} />
        </mesh>
      </Baked>
      <group ref={pad} position-y={0.5}>
        <mesh receiveShadow>
          <cylinderGeometry args={[radius - 0.08, radius - 0.08, 0.04, 26]} />
          <meshStandardMaterial color="#26343d" />
        </mesh>
        <mesh position-y={0.03} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.4, 0.6, 24]} />
          <meshStandardMaterial color="#f5c400" />
        </mesh>
      </group>
      <Baked>
        {[0, 1, 2, 3, 4].map((i) => {
          const angle = (i / 5) * Math.PI * 2;
          return (
            <mesh key={i} castShadow position={[Math.cos(angle) * radius, 0.25, Math.sin(angle) * radius]}>
              <cylinderGeometry args={[0.06, 0.06, 0.5, 6]} />
              <meshStandardMaterial color="#8d9ca8" />
            </mesh>
          );
        })}
      </Baked>
    </group>
  );
}

function Campfire() {
  const flames = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const { hasLamps } = useQuality();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    flames.current?.children.forEach((flame, i) => {
      flame.scale.set(1, 0.75 + Math.sin(t * (9 + i * 2) + i * 2) * 0.28, 1);
      flame.rotation.y = t * (1 + i * 0.4);
    });
    if (light.current) light.current.intensity = 14 + Math.sin(t * 13) * 3 + Math.sin(t * 7.3) * 2;
  });
  const { x, z } = PLAYGROUND.campfire;
  return (
    <group position={[x, 0, z]}>
      <Baked>
        {[0, 1, 2].map((i) => (
          <mesh key={i} castShadow position-y={0.12} rotation={[0, (i * Math.PI) / 3, Math.PI / 2]}>
            <cylinderGeometry args={[0.1, 0.1, 1.2, 6]} />
            <meshStandardMaterial color="#6a4526" />
          </mesh>
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} castShadow position={[Math.cos((i / 9) * 6.28) * 0.8, 0.1, Math.sin((i / 9) * 6.28) * 0.8]}>
            <dodecahedronGeometry args={[0.17]} />
            <meshStandardMaterial color="#8b8b86" />
          </mesh>
        ))}
      </Baked>
      <group ref={flames} position-y={0.15}>
        {(['#ff7a1a', '#ffb52e', '#ffe27a'] as const).map((color, i) => (
          <mesh key={color} position-y={0.5 - i * 0.08}>
            <coneGeometry args={[0.36 - i * 0.1, 1.05 - i * 0.22, 6]} />
            <meshBasicMaterial color={color} />
          </mesh>
        ))}
      </group>
      {hasLamps && <pointLight ref={light} position-y={1.1} color="#ff9a3c" distance={13} intensity={14} />}
    </group>
  );
}

const BOARD = { width: 3, height: 1.25 };

/** Panneau du chantier du jour, au bord de la route. */
function Banner() {
  const { blueprint } = useLevel();
  const texture = useSign(blueprint.name, blueprint.tagline, { background: '#f5c400', ink: '#26323a', ratio: BOARD.width / BOARD.height });
  return (
    <group position={[-32.2, 0, -4.6]} rotation-y={-0.9}>
      {[-1.1, 1.1].map((x) => (
        <mesh key={x} castShadow position={[x, 0.95, -0.12]}>
          <boxGeometry args={[0.14, 1.9, 0.1]} />
          <meshStandardMaterial color="#8a5a34" />
        </mesh>
      ))}
      <mesh castShadow position-y={1.7}>
        <boxGeometry args={[BOARD.width, BOARD.height, 0.12]} />
        {/* Le texte est la face avant elle-même : plus de plan collé devant qui scintille de loin. */}
        {[0, 1, 2, 3, 4, 5].map((face) =>
          face === 4 ? (
            <meshStandardMaterial key={face} attach={`material-${face}`} map={texture} roughness={1} />
          ) : (
            <meshStandardMaterial key={face} attach={`material-${face}`} color="#d9ad00" roughness={1} />
          ),
        )}
      </mesh>
    </group>
  );
}

function JobStand({ job, x, z }: { job: JobId; x: number; z: number }) {
  const spec = getJob(job);
  const { scene } = useModel(workerUrl(job));
  const { animations } = useModel(ANIMATIONS_URL);
  const isMine = useGameStore((state) => state.game.people.find((person) => person.id === state.playerId)?.job === job);
  const rig = useMemo(() => createRig(scene, { color: '#e9e4d4', hat: job === 'cook' ? 'toque' : 'helmet' }), [scene, job]);
  const mixer = useMemo(() => new AnimationMixer(rig.root), [rig]);
  useEffect(() => {
    rig.hammer.visible = rig.magnifier.visible = rig.axe.visible = false;
    const clip = animations.find((item) => item.name === (isMine ? 'Cheer' : 'Idle'));
    const action = clip && mixer.clipAction(clip).reset().play();
    return () => {
      action?.stop();
    };
  }, [animations, isMine, mixer, rig]);
  useFrame((_, delta) => mixer.update(delta));
  return (
    <group position={[x, 0, z]}>
      <mesh castShadow receiveShadow position-y={0.12}>
        <cylinderGeometry args={[0.75, 0.85, 0.24, 10]} />
        <meshStandardMaterial color={isMine ? '#f5c400' : '#8d9ca8'} />
      </mesh>
      <group position-y={0.24} scale={0.72}>
        <primitive object={rig.root} />
      </group>
      <Html center position={[0, 2.5, 0]} className={isMine ? 'supply-label' : 'nameplate'} zIndexRange={[4, 0]}>
        {spec.name}
      </Html>
    </group>
  );
}
