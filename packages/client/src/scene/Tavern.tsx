import { FIRE_BARREL, HUMAN_CANNON, TAVERN } from '@pont/shared';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AnimationMixer, BoxGeometry, Color, LoopOnce } from 'three';
import type { Group, Mesh, MeshBasicMaterial, PointLight } from 'three';
import { TRACKS, jukebox } from '../audio/music';
import { live, onFx } from '../game/live';
import { useSettings } from '../game/settings';
import { useGameStore } from '../game/store';
import { useQuality } from '../game/useQuality';
import { Baked } from './Baked';
import { ANIMATIONS_URL, Prop, useModel, workerUrl } from './models';
import { createRig } from './person-rig';
import { useSign } from './sign';

const WOOD = '#8a5a34';
const DARK_WOOD = '#6a4526';

/** Terrasse de la taverne : comptoir, patron, jukebox et table de bras de fer. */
export function Tavern() {
  const { counter, duelTable, kegs, bench } = TAVERN;
  const sign = useSign('Chez Soizic', 'Cervoise, galettes, mauvais conseils', { background: '#2e4a3a', ink: '#f5e6c0', ratio: 3 });
  return (
    <>
      <group position={[counter.x, 0, counter.z]}>
      <Baked>
          <mesh castShadow receiveShadow position-y={0.48}>
            <boxGeometry args={[counter.size.x, 0.96, counter.size.z - 0.16]} />
            <meshStandardMaterial color={WOOD} roughness={0.9} />
          </mesh>
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i} castShadow position={[-counter.size.x / 2 + 0.33 + i * 0.66, 0.46, counter.size.z / 2 - 0.05]}>
              <boxGeometry args={[0.56, 0.8, 0.06]} />
              <meshStandardMaterial color={i % 2 ? '#a5723c' : '#96683a'} roughness={0.9} />
            </mesh>
          ))}
          <mesh castShadow receiveShadow position-y={1.02}>
            <boxGeometry args={[counter.size.x + 0.2, 0.12, counter.size.z + 0.1]} />
            <meshStandardMaterial color={DARK_WOOD} roughness={0.6} />
          </mesh>
          <Prop name="bottle_A_brown" position={[-1.9, 1.08, -0.1]} scale={0.75} />
          <Prop name="bottle_B_green" position={[-1.45, 1.08, 0.05]} scale={0.75} />
          <Prop name="candle_lit" position={[1.9, 1.08, 0]} scale={0.6} />
          <Prop name="food_stew" position={[1.2, 1.08, 0.05]} scale={0.75} />
          {[-1, 1].map((side) => (
            <mesh key={side} castShadow position={[side * (counter.size.x / 2 + 0.05), 1.7, -0.4]}>
              <boxGeometry args={[0.16, 3.4, 0.16]} />
              <meshStandardMaterial color={DARK_WOOD} roughness={0.9} />
            </mesh>
          ))}
      </Baked>
        <mesh castShadow position={[0, 3.35, -0.4]}>
          <boxGeometry args={[4.2, 1.4, 0.14]} />
          {/* Une matière par face : rien n'est posé par-dessus, donc rien ne scintille. */}
          {[0, 1, 2, 3, 4, 5].map((face) =>
            face === 4 ? (
              <meshStandardMaterial key={face} attach={`material-${face}`} map={sign} roughness={0.9} />
            ) : (
              <meshStandardMaterial key={face} attach={`material-${face}`} color="#2e4a3a" roughness={0.9} />
            ),
          )}
        </mesh>
        <Baked>
          <Garland width={counter.size.x + 0.2} />
        </Baked>
        <Barkeeper />
      </group>
      <Baked>
        <Prop name="keg_decorated" position={[kegs.x, 0, kegs.z]} scale={0.95} />
        <Prop name="table_long" position={[bench.x, 0, bench.z]} rotation={Math.PI / 2} />
        <Prop name="food_burger" position={[bench.x - 1, 1, bench.z + 0.2]} scale={0.6} />
        <Prop name="bottle_C_brown" position={[bench.x + 0.7, 1, bench.z - 0.2]} scale={0.7} />
        <Prop name="table_small" position={[duelTable.x, 0, duelTable.z]} />
      </Baked>
      <DuelGauge />
      <Jukebox />
      <FireBarrel />
      <HumanCannon />
    </>
  );
}

const BULBS = ['#ffd68a', '#ff9f7a', '#a6dcc4', '#ffd68a', '#f78fb3'];

function Garland({ width }: { width: number }) {
  return Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return (
      <mesh key={i} position={[(t - 0.5) * width, 2.55 - 0.4 * (1 - (t * 2 - 1) ** 2), -0.25]}>
        <sphereGeometry args={[0.075, 7, 5]} />
        <meshBasicMaterial color={BULBS[i % BULBS.length]} />
      </mesh>
    );
  });
}

