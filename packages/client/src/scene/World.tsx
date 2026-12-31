import { GORGE, PIER_SIZE, PIER_SUNK_DEPTH, SOAP, getBiome } from '@pont/shared';
import type { Level } from '@pont/shared';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, PlaneGeometry } from 'three';
import { useTheme } from '../game/useTheme';
import type { Group, Mesh } from 'three';
import { live, onFx } from '../game/live';
import { useGameStore } from '../game/store';
import { useLevel } from '../game/useLevel';
import { useQuality } from '../game/useQuality';
import { createRandom, createTerrain, gorgeCenter, groundHeight } from './landscape';
import { Baked } from './Baked';
import { Camp } from './Camp';
import { Fences } from './Fences';
import { getLandmark, isGlowing } from './landmarks';
import type { LandmarkId } from './landmarks';
import { InstancedField, Prop, PropField } from './models';
import type { Placement } from './models';
import { Stations } from './Stations';
import type { Theme } from './theme';
import { Weather } from './Weather';

export function World() {
  const level = useLevel();
  const { blueprint, pierXs, trees, size } = level;
  const biome = getBiome(useGameStore((state) => state.game.biome));
  const theme = useTheme();
  const millX = level.gorge.right + 33;
  return (
    <>
      <Terrain level={level} theme={theme} />
      <Water x={level.gorge.center} color={theme.water} isGlowing={theme.isWaterGlowing} />
      {blueprint.hasPiers &&
        pierXs.map((x, i) => <Pier key={`${blueprint.id}:${size}:${x}`} x={x} index={i} isMossy={blueprint.isSunken} />)}
      <Stations />
      <Camp />
      <Fences />
      <Forest trees={trees} />
      <Puddles />
      <Weather kind={biome.weather} />
      <Nature level={level} theme={theme} />
      <FixedDecor />
      <Lamps />
      <Prop name="building_windmill_red" position={[millX, groundHeight(level, millX, -24), -24]} rotation={-0.6} scale={8} />
      <Clouds />
    </>
  );
}

function Terrain({ level, theme }: { level: Level; theme: Theme }) {
  const geometry = useMemo(() => createTerrain(level, theme), [level, theme]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} receiveShadow castShadow>
      <meshStandardMaterial vertexColors roughness={1} />
    </mesh>
  );
}

function Water({ x: centerX, color, isGlowing: isLava }: { x: number; color: string; isGlowing: boolean }) {
  const ref = useRef<Mesh<PlaneGeometry>>(null);
  const geometry = useMemo(() => new PlaneGeometry(70, 200, 26, 74).rotateX(-Math.PI / 2), []);
  useFrame(({ clock }) => {
    const positions = ref.current?.geometry.attributes.position;
    if (!(positions instanceof BufferAttribute)) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      positions.setY(i, Math.sin(x * 0.9 + t * 1.6) * 0.09 + Math.sin(z * 0.7 - t * 2.3 + x * 0.3) * 0.13);
    }
    positions.needsUpdate = true;
  });
  return (
    <mesh ref={ref} geometry={geometry} position={[centerX, GORGE.waterY, 0]} receiveShadow>
      <meshStandardMaterial
        key={String(isLava)}
        color={color}
        emissive={isLava ? color : '#000000'}
        emissiveIntensity={isLava ? 0.75 : 0}
        roughness={0.25}
        metalness={0.05}
        flatShading
      />
    </mesh>
  );
}

const STONE = ['#b9b0a2', '#aaa193', '#c4bbad', '#9f9789'];
const MOSSY_STONE = ['#8f9a86', '#7d8a76', '#a3a99a', '#6f7f6c'];

/** Pile de blocs de pierre, chacun légèrement de travers. */
function Pier({ x, index, isMossy }: { x: number; index: number; isMossy: boolean }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    if (group.current) group.current.position.y = -(1 - (live.piers[index] ?? 1)) * PIER_SUNK_DEPTH;
  });
  const blocks = useMemo(() => {
    const random = createRandom(Math.round(100 + x * 10));
    const rows = 8;
    const height = (PIER_SIZE.y - 0.4) / rows;
    return Array.from({ length: rows }, (_, row) =>
      Array.from({ length: 3 }, (_, column) => ({
        key: `${row}-${column}`,
        position: [
          x + (random() - 0.5) * 0.08,
          GORGE.floorY + height * (row + 0.5),
          ((column - 1) * PIER_SIZE.z) / 3 + (row % 2 ? 0.12 : -0.12),
        ] as const,
        size: [PIER_SIZE.x - random() * 0.12 + (row < 2 ? 0.5 : 0), height - 0.05, PIER_SIZE.z / 3 - 0.05] as const,
        color: (isMossy ? MOSSY_STONE : STONE)[Math.floor(random() * STONE.length)],
      })),
    ).flat();
  }, [x, isMossy]);
  return (
    <group ref={group}>
      <Baked>
        {blocks.map(({ key, position, size, color }) => (
          <mesh key={key} position={position} castShadow receiveShadow>
            <boxGeometry args={[...size]} />
            <meshStandardMaterial color={color} roughness={1} />
          </mesh>
        ))}
        <mesh position={[x, -0.21, 0]} castShadow receiveShadow>
          <boxGeometry args={[PIER_SIZE.x, 0.42, PIER_SIZE.z + 0.4]} />
          <meshStandardMaterial color="#cfc6b8" roughness={1} />
        </mesh>
      </Baked>
    </group>
  );
}

