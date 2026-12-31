import { DRAWBRIDGE, FIXINGS, FURNITURE, ITEMS, MATCH } from '@pont/shared';
import type { Fixing, ItemId, JointDef, JointLook, Level, PileDef, SlotDef, Vec3 } from '@pont/shared';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { CatmullRomCurve3, MathUtils, TubeGeometry, Vector3 } from 'three';
import type { Group, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { live } from '../game/live';
import { useGameStore } from '../game/store';
import { useLevel } from '../game/useLevel';
import { Prop } from './models';
import { getPieceGeometry, isDrawnItem, isMetallic } from './piece-geometry';

// --- Pièces --------------------------------------------------------------------------

export function PieceMesh({ item, size }: { item: ItemId; size: Vec3 }) {
  if (!isDrawnItem(item)) return <Furniture item={item} size={size} />;
  const isMetal = isMetallic(item);
  return (
    <mesh geometry={getPieceGeometry(item, size)} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={isMetal ? 0.5 : 0.9} metalness={isMetal ? 0.15 : 0} />
    </mesh>
  );
}

/** Objet de récupération. Encastré dans le pont, seul le dessus dépasse. */
function Furniture({ item, size }: { item: ItemId; size: Vec3 }) {
  const spec = FURNITURE[item];
  if (!spec) return null;
  const isEmbedded = size.y < 0.3;
  const y = isEmbedded ? size.y / 2 - spec.top * spec.scaleY : -size.y / 2;
  return (
    <group position-y={y} scale={[size.x / spec.x, spec.scaleY, size.z / spec.z]}>
      <Prop name={spec.model} rotation={spec.rotation} />
    </group>
  );
}

// --- Plans ---------------------------------------------------------------------------

const GHOST = { idle: '#4aa8ff', matching: '#8fd0ff', target: '#7dff6b' };

/** Une bobine se charge dans le canon, mais c'est un câble qu'elle deviendra. */
const becomes = (item: ItemId | null): ItemId | null => (item === 'cableReel' ? 'cable' : item);

/** Plans du chef : hologrammes des pièces manquantes. Sans chef, plus de plans, et plus de pose. */
export function Blueprints() {
  const { slots } = useLevel();
  const filled = useGameStore((state) => state.game.filledSlots);
  const readyPiers = useGameStore((state) => state.game.readyPiers);
  const isForeman = useGameStore(
    (state) => state.game.people.find((person) => person.id === state.playerId)?.job === 'foreman',
  );
  const isVisible = useGameStore(
    ({ game }) => game.phase === 'build' && ((!game.plansHidden && !game.mondayRules.includes('noPlans')) || isForeman),
  );
  const day = useGameStore((state) => state.game.day);
  const carrying = becomes(useGameStore((state) => state.me.carrying));
  const targetId = useGameStore((state) => state.me.targetId);
  if (!isVisible) return null;
  const isNext = (slot: SlotDef): boolean =>
    !filled.includes(slot.id) &&
    slot.requires.every((id) => filled.includes(id)) &&
    slot.requiresPiers.every((pier) => readyPiers.includes(pier)) &&
    (slot.kind !== 'truss' || day >= MATCH.trussDay);
  return slots
    .filter(isNext)
    .map((slot) => (
      <Ghost
        key={slot.id}
        slot={slot}
        state={slot.id === targetId ? 'target' : slot.item === carrying ? 'matching' : 'idle'}
      />
    ));
}

function Ghost({ slot: { item, size, center, kind }, state }: { slot: SlotDef; state: keyof typeof GHOST }) {
  const material = useRef<MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    if (!material.current) return;
    const pulse = 0.5 + Math.sin(clock.elapsedTime * (state === 'target' ? 9 : 4)) * 0.5;
    material.current.opacity = { idle: 0.14, matching: 0.22 + pulse * 0.2, target: 0.45 + pulse * 0.25 }[state];
  });
  const paint = <meshBasicMaterial ref={material} color={GHOST[state]} transparent opacity={0.2} depthWrite={false} />;
  if (isDrawnItem(item)) {
    return (
      <mesh geometry={getPieceGeometry(item, size)} position={[center.x, center.y, center.z]}>
        {paint}
      </mesh>
    );
  }
  // La Récup : une forme ne suffit pas, on écrit ce qu'on cherche.
  return (
    <group position={[center.x, center.y, center.z]}>
      <mesh>
        <boxGeometry args={[size.x, size.y, size.z]} />
        {paint}
      </mesh>
      {kind === 'plank' && (
        <Html center position={[0, 0.7, 0]} className="wanted" zIndexRange={[4, 0]}>
          {ITEMS[item].label}
        </Html>
      )}
    </group>
  );
}