function Barkeeper() {
  const { scene } = useModel(workerUrl('barkeeper'));
  const { animations } = useModel(ANIMATIONS_URL);
  const rig = useMemo(() => createRig(scene, { color: '#2e4a3a', hat: 'toque' }), [scene]);
  const mixer = useMemo(() => new AnimationMixer(rig.root), [rig]);
  useEffect(() => {
    rig.hammer.visible = rig.magnifier.visible = rig.axe.visible = false;
    const action = (name: string) => {
      const clip = animations.find((item) => item.name === name);
      return clip ? mixer.clipAction(clip) : null;
    };
    const idle = action('Idle');
    const serve = action('Interact');
    idle?.play();
    serve?.setLoop(LoopOnce, 1);
    const stop = onFx((kind) => {
      if (kind === 'order') serve?.reset().play();
    });
    return () => {
      stop();
      mixer.stopAllAction();
    };
  }, [animations, mixer, rig]);
  useFrame((_, delta) => mixer.update(delta));
  return (
    <group position={[0, 0, -1.15]} scale={0.72}>
      <primitive object={rig.root} />
    </group>
  );
}

/** Jauge du bras de fer : elle penche du côté du vainqueur. */
function DuelGauge() {
  const { duelTable } = TAVERN;
  const needle = useRef<HTMLElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useFrame(() => {
    if (!needle.current || !root.current) return;
    root.current.dataset.active = String(live.duel !== null);
    needle.current.style.left = `${50 + (live.duel ?? 0) * 50}%`;
  });
  return (
    <Html center position={[duelTable.x, 2.1, duelTable.z]} className="duel" zIndexRange={[4, 0]}>
      <div ref={root}>
        Bras de fer
        <span>
          <i ref={needle} />
        </span>
      </div>
    </Html>
  );
}

const JUKEBOX_HEARING = 34;

function Jukebox() {
  const { x, z, size } = TAVERN.jukebox;
  const track = useGameStore((state) => state.game.track);
  const lights = useRef<Group>(null);
  useEffect(() => {
    jukebox.play(track);
    return () => jukebox.play(0);
  }, [track]);
  useFrame(({ clock, camera }) => {
    const distance = Math.hypot(camera.position.x - x, camera.position.z - z);
    jukebox.setVolume(useSettings.getState().ambience * 0.9 * Math.max(0, 1 - distance / JUKEBOX_HEARING) ** 1.5);
    lights.current?.children.forEach((child, i) => {
      const material = (child as Mesh).material as MeshBasicMaterial;
      if (track === 0) material.color.set('#5d5048');
      else material.color.setHSL((clock.elapsedTime * 0.25 + i * 0.14) % 1, 0.8, 0.6);
    });
  });
  return (
    <group position={[x, 0, z]} rotation-y={0.25}>
      <mesh castShadow receiveShadow position-y={0.72}>
        <boxGeometry args={[size.x, 1.44, size.z]} />
        <meshStandardMaterial color="#a23c23" roughness={0.6} />
      </mesh>
      <mesh castShadow position-y={1.44} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[size.x / 2, size.x / 2, size.z, 18, 1, false, -Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color="#c8502f" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.42, size.z / 2 + 0.02]}>
        <boxGeometry args={[0.66, 0.5, 0.06]} />
        <meshStandardMaterial color="#39322e" />
      </mesh>
      <group ref={lights} position={[0, 1.15, size.z / 2 + 0.04]}>
        {Array.from({ length: 7 }, (_, i) => {
          const angle = (i / 6) * Math.PI;
          return (
            <mesh key={i} position={[Math.cos(angle) * 0.36, Math.sin(angle) * 0.42, 0]}>
              <sphereGeometry args={[0.065, 7, 5]} />
              <meshBasicMaterial color="#5d5048" />
            </mesh>
          );
        })}
      </group>
      <Html center position={[0, 2.35, 0]} className="nameplate" zIndexRange={[4, 0]}>
        {track === 0 ? 'Jukebox' : `♪ ${TRACKS[track - 1]?.name ?? ''}`}
      </Html>
    </group>
  );
}

const FLAMES = ['#ff7a1a', '#ffb52e', '#ffe27a'] as const;

