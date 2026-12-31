import RAPIER from '@dimforge/rapier3d-compat';
import { GORGE, ITEMS, PHYSICS, PIER_SIZE, PIER_SUNK_DEPTH, WINCH, getCampBoxes, getStaticBoxes } from '@pont/shared';
import type { DecorDef, Level, Vec3 } from '@pont/shared';
import { exactShape, hullShape } from './model-shapes';

/** Les clôtures ont leur propre groupe : le convoi les ignore, il arrive par la route. */
export const FENCE_GROUP = 0x0004;

export function addFixedBox(world: RAPIER.World, center: Vec3, size: Vec3, rotation = 0, isFence = false): void {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed()
      .setTranslation(center.x, center.y, center.z)
      .setRotation({ x: 0, y: Math.sin(rotation / 2), z: 0, w: Math.cos(rotation / 2) }),
  );
  const collider = RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2);
  if (isFence) collider.setCollisionGroups((FENCE_GROUP << 16) | 0xffff);
  world.createCollider(collider, body);
}

export function buildTerrain(world: RAPIER.World, level: Level): void {
  for (const { center, size, isFence } of getStaticBoxes(level)) addFixedBox(world, center, size, 0, isFence);
  for (const { center, size } of getCampBoxes()) addFixedBox(world, center, size);
  // Les renforts ne sont pas encore livrés : leur tas n'existe pas le premier jour.
  const piles = level.piles.filter((pile) => ITEMS[pile.item].kind !== 'truss');
  for (const { position, size } of [...piles, ...level.stations]) {
    addFixedBox(world, { ...position, y: size.y / 2 }, size);
  }
}

export interface DecorBody {
  def: DecorDef;
  body: RAPIER.RigidBody;
}

/** Un ballon rebondit, un tonneau roule, tout le reste glisse et bascule. */
function createShape({ model, size, scale }: DecorDef): RAPIER.ColliderDesc {
  if (model === 'ball') return RAPIER.ColliderDesc.ball(size.x / 2).setRestitution(0.7);
  if (model.startsWith('barrel')) return RAPIER.ColliderDesc.cylinder(size.y / 2, size.x / 2).setRestitution(0.15);
  return hullShape(model, { x: scale, y: scale, z: scale }, -size.y / 2).setRestitution(0.1);
}

/** Le tissu d'un drapeau ne retient personne : seul le mât compte. */
function createFixedShape({ model, scale, size }: DecorDef): RAPIER.ColliderDesc {
  if (!model.startsWith('flag')) return exactShape(model, scale);
  return RAPIER.ColliderDesc.cylinder(size.y / 2, size.x / 2).setTranslation(0, size.y / 2, 0);
}

/** Pose tout le décor. Retourne ce qui peut bouger, donc ce qu'il faut synchroniser. */
export function buildDecor(world: RAPIER.World, level: Level): DecorBody[] {
  return level.decor.flatMap((def): DecorBody[] => {
    const { position, size, rotation, mass } = def;
    const center = { x: position.x, y: position.y + size.y / 2, z: position.z };
    if (mass === null) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(position.x, position.y, position.z)
          .setRotation({ x: 0, y: Math.sin(rotation / 2), z: 0, w: Math.cos(rotation / 2) }),
      );
      world.createCollider(createFixedShape(def), body);
      return [];
    }
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(center.x, center.y + 0.02, center.z)
        .setRotation({ x: 0, y: Math.sin(rotation / 2), z: 0, w: Math.cos(rotation / 2) })
        .setLinearDamping(0.4)
        .setAngularDamping(0.6),
    );
    world.createCollider(createShape(def).setMass(mass).setFriction(0.6), body);
    return [{ def, body }];
  });
}

/** Les piles du pont, qu'il faut parfois sortir de l'eau au treuil. */
export class Piers {
  private readonly bodies: RAPIER.RigidBody[];
  readonly progress: number[];

  constructor(world: RAPIER.World, level: Level) {
    const { isSunken, hasPiers } = level.blueprint;
    const pierXs = hasPiers ? level.pierXs : [];
    this.progress = pierXs.map(() => (isSunken ? 0 : 1));
    this.bodies = pierXs.map((x, i) => {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.heightOf(i), 0),
      );
      world.createCollider(RAPIER.ColliderDesc.cuboid(PIER_SIZE.x / 2, PIER_SIZE.y / 2, PIER_SIZE.z / 2), body);
      return body;
    });
  }

  isReady(index: number): boolean {
    return (this.progress[index] ?? 0) >= 1;
  }

  /** Prochaine pile à remonter, null quand tout est en place. */
  get pending(): number | null {
    const index = this.progress.findIndex((value) => value < 1);
    return index === -1 ? null : index;
  }

  /** Avance si l'équipe est au complet, redescend doucement sinon. Retourne true quand une pile est en place. */
  crank(hasFullCrew: boolean): boolean {
    const index = this.pending;
    if (index === null) return false;
    const change = hasFullCrew ? 1 / WINCH.seconds : -WINCH.decay / WINCH.seconds;
    const next = Math.min(1, Math.max(0, (this.progress[index] ?? 0) + change / PHYSICS.tickRate));
    this.progress[index] = next;
    const body = this.bodies[index];
    if (body) body.setNextKinematicTranslation({ ...body.translation(), y: this.heightOf(index) });
    return next >= 1;
  }

  private heightOf(index: number): number {
    return GORGE.floorY / 2 - (1 - (this.progress[index] ?? 0)) * PIER_SUNK_DEPTH;
  }
}
