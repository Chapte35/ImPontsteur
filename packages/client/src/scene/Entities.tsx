import type { EntityInfo } from '@pont/shared';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { snapshots } from '../game/snapshots';
import { useGameStore } from '../game/store';
import { useLevel } from '../game/useLevel';
import { BoatModel } from './BoatModel';
import { PieceMesh } from './BridgeParts';
import { Prop } from './models';
import { PersonModel } from './PersonModel';
import { SeagullModel } from './SeagullModel';
import { VehicleModel } from './VehicleModel';

export function Entities() {
  const entities = useGameStore((state) => state.entities);
  return entities.map((entity) => <Entity key={entity.id} entity={entity} />);
}

/** Place n'importe quelle entité du serveur ; seul le modèle change selon le type. */
function Entity({ entity }: { entity: EntityInfo }) {
  const group = useRef<Group>(null);
  const isExpiring = entity.kind === 'piece' && entity.isExpiring;
  useFrame(({ clock }) => {
    if (!group.current) return;
    const isKnown = snapshots.sample(entity.id, group.current.position, group.current.quaternion);
    // Une pièce oubliée clignote avant de disparaître.
    group.current.visible = isKnown && (!isExpiring || Math.sin(clock.elapsedTime * 11) > -0.35);
  });
  return (
    <group ref={group} visible={false}>
      <EntityModel entity={entity} />
    </group>
  );
}

function EntityModel({ entity }: { entity: EntityInfo }) {
  const { decor: allDecor } = useLevel();
  const person = useGameStore((state) => state.game.people.find((item) => item.id === entity.id));
  switch (entity.kind) {
    case 'person':
      return person ? <PersonModel person={person} /> : null;
    case 'decor': {
      const decor = allDecor.find((item) => item.id === entity.id);
      if (decor?.model === 'ball') return <Ball radius={decor.size.x / 2} />;
      // Le corps physique est centré, le modèle est posé au sol.
      return decor ? <Prop name={decor.model} position={[0, -decor.size.y / 2, 0]} scale={decor.scale} /> : null;
    }
    case 'vehicle':
      return <VehicleModel vehicle={entity.vehicle} />;
    case 'boat':
      return <BoatModel />;
    case 'seagull':
      return <SeagullModel />;
    case 'piece':
      return <PieceMesh item={entity.item} size={entity.size} />;
  }
}

function Ball({ radius }: { radius: number }) {
  return (
    <mesh castShadow>
      <icosahedronGeometry args={[radius, 1]} />
      <meshStandardMaterial color="#ffffff" flatShading roughness={0.6} />
      <mesh scale={1.02}>
        <icosahedronGeometry args={[radius, 0]} />
        <meshBasicMaterial color="#26343d" wireframe />
      </mesh>
    </mesh>
  );
}
