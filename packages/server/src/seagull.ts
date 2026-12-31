import RAPIER from '@dimforge/rapier3d-compat';
import { GORGE, ITEMS, PHYSICS, SEAGULL, distance2d } from '@pont/shared';
import type { EntityInfo, FxKind, Vec3 } from '@pont/shared';
import type { Bridge } from './bridge';
import type { Person } from './person';
import type { Piece } from './piece';

const DT = 1 / PHYSICS.tickRate;
const EXIT_HEIGHT = 16;
const TURN_RATE = 3.2;
const WAYPOINT_REACH = 1.5;
/** Une mouette a ses limites : pas de poutre, pas de lit. */
const MAX_PREY_MASS = 120;
const SCREAM_EVERY = 2.4;

export interface SeagullEvents {
  fx(kind: FxKind, position: Vec3): void;
  /** Arrache la pièce des mains de quelqu'un. */
  snatch(victim: Person): void;
  scaredBy(person: Person): void;
  announce(title: string, text: string): void;
  changed(): void;
}

/** Elle passe, elle prend, elle nargue. Il faut lui courir après, ou hurler assez près. */
export class Seagull {
  readonly info: EntityInfo = { id: 'seagull', kind: 'seagull' };
  body: RAPIER.RigidBody | null = null;
  private state: 'waiting' | 'approach' | 'flee' | 'leave' = 'waiting';
  private startsIn = Infinity;
  private prey: Piece | null = null;
  private secondsLeft = 0;
  private screamIn = 0;
  private heading = 0;
  private waypoint = { x: 0, z: 0 };

  constructor(
    private readonly world: RAPIER.World,
    private readonly bridge: Bridge,
    private readonly halfDepth: number,
    private readonly random: () => number,
    private readonly events: SeagullEvents,
  ) {}

  get yaw(): number {
    return this.heading;
  }

  schedule(seconds: number | null): void {
    this.clear();
    this.startsIn = seconds ?? Infinity;
  }

  clear(): void {
    if (this.prey && this.state === 'flee') this.prey.release();
    this.prey = null;
    if (this.body) this.world.removeRigidBody(this.body);
    this.body = null;
    this.state = 'waiting';
    this.startsIn = Infinity;
  }

  update(people: readonly Person[]): void {
    if (this.state === 'waiting') {
      this.startsIn -= DT;
      if (this.startsIn <= 0) this.arrive(people);
      return;
    }
    this.screamIn -= DT;
    if (this.screamIn <= 0 && this.body) {
      this.screamIn = SCREAM_EVERY;
      this.events.fx('gull', this.body.translation());
    }
    if (this.state === 'approach') this.approach(people);
    else if (this.state === 'flee') this.flee(people);
    else this.leave();
  }

  /** Proie du moment : dans les mains d'un ouvrier de préférence, c'est plus drôle. */
  private choosePrey(people: readonly Person[]): Piece | null {
    const isLight = (piece: Piece): boolean => ITEMS[piece.item].mass <= MAX_PREY_MASS && piece.kind !== 'bucket' && !piece.isFragment;
    const carried = people.flatMap(({ piece, partner, position }) => (piece && !partner && isLight(piece) && position.x < GORGE.leftX ? [piece] : []));
    const lying = [...this.bridge.pieces].filter((piece) => piece.mode === 'loose' && isLight(piece) && piece.body.translation().y > -1);
    const pool = carried.length > 0 ? carried : lying;
    return pool[Math.floor(this.random() * pool.length)] ?? null;
  }

  private arrive(people: readonly Person[]): void {
    this.prey = this.choosePrey(people);
    if (!this.prey) {
      this.startsIn = 2;
      return;
    }
    const { x, z } = this.prey.body.translation();
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x + 14, 13, z - 10));
    this.state = 'approach';
    this.screamIn = 0;
    this.events.changed();
  }

  private approach(people: readonly Person[]): void {
    const { prey } = this;
    if (!prey || !this.bridge.pieces.has(prey) || prey.mode === 'placed') {
      this.state = 'leave';
      this.prey = null;
      return;
    }
    const target = prey.body.translation();
    if (!this.flyTo({ x: target.x, y: target.y + 0.7, z: target.z }, SEAGULL.approachSpeed, 0.6)) return;
    const victim = people.find((person) => person.piece === prey);
    if (victim) this.events.snatch(victim);
    prey.carry();
    this.state = 'flee';
    this.secondsLeft = SEAGULL.fleeSeconds;
    this.pickWaypoint();
    this.events.fx('gull', target);
    this.events.announce('La mouette !', `Elle a pris : ${ITEMS[prey.item].label}. Courez-lui après, ou fêtez dessous pour lui faire peur.`);
    this.events.changed();
  }

  private flee(people: readonly Person[]): void {
    const { body, prey } = this;
    if (!body || !prey) return;
    if (distance2d(body.translation(), this.waypoint) < WAYPOINT_REACH) this.pickWaypoint();
    // Elle vire au lieu de zigzaguer : c'est ce qui laisse une chance à ceux qui coupent le virage.
    const position = body.translation();
    const wanted = Math.atan2(this.waypoint.x - position.x, this.waypoint.z - position.z);
    const turn = Math.atan2(Math.sin(wanted - this.heading), Math.cos(wanted - this.heading));
    this.heading += Math.max(-TURN_RATE * DT, Math.min(TURN_RATE * DT, turn));
    const next = {
      x: position.x + Math.sin(this.heading) * SEAGULL.fleeSpeed * DT,
      y: position.y + (SEAGULL.height + Math.sin(this.secondsLeft * 2.3) * 0.3 - position.y) * 3 * DT,
      z: position.z + Math.cos(this.heading) * SEAGULL.fleeSpeed * DT,
    };
    body.setNextKinematicTranslation(next);
    prey.body.setNextKinematicTranslation({ ...next, y: next.y - 0.55 });
    const hunter = people.find((person) => {
      const distance = distance2d(person.position, position);
      return !person.info.npc && this.secondsLeft < SEAGULL.fleeSeconds - SEAGULL.graceSeconds && (distance < SEAGULL.scareReach || (person.isEmoting && distance < SEAGULL.shoutReach));
    });
    this.secondsLeft -= DT;
    if (!hunter && this.secondsLeft > 0) return;
    prey.release();
    this.prey = null;
    this.state = 'leave';
    this.events.fx('gull', position);
    if (hunter) this.events.scaredBy(hunter);
    this.events.changed();
  }

  private leave(): void {
    const { body } = this;
    if (!body) return;
    const { x, z } = body.translation();
    if (!this.flyTo({ x: x + 8, y: EXIT_HEIGHT + 1, z: z - 4 }, SEAGULL.approachSpeed, 0) && body.translation().y < EXIT_HEIGHT) return;
    this.clear();
    this.events.changed();
  }

  /** Vole droit vers un point. Retourne true une fois arrivée. */
  private flyTo(target: Vec3, speed: number, reach: number): boolean {
    const { body } = this;
    if (!body) return false;
    const { x, y, z } = body.translation();
    const [dx, dy, dz] = [target.x - x, target.y - y, target.z - z];
    const distance = Math.hypot(dx, dy, dz);
    if (distance < reach) return true;
    this.heading = Math.atan2(dx, dz);
    const step = Math.min(1, (speed * DT) / distance);
    body.setNextKinematicTranslation({ x: x + dx * step, y: y + dy * step, z: z + dz * step });
    return false;
  }

  private pickWaypoint(): void {
    this.waypoint = { x: -47 + this.random() * 30, z: (this.random() * 2 - 1) * (this.halfDepth - 3) };
  }
}