/** Zone que traverse la caméra du test : rien de haut devant l'objectif. */
const isInCameraPath = ({ gorge }: Level, x: number, z: number): boolean =>
  z > 0 && z < 29 && x > gorge.left - 14 && x < gorge.right + 14;

function Nature({ level, theme }: { level: Level; theme: Theme }) {
  const { fields, landmarks } = useMemo(() => {
    const random = createRandom(42);
    const { gorge, area } = level;
    const result = new Map<string, Placement[]>();
    const add = (name: string, x: number, z: number, scale: number, sink = 0.05): void => {
      const list = result.get(name) ?? [];
      list.push({ x, y: groundHeight(level, x, z) - sink, z, rotation: random() * Math.PI * 2, scale });
      result.set(name, list);
    };
    const pick = (names: string[]): string => names[Math.floor(random() * names.length)] ?? names[0] ?? '';

    /** Un point au hasard sur les hauteurs, null s'il tombe mal. */
    const pickSpot = (): { x: number; z: number } | null => {
      const x = gorge.center + (random() - 0.5) * 260;
      // Derrière les bouts de la zone, la végétation borde la route de plus près.
      const isBeyond = x < area.left - 3 || x > area.right + 3;
      const z = Math.sign(random() - 0.5) * ((isBeyond ? 6 : area.halfDepth + 3.5) + random() ** 1.6 * 60);
      const isInGorge = Math.abs(x - gorgeCenter(level, z)) < gorge.halfWidth + 2.5;
      return isInGorge || isInCameraPath(level, x, z) ? null : { x, z };
    };
    for (let i = 0; i < 330; i++) {
      const spot = pickSpot();
      if (spot && random() < theme.treeDensity) add(pick(theme.trees), spot.x, spot.z, (3.2 + random() * 2.2) * theme.treeScale);
    }
    const placed = theme.landmarks.map(({ id, count, scale: [min, max] }) => ({
      id,
      placements: Array.from({ length: Math.round(count * 1.5) }, (): Placement[] => {
        const spot = pickSpot();
        if (!spot) return [];
        return [{ ...spot, y: groundHeight(level, spot.x, spot.z) - 0.05, rotation: random() * Math.PI * 2, scale: min + random() * (max - min) }];
      }).flat(),
    }));
    for (let i = 0; i < 40; i++) {
      const angle = (i / 40) * Math.PI * 2;
      const radius = 104 + random() * 26;
      const x = gorge.center + Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (Math.abs(x - gorgeCenter(level, z)) < gorge.halfWidth + 12) continue;
      if (Math.abs(z) < 26) continue;
      const isHill = random() < 0.62;
      const wooded = isHill ? ['hills_A_trees', 'hills_B_trees'] : ['mountain_A_grass_trees', 'mountain_C_grass_trees'];
      add(theme.hasBareHills ? 'mountain_B' : pick(wooded), x, z, isHill ? 13 + random() * 8 : 8 + random() * 5, 2);
    }
    // Rochers et roseaux dans la rivière, loin des piles.
    for (let i = 0; i < 46; i++) {
      const z = (random() - 0.5) * 70;
      if (Math.abs(z) < 5) continue;
      const x = gorgeCenter(level, z) + (random() < 0.5 ? -1 : 1) * gorge.halfWidth * (0.42 + random() * 0.37);
      const isRock = theme.isWaterGlowing || random() < 0.5;
      const list = result.get(isRock ? 'rock_single_E' : 'waterplant_B') ?? [];
      list.push({ x, y: GORGE.waterY - (isRock ? 0.3 : 0.05), z, rotation: random() * 6, scale: isRock ? 5 + random() * 5 : 4 + random() * 3 });
      result.set(isRock ? 'rock_single_E' : 'waterplant_B', list);
    }
    return { fields: [...result], landmarks: placed };
  }, [level, theme]);
  const { density } = useQuality();
  /** Le hasard a déjà mélangé les emplacements : en garder le début éclaircit sans faire de trou. */
  const thin = (placements: Placement[]): Placement[] => placements.slice(0, Math.ceil(placements.length * density));
  return (
    <>
      {fields.map(([name, placements]) => (
        <PropField key={name} name={name} placements={name.startsWith('mountain') || name.startsWith('hills') ? placements : thin(placements)} castShadow={!name.startsWith('mountain')} tint={theme.tint} />
      ))}
      {landmarks.map(({ id, placements }) => (
        <LandmarkField key={id} id={id} placements={thin(placements)} />
      ))}
    </>
  );
}

function LandmarkField({ id, placements }: { id: LandmarkId; placements: Placement[] }) {
  return (
    <InstancedField geometry={getLandmark(id)} placements={placements}>
      {isGlowing(id) ? <meshBasicMaterial vertexColors /> : <meshStandardMaterial vertexColors roughness={0.95} />}
    </InstancedField>
  );
}