// --- Fixations -----------------------------------------------------------------------

export function Fixings() {
  const { joints, blueprint, liftSpan } = useLevel();
  const looks = useGameStore((state) => state.game.joints);
  const locked = useGameStore((state) => state.game.lockedJoints);
  const targetId = useGameStore((state) => state.me.targetId);
  const draw = (items: readonly JointDef[]): ReactNode =>
    items.map((joint) => {
      const look = looks[joint.id] ?? 'empty';
      if (look === 'empty' || look === 'broken') return null;
      return (
        <FixingMark
          key={joint.id}
          joint={joint}
          fixing={blueprint.fixing}
          look={look}
          isTarget={joint.id === targetId}
          isLocked={locked.includes(joint.id)}
        />
      );
    });
  return (
    <>
      {draw(joints.filter((joint) => joint.span !== liftSpan))}
      {liftSpan !== null && <LiftingSpan>{draw(joints.filter((joint) => joint.span === liftSpan))}</LiftingSpan>}
    </>
  );
}

/** Suit la travée mobile du pont-levis : tout ce qui est dedans pivote avec elle. */
function LiftingSpan({ children }: { children: ReactNode }) {
  const { slots, liftSpan } = useLevel();
  const pivot = useRef<Group>(null);
  const girder = slots.find((slot) => slot.kind === 'girder' && slot.span === liftSpan);
  useFrame(() => {
    if (pivot.current) pivot.current.rotation.z = live.lift * DRAWBRIDGE.angle;
  });
  if (!girder) return null;
  const hingeX = girder.center.x - girder.size.x / 2;
  return (
    <group ref={pivot} position-x={hingeX}>
      <group position-x={-hingeX}>{children}</group>
    </group>
  );
}

interface FixingMarkProps {
  joint: JointDef;
  fixing: Fixing;
  look: JointLook;
  isTarget: boolean;
  isLocked: boolean;
}

/** Couleur d'une fixation terminée. À faire, elles sont toutes orange : pas besoin d'apprendre un code. */
const DONE_COLOR: Record<Fixing, string> = { bolt: '#aab6c0', clamp: '#6f8ea8', rope: '#d9bd86', mortar: '#b9b6ae', peg: '#c98f4e', weld: '#cfd8de' };

