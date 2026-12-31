import RAPIER from '@dimforge/rapier3d-compat';
import { DRAWBRIDGE, GORGE, PHYSICS, gorgeBend } from '@pont/shared';
import type { EntityInfo, Level, Vec3 } from '@pont/shared';
import type { Bridge } from './bridge';

const DT = 1 / PHYSICS.tickRate;
const HULL = { x: 3, y: 1.9, z: 7.6 };
const MAST = { radius: 0.16, height: 11.5 };
/** Le bateau est sous le pont tant que son centre est à moins de cette distance. */
const UNDER_BRIDGE = 3.6;
const SINKING = { speed: 1.4, seconds: 3 };

export interface DrawbridgeEvents {
  /** Le mât a pris le tablier, ou l'inverse. */
  crashed(position: Vec3): void;
  /** Le chenal est libre : au convoi de jouer. */
  cleared(): void;
}

/** Travée mobile et bateau. Le tablier redescend tout seul dès qu'on lâche les cabestans. */
export class Drawbridge {
  lift = 0;
  readonly boat: RAPIER.RigidBody;
  readonly info: EntityInfo = { id: 'boat', kind: 'boat' };
  private readonly span: number;
  private readonly hingeX: number;
  private readonly channelX: number;
  private z: number = DRAWBRIDGE.boatStartZ;
  private sinkingSeconds: number | null = null;
  private isCleared = false;

  constructor(
    world: RAPIER.World,
    level: Level,
    private readonly bridge: Bridge,
    private readonly events: DrawbridgeEvents,
  ) {
    const girder = level.slots.find((slot) => slot.kind === 'girder' && slot.span === level.liftSpan);
    if (!girder) throw new Error('Pont-levis sans travée mobile');
    this.span = girder.span;
    this.hingeX = girder.center.x - girder.size.x / 2;
    this.channelX = girder.center.x;
    this.boat = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.channelX, this.waterline, this.z));
    world.createCollider(RAPIER.ColliderDesc.cuboid(HULL.x / 2, HULL.y / 2, HULL.z / 2), this.boat);
    world.createCollider(RAPIER.ColliderDesc.cylinder(MAST.height / 2, MAST.radius).setTranslation(0, MAST.height / 2, 0), this.boat);
  }

  /** Vrai tant que le bateau n'a pas franchi le pont : c'est là qu'il faut tenir. */
  get isBoatComing(): boolean {
    return !this.isCleared && this.sinkingSeconds === null;
  }

  get boatZ(): number {
    return this.z;
  }

  /** À appeler avant chaque pas de simulation. */
  update(isHeld: boolean): void {
    const change = isHeld ? DT / DRAWBRIDGE.liftSeconds : -DT / DRAWBRIDGE.lowerSeconds;
    const next = Math.min(1, Math.max(0, this.lift + change));
    if (next !== this.lift) {
      this.lift = next;
      this.moveDeck();
    }
    this.moveBoat();
  }

  private get waterline(): number {
    return GORGE.waterY + 0.55;
  }

  private moveBoat(): void {
    if (this.sinkingSeconds !== null) {
      this.sinkingSeconds += DT;
      const { x, y, z } = this.boat.translation();
      this.boat.setNextKinematicTranslation({ x, y: y - SINKING.speed * DT, z });
      if (this.sinkingSeconds > SINKING.seconds) this.clear();
      return;
    }
    if (this.z < -DRAWBRIDGE.boatStartZ) return;
    this.z -= DRAWBRIDGE.boatSpeed * DT;
    this.boat.setNextKinematicTranslation({ x: this.channelX + gorgeBend(this.z), y: this.waterline, z: this.z });
    const isUnder = Math.abs(this.z) < UNDER_BRIDGE;
    if (isUnder && this.lift < DRAWBRIDGE.clearance && this.bridge.piecesOf(this.span).length > 0) {
      this.sinkingSeconds = 0;
      this.bridge.collapse(this.span);
      this.events.crashed({ x: this.channelX, y: 0, z: 0 });
    } else if (this.z < -UNDER_BRIDGE - HULL.z / 2) this.clear();
  }

  private clear(): void {
    if (this.isCleared) return;
    this.isCleared = true;
    this.events.cleared();
  }

  /** Fait pivoter toute la travée autour de son appui gauche. */
  private moveDeck(): void {
    const angle = this.lift * DRAWBRIDGE.angle;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const type = this.lift > 0 ? RAPIER.RigidBodyType.KinematicPositionBased : RAPIER.RigidBodyType.Fixed;
    for (const { piece, slot } of this.bridge.piecesOf(this.span)) {
      const dx = slot.center.x - this.hingeX;
      const position = { x: this.hingeX + dx * cos - slot.center.y * sin, y: dx * sin + slot.center.y * cos, z: slot.center.z };
      const rotation = { x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) };
      if (piece.body.bodyType() !== type) piece.body.setBodyType(type, true);
      if (this.lift > 0) {
        piece.body.setNextKinematicTranslation(position);
        piece.body.setNextKinematicRotation(rotation);
      } else {
        piece.body.setTranslation(slot.center, true);
        piece.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      }
    }
  }
}