/** Les arbres à abattre. Celui qu'on frappe tremble. */
function Forest({ trees }: { trees: ReadonlyArray<{ x: number; z: number }> }) {
  const cut = useGameStore((state) => state.game.cutTrees);
  return trees.map(({ x, z }, i) => (cut.includes(i) ? null : <ForestTree key={i} index={i} x={x} z={z} />));
}

function ForestTree({ index, x, z }: { index: number; x: number; z: number }) {
  const ref = useRef<Group>(null);
  const shake = useRef(0);
  const isTarget = useGameStore((state) => state.me.targetId === `tree-${index}`);
  useEffect(
    () =>
      onFx((kind, position) => {
        if (kind === 'chop' && Math.hypot(position.x - x, position.z - z) < 0.5) shake.current = 1;
      }),
    [x, z],
  );
  useFrame(({ clock }, delta) => {
    shake.current = Math.max(0, shake.current - delta * 3);
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 38) * 0.05 * shake.current;
  });
  return (
    <group ref={ref} position={[x, 0, z]}>
      <Prop name={index % 3 ? 'tree_pine_orange_large' : 'tree_pine_yellow_large'} rotation={index * 1.7} scale={0.95} />
      {isTarget && (
        <mesh position-y={0.05} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.8, 1, 24]} />
          <meshBasicMaterial color="#7dff6b" transparent opacity={0.8} />
        </mesh>
      )}
    </group>
  );
}

/** Flaques de savon : visibles pour qui regarde où il met les pieds. */
function Puddles() {
  const puddles = useGameStore((state) => state.game.puddles);
  return puddles.map(({ x, z }) => (
    <group key={`${x}:${z}`} position={[x, 0.025, z]}>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[SOAP.radius, 18]} />
        <meshStandardMaterial color="#cdefff" roughness={0.05} metalness={0.2} transparent opacity={0.6} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={i} position={[Math.cos(i * 2.1) * (0.25 + i * 0.13), 0.05, Math.sin(i * 2.1) * (0.25 + i * 0.13)]}>
          <sphereGeometry args={[0.06 + (i % 3) * 0.035, 8, 6]} />
          <meshStandardMaterial color="#ffffff" roughness={0.1} transparent opacity={0.8} />
        </mesh>
      ))}
    </group>
  ));
}

/** Décor immobile de la zone de jeu. Ce qui se bouscule est une entité du serveur. */
function FixedDecor() {
  const { decor, size, blueprint } = useLevel();
  return (
    <Baked key={`${blueprint.id}:${size}`}>
      {decor
        .filter((item) => item.mass === null)
        .map(({ id, model, position, rotation, scale }) => (
          <Prop key={id} name={model} position={[position.x, position.y, position.z]} rotation={rotation} scale={scale} />
        ))}
    </Baked>
  );
}

/** Ampoules des lampadaires, au bout du bras : la nuit, elles éclairent vraiment la route. */
function Lamps() {
  const { decor } = useLevel();
  const isNight = useTheme().hasStars;
  const { hasLamps } = useQuality();
  return decor
    .filter((item) => item.model === 'streetlight')
    .map(({ id, position, rotation, scale }) => {
      const reach = 0.19 * scale;
      const x = position.x - Math.cos(rotation) * reach;
      const z = position.z + Math.sin(rotation) * reach;
      const y = 0.88 * scale;
      return (
        <group key={id} position={[x, y, z]}>
          <mesh>
            <sphereGeometry args={[0.13, 8, 6]} />
            <meshBasicMaterial color={isNight ? '#ffe7a8' : '#fff6da'} />
          </mesh>
          {isNight && hasLamps && <pointLight color="#ffd68a" intensity={38} distance={15} decay={1.7} position-y={-0.3} />}
        </group>
      );
    });
}

const CLOUDS = [
  { name: 'cloud_big', x: -30, y: 34, z: -60, scale: 7 },
  { name: 'cloud_small', x: 25, y: 28, z: -70, scale: 6 },
  { name: 'cloud_big', x: 60, y: 38, z: -30, scale: 8 },
  { name: 'cloud_small', x: 70, y: 30, z: 25, scale: 7 },
  { name: 'cloud_big', x: -10, y: 36, z: 70, scale: 7 },
  { name: 'cloud_small', x: -60, y: 32, z: 30, scale: 6 },
];
const CLOUD_LOOP = 110;

function Clouds() {
  const ref = useRef<Group>(null);
  useFrame((_, delta) => {
    for (const cloud of ref.current?.children ?? []) {
      cloud.position.x += delta * 0.8;
      if (cloud.position.x > CLOUD_LOOP) cloud.position.x = -CLOUD_LOOP;
    }
  });
  return (
    <group ref={ref}>
      {CLOUDS.map(({ name, x, y, z, scale }, i) => (
        <Prop key={i} name={name} position={[x, y, z]} rotation={i} scale={scale} castShadow={false} />
      ))}
    </group>
  );
}