/** Énorme fixation à travers le tablier : levée et orange tant qu'elle n'est pas faite. */
function FixingMark({ joint, fixing, look, isTarget, isLocked }: FixingMarkProps) {
  const head = useRef<Group>(null);
  const material = useRef<MeshStandardMaterial>(null);
  const isLoose = look !== 'bolted';
  const isSeized = look === 'seized';
  useFrame(({ clock }, delta) => {
    if (!head.current || !material.current) return;
    head.current.position.y = MathUtils.damp(head.current.position.y, isLoose ? 0.34 : 0.1, 14, delta);
    head.current.rotation.y = MathUtils.damp(head.current.rotation.y, isLoose ? 0 : Math.PI * 2, 9, delta);
    const pulse = 0.5 + Math.sin(clock.elapsedTime * 6) * 0.5;
    material.current.emissiveIntensity = isTarget ? 0.6 + pulse * 0.6 : isLoose ? 0.15 + pulse * 0.35 : 0;
  });
  const paint = (
    <meshStandardMaterial
      ref={material}
      color={isSeized ? '#b03a8c' : isLoose ? '#ff8a2a' : DONE_COLOR[fixing]}
      emissive={isTarget ? '#7dff6b' : isSeized ? '#d11fa0' : '#ff6a00'}
      emissiveIntensity={0}
      metalness={fixing === 'bolt' || fixing === 'clamp' ? 0.35 : 0}
      roughness={fixing === 'bolt' || fixing === 'clamp' ? 0.4 : 0.95}
    />
  );
  return (
    <group position={[joint.position.x - joint.end * 0.32, 0.02, joint.position.z]}>
      {isLocked && (
        <mesh position-y={0.1} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.36, 0.05, 6, 6]} />
          <meshStandardMaterial color="#2e86ab" emissive="#2e86ab" emissiveIntensity={0.4} />
        </mesh>
      )}
      {isSeized && (
        <Html center position={[0, 1, 0]} className="supply-label duo" zIndexRange={[4, 0]}>
          {FIXINGS[fixing].seized} : à deux
        </Html>
      )}
      <group ref={head} position-y={0.34}>
        <FixingShape fixing={fixing}>{paint}</FixingShape>
      </group>
    </group>
  );
}

function FixingShape({ fixing, children }: { fixing: Fixing; children: ReactNode }) {
  switch (fixing) {
    case 'bolt':
      return (
        <mesh castShadow>
          <cylinderGeometry args={[0.22, 0.22, 0.16, 6]} />
          {children}
        </mesh>
      );
    case 'clamp':
      return (
        <mesh castShadow rotation-y={Math.PI / 2}>
          <torusGeometry args={[0.24, 0.08, 8, 12, Math.PI]} />
          {children}
        </mesh>
      );
    case 'rope':
      return (
        <mesh castShadow rotation-x={Math.PI / 2}>
          <torusKnotGeometry args={[0.17, 0.065, 48, 6, 2, 3]} />
          {children}
        </mesh>
      );
    case 'peg':
      return (
        <mesh castShadow rotation-y={0.4}>
          <cylinderGeometry args={[0.24, 0.12, 0.42, 5]} />
          {children}
        </mesh>
      );
    case 'weld':
      return (
        <mesh castShadow rotation-y={Math.PI / 2}>
          <capsuleGeometry args={[0.09, 0.62, 3, 7]} />
          {children}
        </mesh>
      );
    case 'mortar':
      return (
        <mesh castShadow scale={[1.5, 0.45, 1.5]}>
          <dodecahedronGeometry args={[0.24]} />
          {children}
        </mesh>
      );
  }
}

// --- Pont suspendu -------------------------------------------------------------------

const TOWER_TOP = 6.2;
/** Plus le pont est long, plus le câble pend. */
const sagOf = (halfWidth: number): number => Math.min(5, halfWidth * 0.42);
const TOWER_SETBACK = 0.9;
const CABLE_Z = 2.45;

/** Hauteur du câble porteur : une parabole entre les deux pylônes. */
const cableHeight = ({ center, halfWidth }: Level['gorge'], x: number): number =>
  TOWER_TOP - sagOf(halfWidth) * (1 - ((x - center) / (halfWidth + TOWER_SETBACK)) ** 2);

/** Câble porteur et suspentes, travée par travée, à mesure que le canon les envoie. */
export function SuspensionCables() {
  const { blueprint, slots, gorge } = useLevel();
  const filled = useGameStore((state) => state.game.filledSlots);
  if (blueprint.materials.girder !== 'cable') return null;
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side} position={[gorge.right + TOWER_SETBACK, TOWER_TOP / 2 + 0.1, side * 2.85]}>
          <PieceMesh item="pylon" size={{ x: 0.6, y: 6.5, z: 0.6 }} />
        </group>
      ))}
      {slots
        .filter((slot) => slot.item === 'cable' && filled.includes(slot.id))
        .map((slot) => (
          <CableSpan key={slot.id} gorge={gorge} left={slot.center.x - slot.size.x / 2} right={slot.center.x + slot.size.x / 2} side={slot.side} />
        ))}
    </>
  );
}

