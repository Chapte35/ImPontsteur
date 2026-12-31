import type { FxKind, Vec3 } from '@pont/shared';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Color, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { sounds } from '../audio/sounds';
import { rumble } from '../input/gamepad';
import { live, onFx } from '../game/live';
import { useGameStore } from '../game/store';

interface Particle {
  position: Vector3;
  velocity: Vector3;
  size: number;
  life: number;
  duration: number;
  gravity: number;
}

interface Burst {
  count: number;
  colors: string[];
  speed: number;
  lift: number;
  size: number;
  duration: number;
  gravity: number;
  shake: number;
}

const BURSTS: Record<FxKind, Burst> = {
  pickup: { count: 5, colors: ['#e6d6b0'], speed: 1, lift: 1, size: 0.1, duration: 0.4, gravity: 3, shake: 0 },
  place: { count: 26, colors: ['#e6d6b0', '#cbb488', '#f3e9d0'], speed: 3.2, lift: 1.6, size: 0.2, duration: 0.7, gravity: 4, shake: 0.12 },
  hammer: { count: 12, colors: ['#ffe27a', '#ffb52e', '#ffffff'], speed: 3.5, lift: 3.4, size: 0.08, duration: 0.45, gravity: 12, shake: 0.05 },
  bolted: { count: 18, colors: ['#8dff7a', '#e9ffe4'], speed: 2, lift: 3, size: 0.1, duration: 0.7, gravity: 5, shake: 0 },
  unbolted: { count: 14, colors: ['#ff8a2a', '#8a939b'], speed: 2, lift: 4, size: 0.11, duration: 0.7, gravity: 11, shake: 0 },
  snap: { count: 34, colors: ['#ffcf5a', '#c8502f', '#ffffff'], speed: 6, lift: 4, size: 0.16, duration: 1.1, gravity: 9, shake: 0.55 },
  crash: { count: 20, colors: ['#d9c8a4', '#b98f55', '#efe6d2'], speed: 3.5, lift: 3, size: 0.32, duration: 1.2, gravity: 3, shake: 0.2 },
  explosion: { count: 90, colors: ['#ffdf6b', '#ff8a2a', '#e0432a', '#3b3a3a', '#5a5755'], speed: 9, lift: 7, size: 0.5, duration: 1.7, gravity: 5, shake: 1.3 },
  crank: { count: 6, colors: ['#8a939b', '#d8dde0'], speed: 1.2, lift: 1.4, size: 0.08, duration: 0.5, gravity: 6, shake: 0.03 },
  shove: { count: 34, colors: ['#ffffff', '#e6d6b0'], speed: 8, lift: 1.5, size: 0.22, duration: 0.5, gravity: 2, shake: 0.35 },
  rally: { count: 40, colors: ['#ffd23f', '#fff3b0'], speed: 7, lift: 4, size: 0.14, duration: 0.9, gravity: 4, shake: 0 },
  leap: { count: 18, colors: ['#e6d6b0', '#ffffff'], speed: 3, lift: 1.5, size: 0.2, duration: 0.5, gravity: 3, shake: 0.08 },
  lock: { count: 20, colors: ['#2e86ab', '#9fdcf5'], speed: 2.2, lift: 3, size: 0.1, duration: 0.8, gravity: 5, shake: 0 },
  chop: { count: 10, colors: ['#e0b277', '#c98f4e', '#f0d2a0'], speed: 3, lift: 3, size: 0.11, duration: 0.6, gravity: 10, shake: 0.04 },
  timber: { count: 80, colors: ['#e08a2e', '#f0b43c', '#c9671c', '#e8c35a'], speed: 4.5, lift: 2.5, size: 0.24, duration: 1.9, gravity: 2.5, shake: 0.3 },
  saw: { count: 12, colors: ['#f0d2a0', '#e3b980'], speed: 3.5, lift: 3.5, size: 0.08, duration: 0.6, gravity: 9, shake: 0.03 },
  cannon: { count: 60, colors: ['#ffffff', '#d8dde0', '#ffb52e', '#8a939b'], speed: 6, lift: 3, size: 0.42, duration: 1.1, gravity: 0.5, shake: 0.6 },
  fill: { count: 14, colors: ['#b9b6ae', '#97968f'], speed: 1.6, lift: 2, size: 0.13, duration: 0.5, gravity: 9, shake: 0 },
  boing: { count: 8, colors: ['#ffffff', '#9fdcf5'], speed: 2.5, lift: 1, size: 0.1, duration: 0.4, gravity: 3, shake: 0 },
  goal: { count: 80, colors: ['#f5c400', '#e4572e', '#2e86ab', '#ffffff'], speed: 5, lift: 8, size: 0.16, duration: 2.2, gravity: 6, shake: 0.15 },
  slip: { count: 26, colors: ['#ffffff', '#cdefff'], speed: 3, lift: 3.5, size: 0.17, duration: 1, gravity: 4, shake: 0.08 },
  splash: { count: 46, colors: ['#d8f3ff', '#8fd8f5', '#ffffff'], speed: 3.5, lift: 8, size: 0.24, duration: 1.2, gravity: 13, shake: 0.1 },
  highfive: { count: 40, colors: ['#f5c400', '#ffffff', '#ff8a2a'], speed: 6, lift: 5, size: 0.13, duration: 0.9, gravity: 5, shake: 0.15 },
  rescue: { count: 40, colors: ['#ffffff', '#9fdcf5', '#ff6a1f'], speed: 4, lift: 8, size: 0.16, duration: 1.1, gravity: 9, shake: 0 },
  throw: { count: 20, colors: ['#ffffff', '#d8dde0'], speed: 5, lift: 3, size: 0.2, duration: 0.6, gravity: 2, shake: 0.12 },
  meal: { count: 44, colors: ['#e8b45a', '#c8502f', '#f3d59b', '#7fae4d'], speed: 6, lift: 4, size: 0.15, duration: 1.2, gravity: 5, shake: 0 },
  order: { count: 8, colors: ['#fffaf0', '#f5c400'], speed: 1.6, lift: 2.4, size: 0.1, duration: 0.6, gravity: 5, shake: 0 },
  drink: { count: 12, colors: ['#fffaf0', '#e8c35a'], speed: 1.4, lift: 3, size: 0.09, duration: 0.7, gravity: 7, shake: 0 },
  toast: { count: 34, colors: ['#fffaf0', '#f5c400', '#e8c35a'], speed: 3, lift: 5, size: 0.12, duration: 0.9, gravity: 8, shake: 0.05 },
  puff: { count: 26, colors: ['#e8efe6', '#c7d8c9', '#b9a9d6'], speed: 0.9, lift: 2.6, size: 0.36, duration: 2.6, gravity: -0.3, shake: 0 },
  slam: { count: 24, colors: ['#d9c7a3', '#b89b70', '#ffffff'], speed: 4, lift: 3, size: 0.15, duration: 0.7, gravity: 7, shake: 0.3 },
  horn: { count: 0, colors: [], speed: 0, lift: 0, size: 0, duration: 0, gravity: 0, shake: 0 },
  weld: { count: 16, colors: ['#ffffff', '#9fdcff', '#ffd21a'], speed: 4, lift: 4, size: 0.08, duration: 0.45, gravity: 12, shake: 0.03 },
  jukebox: { count: 12, colors: ['#f78fb3', '#2e86ab', '#f5c400'], speed: 1.6, lift: 4, size: 0.12, duration: 1, gravity: 1, shake: 0 },
  poof: { count: 16, colors: ['#ffffff', '#e8e2d4', '#cfc8b8'], speed: 2.2, lift: 2.4, size: 0.24, duration: 0.7, gravity: 1, shake: 0 },
  party: { count: 26, colors: ['#f5c400', '#e4572e', '#2e86ab', '#6bab5a', '#f78fb3'], speed: 3, lift: 6.5, size: 0.1, duration: 1.4, gravity: 7, shake: 0 },
  ring: { count: 0, colors: [], speed: 0, lift: 0, size: 0, duration: 0, gravity: 0, shake: 0 },
  gull: { count: 7, colors: ['#ffffff', '#aab7c0'], speed: 1.6, lift: 1.5, size: 0.11, duration: 1.6, gravity: 1.2, shake: 0 },
  hook: { count: 12, colors: ['#8a939b', '#f0b429'], speed: 1.8, lift: 1.4, size: 0.09, duration: 0.5, gravity: 7, shake: 0.05 },
  flash: { count: 26, colors: ['#ffffff', '#fff6c8'], speed: 5, lift: 3, size: 0.16, duration: 0.35, gravity: 0, shake: 0 },
  bounce: { count: 8, colors: ['#f78fb3', '#ffffff'], speed: 2, lift: 1.5, size: 0.12, duration: 0.5, gravity: 4, shake: 0 },
  teleport: { count: 70, colors: ['#9b5de5', '#f78fb3', '#ffffff'], speed: 4, lift: 6, size: 0.18, duration: 1.2, gravity: 2, shake: 0.2 },
  cheer: { count: 90, colors: ['#f5c400', '#e4572e', '#2e86ab', '#6bab5a', '#f78fb3'], speed: 6, lift: 9, size: 0.16, duration: 2.6, gravity: 5, shake: 0 },
};

