import RAPIER from '@dimforge/rapier3d-compat';
import { FURNITURE, ITEMS, MONDAY } from '@pont/shared';
import type { EntityInfo, ItemId, PieceKind, SlotDef, Vec3 } from '@pont/shared';
import { hullShape } from './model-shapes';

const FRICTION = 0.8;
/** Les pièces ignorent les arbres sur pied : un tronc abattu resterait appuyé sur le voisin. */
export const TREE_GROUP = 0x0002;
const PIECE_COLLISIONS = (0x0001 << 16) | (0xffff & ~TREE_GROUP);

/** Un canapé a la forme d'un canapé. Le reste, et les morceaux, se contentent d'une boîte. */
function createShape(item: ItemId, size: Vec3, isFragment: boolean): RAPIER.ColliderDesc {
  const spec = FURNITURE[item];
  if (!spec || isFragment) return RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2);
  // Le modèle est tourné, puis étiré à la taille de l'emplacement.
  return hullShape(spec.model, { x: size.x / spec.x, y: spec.scaleY, z: size.z / spec.z }, -size.y / 2, spec.rotation);
}

export function setBounciness(collider: RAPIER.Collider, isBouncy: boolean): void {
  collider.setRestitution(isBouncy ? MONDAY.bounce : 0.1);
  collider.setRestitutionCombineRule(isBouncy ? RAPIER.CoefficientCombineRule.Max : RAPIER.CoefficientCombineRule.Average);
}

let nextId = 1;

/** Une pièce de pont. Son corps physique change de nature : portée, posée, ou libre de tomber. */
export class Piece {
  readonly id = `piece-${nextId++}`;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  mode: 'carried' | 'placed' | 'loose' = 'loose';
  /** Livrée trop courte : ça ne se découvre qu'au moment de la poser. */
  isShort = false;
  /** Fixations restantes, pour un seau. */
  doses = 0;
  /** Secondes passées par terre depuis qu'on l'a lâchée. */
  idleSeconds = 0;
  isExpiring = false;
  /** Placée là par le jeu : elle attend son premier porteur, sans limite de temps. */
  isScattered = false;
  /** Vitesse au pas précédent, pour détecter les chocs. */
  previousVelocity: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(
    world: RAPIER.World,
    readonly item: ItemId,
    position: Vec3,
    public size: Vec3,
    /** Morceau cassé : bon pour la benne, plus pour le pont. */
    readonly isFragment = false,
  ) {
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(position.x, position.y, position.z));
    this.collider = world.createCollider(
      createShape(item, size, isFragment)
        .setMass(isFragment ? ITEMS[item].mass / 2 : ITEMS[item].mass)
        .setFriction(FRICTION)
        .setCollisionGroups(PIECE_COLLISIONS),
      this.body,
    );
  }

  get kind(): PieceKind {
    return ITEMS[this.item].kind;
  }

  get info(): EntityInfo {
    return { id: this.id, kind: 'piece', item: this.item, size: this.size, isExpiring: this.isExpiring };
  }

  carry(): void {
    this.mode = 'carried';
    this.idleSeconds = 0;
    this.isExpiring = false;
    this.isScattered = false;
    this.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    // Portée, une poutre traverse tout : sinon le premier demi-tour vide la berge.
    this.collider.setEnabled(false);
  }

  place(slot: SlotDef): void {
    this.mode = 'placed';
    this.size = slot.size;
    this.collider.setShape(new RAPIER.Cuboid(slot.size.x / 2, slot.size.y / 2, slot.size.z / 2));
    this.collider.setEnabled(true);
    this.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    this.body.setTranslation(slot.center, true);
    this.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
  }

  release(): void {
    this.mode = 'loose';
    this.collider.setEnabled(true);
    this.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    this.previousVelocity = { ...this.body.linvel() };
  }
}