function CableSpan({ gorge, left, right, side }: { gorge: Level['gorge']; left: number; right: number; side: number }) {
  const start = left < gorge.left + 0.5 ? gorge.left - TOWER_SETBACK : left;
  const end = right > gorge.right - 0.5 ? gorge.right + TOWER_SETBACK : right;
  const geometry = useMemo(() => {
    const points = Array.from({ length: 9 }, (_, i) => {
      const x = MathUtils.lerp(start, end, i / 8);
      return new Vector3(x, cableHeight(gorge, x), side * CABLE_Z);
    });
    return new TubeGeometry(new CatmullRomCurve3(points), 18, 0.08, 7);
  }, [gorge, start, end, side]);
  const hangers = Array.from({ length: 5 }, (_, i) => MathUtils.lerp(left + 0.4, right - 0.4, i / 4));
  return (
    <>
      <mesh geometry={geometry} castShadow>
        <meshStandardMaterial color="#39444d" metalness={0.3} roughness={0.5} />
      </mesh>
      {hangers.map((x) => {
        const top = cableHeight(gorge, x);
        return (
          <mesh key={x} castShadow position={[x, (top - 0.3) / 2, side * CABLE_Z]}>
            <cylinderGeometry args={[0.03, 0.03, top + 0.3, 5]} />
            <meshStandardMaterial color="#5d6872" />
          </mesh>
        );
      })}
    </>
  );
}

// --- Tas de matériaux ----------------------------------------------------------------

type Stack = Array<{ y: number; z: number; turn: number }>;

const BEAM_STACK: Stack = [
  { y: 0.23, z: -0.55, turn: 0 },
  { y: 0.23, z: 0, turn: 0.01 },
  { y: 0.23, z: 0.55, turn: -0.01 },
  { y: 0.68, z: -0.28, turn: 0.02 },
  { y: 0.68, z: 0.3, turn: -0.02 },
];
const RAIL_STACK: Stack = [-0.4, -0.13, 0.13, 0.4].map((z, i) => ({ y: 0.55, z, turn: i % 2 ? 0.01 : -0.01 }));
const deckStack = (count: number): Stack =>
  Array.from({ length: Math.min(count, 6) }, (_, i) => ({ y: 0.07 + i * 0.135, z: 0, turn: (((i * 37) % 7) - 3) * 0.025 }));

export function Piles() {
  return useLevel().piles.map((pile) => <Pile key={pile.item} pile={pile} />);
}

function Pile({ pile: { item, position } }: { pile: PileDef }) {
  const { itemSizes } = useLevel();
  const { kind, label } = ITEMS[item];
  const isBuilding = useGameStore((state) => state.game.phase === 'build');
  const isDelivered = useGameStore((state) => kind !== 'truss' || state.game.day >= MATCH.trussDay);
  const stock = useGameStore((state) => state.game.stock[item]);
  const size = itemSizes[item];
  if (!isDelivered || !size) return null;
  return (
    <group position={[position.x, 0, position.z]}>
      {kind === 'reel' ? (
        [-1.1, 0, 1.1].map((x) => (
          <group key={x} position={[x, 0.5, 0]}>
            <PieceMesh item={item} size={size} />
          </group>
        ))
      ) : (
        (kind === 'plank' ? deckStack(stock ?? 6) : kind === 'truss' ? RAIL_STACK : BEAM_STACK).map(({ y, z, turn }, i) => (
          <group key={i} position={[0, y, z]} rotation-y={turn}>
            <PieceMesh item={item} size={size} />
          </group>
        ))
      )}
      {isBuilding && (
        <Html center position={[0, 2.1, 0]} className="supply-label" zIndexRange={[4, 0]}>
          {label}
          {stock !== undefined && ` : ${stock}`}
        </Html>
      )}
    </group>
  );
}