const CAPACITY = 500;
/** Secousse à partir de laquelle la manette vibre. */
const RUMBLE_FROM = 0.12;
const HEARING_DISTANCE = 45;

/** Particules, secousses et bruitages déclenchés par le serveur. */
export function Effects() {
  const mesh = useRef<InstancedMesh>(null);
  const particles = useRef<Array<Particle | null>>(Array.from({ length: CAPACITY }, () => null));
  const cursor = useRef(0);
  const camera = useThree((state) => state.camera);

  useEffect(() => {
    const spawn = (kind: FxKind, at: Vec3): void => {
      const burst = BURSTS[kind];
      const origin = new Vector3(at.x, at.y + 0.25, at.z);
      const distance = camera.position.distanceTo(origin);
      // Une corne s'entend de partout : c'est même tout l'intérêt.
      sounds.play(kind, kind === 'horn' || kind === 'ring' ? 0.8 : Math.max(0, 1 - distance / HEARING_DISTANCE));
      if (burst.shake >= RUMBLE_FROM && distance < 30) rumble(burst.shake);
      live.shake = Math.max(live.shake, burst.shake * Math.max(0.25, 1 - distance / 40));
      for (let i = 0; i < burst.count; i++) {
        const slot = cursor.current;
        cursor.current = (slot + 1) % CAPACITY;
        const angle = Math.random() * Math.PI * 2;
        const speed = burst.speed * (0.3 + Math.random() * 0.7);
        particles.current[slot] = {
          position: origin.clone(),
          velocity: new Vector3(Math.cos(angle) * speed, burst.lift * (0.3 + Math.random() * 0.7), Math.sin(angle) * speed),
          size: burst.size * (0.5 + Math.random() * 0.8),
          life: 0,
          duration: burst.duration * (0.6 + Math.random() * 0.4),
          gravity: burst.gravity,
        };
        mesh.current?.setColorAt(slot, new Color(burst.colors[Math.floor(Math.random() * burst.colors.length)]));
      }
      if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    };
    return onFx(spawn);
  }, [camera]);

  const scratch = useRef({ matrix: new Matrix4(), rotation: new Quaternion(), scale: new Vector3() });
  const creakTimer = useRef(0);

  useFrame((_, frameDelta) => {
    const delta = Math.min(frameDelta, 0.05);
    live.shake = Math.max(0, live.shake - delta * (0.5 + live.shake * 1.8));

    const stress = Math.max(...live.stress);
    creakTimer.current -= delta;
    if (useGameStore.getState().game.phase === 'test' && stress > 0.45 && creakTimer.current <= 0) {
      sounds.creak(stress);
      live.shake = Math.max(live.shake, (stress - 0.4) * 0.12);
      creakTimer.current = 0.9 - stress * 0.5;
    }

    if (!mesh.current) return;
    const { matrix, rotation, scale } = scratch.current;
    particles.current.forEach((particle, i) => {
      if (particle && (particle.life += delta) < particle.duration) {
        particle.velocity.y -= particle.gravity * delta;
        particle.position.addScaledVector(particle.velocity, delta);
        const size = particle.size * (1 - (particle.life / particle.duration) ** 2);
        rotation.setFromAxisAngle(AXIS, particle.life * 7 + i);
        mesh.current?.setMatrixAt(i, matrix.compose(particle.position, rotation, scale.setScalar(size)));
      } else {
        particles.current[i] = null;
        mesh.current?.setMatrixAt(i, matrix.makeScale(0, 0, 0));
      }
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, CAPACITY]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.8} />
    </instancedMesh>
  );
}

const AXIS = new Vector3(0.4, 0.8, 0.45).normalize();