/** Tonneau en feu, cercle de réflexion et ventilation naturelle. */
function FireBarrel() {
  const flames = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const { hasLamps } = useQuality();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    flames.current?.children.forEach((flame, i) => {
      flame.scale.set(1, 0.75 + Math.sin(t * (10 + i * 2) + i * 2) * 0.3, 1);
      flame.rotation.y = t * (1 + i * 0.5);
    });
    if (light.current) light.current.intensity = 13 + Math.sin(t * 14) * 3 + Math.sin(t * 8.1) * 2;
  });
  const { x, z } = FIRE_BARREL;
  return (
    <group position={[x, 0, z]}>
      <Baked>
        <mesh castShadow receiveShadow position-y={0.5}>
          <cylinderGeometry args={[0.4, 0.4, 1, 12, 1, true]} />
          <meshStandardMaterial color="#6b5348" roughness={0.6} metalness={0.4} side={2} />
        </mesh>
        {[0.08, 0.5, 0.94].map((y) => (
          <mesh key={y} castShadow position-y={y} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.41, 0.035, 6, 16]} />
            <meshStandardMaterial color="#8f5236" roughness={0.7} metalness={0.3} />
          </mesh>
        ))}
        {Array.from({ length: 6 }, (_, i) => {
          const angle = (i / 6) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(angle) * 0.4, 0.28 + (i % 2) * 0.1, Math.sin(angle) * 0.4]}>
              <sphereGeometry args={[0.055, 6, 5]} />
              <meshBasicMaterial color="#ff8a2a" />
            </mesh>
          );
        })}
        <mesh position-y={0.82} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.38, 12]} />
          <meshBasicMaterial color="#e2541a" />
        </mesh>
      </Baked>
      <group ref={flames} position-y={0.85}>
        {FLAMES.map((color, i) => (
          <mesh key={color} position-y={0.5 - i * 0.08}>
            <coneGeometry args={[0.36 - i * 0.1, 1.1 - i * 0.24, 6]} />
            <meshBasicMaterial color={color} />
          </mesh>
        ))}
      </group>
      {hasLamps && <pointLight ref={light} position-y={1.5} color="#ff9a3c" distance={11} intensity={13} />}
    </group>
  );
}

/** La base est à zéro : l'échelle fait monter la jauge au lieu de la gonfler des deux côtés. */
const GAUGE = new BoxGeometry(0.22, 1.8, 0.18).translate(0, 0.9, 0);
const LOW_POWER = new Color('#4f9d3c');
const FULL_POWER = new Color('#d8402a');

/** Canon humain. La jauge monte et descend : tout est dans le doigt de celui qui allume. */
function HumanCannon() {
  const { x, z, angle } = HUMAN_CANNON;
  const record = useGameStore((state) => state.game.cannonRecord);
  const barrel = useRef<Group>(null);
  const gauge = useRef<Mesh>(null);
  const recoil = useRef(0);
  const shade = useMemo(() => new Color(), []);
  useEffect(
    () =>
      onFx((kind, position) => {
        if (kind === 'cannon' && Math.abs(position.z - z) < 1) recoil.current = 1;
      }),
    [z],
  );
  useFrame((_, delta) => {
    recoil.current = Math.max(0, recoil.current - delta * 1.6);
    if (barrel.current) barrel.current.position.x = -recoil.current * 0.5;
    if (!gauge.current) return;
    const power = live.cannonPower;
    gauge.current.visible = power !== null;
    gauge.current.scale.y = Math.max(0.02, power ?? 0);
    (gauge.current.material as MeshBasicMaterial).color.copy(shade.lerpColors(LOW_POWER, FULL_POWER, power ?? 0));
  });
  return (
    <group position={[x, 0, z]}>
      <Baked>
        <mesh castShadow receiveShadow position-y={0.32}>
          <boxGeometry args={[2.3, 0.3, 1.1]} />
          <meshStandardMaterial color={WOOD} roughness={0.9} />
        </mesh>
        {[-0.68, 0.68].flatMap((side) =>
          [-0.7, 0.7].map((wheelX) => (
            <mesh key={`${side}:${wheelX}`} castShadow position={[wheelX, 0.36, side]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.36, 0.36, 0.14, 12]} />
              <meshStandardMaterial color="#d8402a" roughness={0.8} />
            </mesh>
          )),
        )}
      </Baked>
      <group ref={barrel}>
        <group position={[0.35, 1.25, 0]} rotation-z={angle}>
      <Baked>
            <mesh castShadow rotation-z={-Math.PI / 2}>
              <cylinderGeometry args={[0.52, 0.6, 2.2, 16, 1, true]} />
              <meshStandardMaterial color="#2e6f93" roughness={0.5} side={2} />
            </mesh>
            {[-0.75, 0, 0.75].map((ring) => (
              <mesh key={ring} castShadow position-x={ring} rotation-y={Math.PI / 2}>
                <torusGeometry args={[0.57, 0.07, 8, 18]} />
                <meshStandardMaterial color="#f5c400" roughness={0.5} />
              </mesh>
            ))}
            <mesh castShadow position-x={-1.08}>
              <sphereGeometry args={[0.6, 14, 10]} />
              <meshStandardMaterial color="#2e6f93" roughness={0.5} />
            </mesh>
      </Baked>
        </group>
      </group>
      <group position={[-1.3, 0, -1.2]}>
        <mesh castShadow position-y={1}>
          <boxGeometry args={[0.34, 2, 0.12]} />
          <meshStandardMaterial color="#26343d" />
        </mesh>
        <group position={[0, 0.1, 0]}>
          <mesh ref={gauge} position-y={0} visible={false}>
            <primitive object={GAUGE} attach="geometry" />
            <meshBasicMaterial color="#4f9d3c" />
          </mesh>
        </group>
      </group>
      <Html center position={[0, 3.3, 0]} className="nameplate" zIndexRange={[4, 0]}>
        {record ? `Record : ${String(record.meters).replace('.', ',')} m, ${record.name}` : 'Canon humain'}
      </Html>
    </group>
  );
}
