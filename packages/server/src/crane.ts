import type RAPIER from '@dimforge/rapier3d-compat';
import { CRANE, PHYSICS, distance2d } from '@pont/shared';
import type { CraneFrame, FxKind, Level, PrivateState, SlotDef, StationDef, Vec3 } from '@pont/shared';
import type { Bridge } from './bridge';
import { nearest } from './interactions';
import { Person } from './person';
import type { Piece } from './piece';

const DT = 1 / PHYSICS.tickRate;
const BLOCK_HALF_HEIGHT = 0.3;
/** Un bloc est dessiné, et cogne, plus large que sa boîte de pose. */
const BLOCK_HALF_DEPTH = 0.5;
const PERSON_RADIUS = 0.4;
/** Un ouvrier pend les bras en l'air, sous le crochet. */
const HANG_LENGTH = 1.25;
const HANG_MIN_HEIGHT = 2.2;
const CONSOLE_OFFSET = 1.15;

export interface CraneEvents {
  fx(kind: FxKind, position: Vec3): void;
  notice(person: Person, text: string): void;
  /** Quelqu'un vient de se faire faucher. */
  hit(victim: Person, operator: Person | null): void;
  placed(operator: Person | null): void;
  changed(): void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

/**
 * Grue à tour pilotée à la main. Le chariot obéit, le crochet suit avec le retard d'un pendule :
 * tout le jeu est là, et accessoirement tous les accidents.
 */
export class Crane {
  operator: Person | null = null;
  private cargo: Piece | Person | null = null;
  private readonly trolley: { x: number; z: number; vx: number; vz: number };
  private readonly hook: { x: number; z: number; vx: number; vz: number };
  private height: number = CRANE.maxHeight - 3;
  private readonly reach: number;

  /** Null pour les ponts qui n'ont pas de grue. */
  static create(level: Level, bridge: Bridge, events: CraneEvents): Crane | null {
    const find = (kind: StationDef['kind']): StationDef | undefined => level.stations.find((station) => station.kind === kind);
    const [mast, console, yard] = [find('mast'), find('crane'), find('hook')];
    return mast && console && yard ? new Crane(level, bridge, events, mast, console, yard) : null;
  }

  private constructor(
    private readonly level: Level,
    private readonly bridge: Bridge,
    private readonly events: CraneEvents,
    private readonly mast: StationDef,
    private readonly console: StationDef,
    private readonly yard: StationDef,
  ) {
    const { x, z } = { x: yard.position.x + 3, z: yard.position.z + 4 };
    this.trolley = { x, z, vx: 0, vz: 0 };
    this.hook = { x, z, vx: 0, vz: 0 };
    this.reach = level.gorge.right + 2 - mast.position.x;
  }

  // --- Lecture -------------------------------------------------------------------

  get position(): Vec3 {
    return { x: this.hook.x, y: this.height, z: this.hook.z };
  }

  /** Chariot, à l'aplomb duquel le crochet finit par revenir. C'est lui qu'un bon grutier regarde. */
  get trolleyPosition(): { x: number; z: number } {
    return this.trolley;
  }

  get frame(): CraneFrame {
    return [this.hook.x, this.height, this.hook.z, this.trolley.x, this.trolley.z];
  }

  /** Prochain emplacement à remplir, null s'il n'y en a plus. */
  get nextSlot(): SlotDef | null {
    return this.level.slots.find((slot) => slot.item === 'container' && this.bridge.isAvailable(slot)) ?? null;
  }

  get hasBlock(): boolean {
    return this.cargo !== null && !(this.cargo instanceof Person);
  }

  get view(): NonNullable<PrivateState['crane']> {
    return {
      load: this.cargo === null ? 'none' : this.cargo instanceof Person ? 'person' : 'block',
      canGrab: this.cargo === null && this.findGrab([]) !== null,
      canPlace: this.slotBelow() !== null,
    };
  }

  // --- Commandes -------------------------------------------------------------------

  board(person: Person): void {
    if (this.operator) this.leave(this.operator);
    this.operator = person;
    person.stance = 'crane';
    person.work = null;
    const { x, z } = this.console.position;
    person.anchorPoint = { x, y: 0.81, z: z - Math.sign(z) * CONSOLE_OFFSET };
    this.events.fx('crank', person.position);
  }

  leave(person: Person): void {
    if (this.operator === person) this.operator = null;
    if (this.cargo === person) this.cargo = null;
    if (person.stance !== 'crane' && person.stance !== 'hang') return;
    person.stance = null;
    person.anchorPoint = null;
  }

  /** Accroche ce qui est sous le crochet, ou lâche ce qui y pend. */
  toggleHook(people: readonly Person[]): void {
    if (this.cargo) this.drop();
    else {
      const found = this.findGrab(people);
      if (!found) return;
      this.grab(found);
    }
    this.events.changed();
  }

  /** Un pas de simulation. À appeler avant celui du moteur physique. */
  update(isGuided: boolean, people: readonly Person[]): void {
    this.driveTrolley(isGuided);
    this.swing(isGuided);
    const { cargo } = this;
    if (cargo instanceof Person) {
      cargo.anchorPoint = { x: this.hook.x, y: this.height - HANG_LENGTH, z: this.hook.z };
      // Gigoter suffit pour se décrocher. Choisir où, c'est autre chose.
      if (cargo.justPressed('jump')) this.drop();
      return;
    }
    if (!cargo) return;
    const center = this.blockCenter();
    cargo.body.setNextKinematicTranslation(center);
    cargo.body.setNextKinematicRotation(this.tilt());
    this.sweep(center, cargo.size.x, people);
  }

  /** Fin de journée : tout le monde descend, et rien ne reste pendu au-dessus de la route. */
  shutDown(): void {
    if (this.cargo instanceof Person) this.drop();
    else if (this.cargo) this.bridge.removePiece(this.cargo);
    this.cargo = null;
    if (this.operator) this.leave(this.operator);
  }

  // --- Mouvement ----------------------------------------------------------------------

  private driveTrolley(isGuided: boolean): void {
    const { trolley, operator, mast, level } = this;
    const intent = operator?.intent;
    const speed = CRANE.speed * (isGuided ? CRANE.guidedSpeed : 1);
    const change = CRANE.acceleration * DT;
    trolley.vx += clamp((intent?.moveX ?? 0) * speed - trolley.vx, -change, change);
    trolley.vz += clamp((intent?.moveZ ?? 0) * speed - trolley.vz, -change, change);
    const dx = trolley.x + trolley.vx * DT - mast.position.x;
    const dz = trolley.z + trolley.vz * DT - mast.position.z;
    const distance = Math.max(0.01, Math.hypot(dx, dz));
    const scale = clamp(distance, CRANE.minRadius, this.reach) / distance;
    const depth = level.area.halfDepth - 1.5;
    const x = mast.position.x + dx * scale;
    const z = clamp(mast.position.z + dz * scale, -depth, depth);
    // Butée : la vitesse affichée est celle qu'on a vraiment.
    trolley.vx = (x - trolley.x) / DT;
    trolley.vz = (z - trolley.z) / DT;
    trolley.x = x;
    trolley.z = z;
    const lift = Number(intent?.jump ?? false) - Number(intent?.inspect ?? false);
    this.height = clamp(this.height + lift * CRANE.hoistSpeed * DT, 0, CRANE.maxHeight);
    // Trop bas pour ce qu'on porte : le treuil remonte tout seul, sans à-coup.
    const missing = this.minHeight - this.height;
    if (missing > 0) this.height += Math.min(missing, CRANE.hoistSpeed * 1.5 * DT);
  }

  private get minHeight(): number {
    if (this.cargo instanceof Person) return HANG_MIN_HEIGHT;
    if (!this.cargo) return CRANE.minHeight;
    const { left, right } = this.level.gorge;
    const half = this.cargo.size.x / 2;
    const isOverGorge = this.hook.x - half > left - 1 && this.hook.x + half < right + 1;
    const ground = isOverGorge ? (this.nextSlot?.center.y ?? 0) : BLOCK_HALF_HEIGHT;
    return ground + CRANE.slingLength;
  }

  private swing(isGuided: boolean): void {
    const { hook, trolley } = this;
    const pull = -PHYSICS.gravity / Math.max(1.5, CRANE.mastHeight - this.height);
    const damping = isGuided ? CRANE.guidedDamping : CRANE.damping;
    hook.vx += (pull * (trolley.x - hook.x) + damping * (trolley.vx - hook.vx)) * DT;
    hook.vz += (pull * (trolley.z - hook.z) + damping * (trolley.vz - hook.vz)) * DT;
    hook.x += hook.vx * DT;
    hook.z += hook.vz * DT;
  }

  private tilt(): RAPIER.Rotation {
    const length = Math.max(2, CRANE.mastHeight - this.height);
    const z = clamp((this.hook.x - this.trolley.x) / length, -0.5, 0.5) / 2;
    const x = clamp((this.trolley.z - this.hook.z) / length, -0.5, 0.5) / 2;
    const norm = Math.hypot(x, z, 1);
    return { x: x / norm, y: 0, z: z / norm, w: 1 / norm };
  }

  private blockCenter(): Vec3 {
    return { x: this.hook.x, y: this.height - CRANE.slingLength, z: this.hook.z };
  }

  /** Le bloc emporte ceux qui n'ont pas levé la tête. */
  private sweep(center: Vec3, length: number, people: readonly Person[]): void {
    const { vx, vz } = this.hook;
    if (Math.hypot(vx, vz) < CRANE.hitSpeed) return;
    for (const person of people) {
      if (person === this.operator || person.isAnchored || person.stunSeconds > 0 || person.anchorPoint || person.swimSeconds > 0) continue;
      const { x, y, z } = person.position;
      const isHit =
        Math.abs(x - center.x) < length / 2 + PERSON_RADIUS &&
        Math.abs(z - center.z) < BLOCK_HALF_DEPTH + PERSON_RADIUS &&
        Math.abs(y - center.y) < BLOCK_HALF_HEIGHT + 0.75;
      if (!isHit) continue;
      person.launch({ x: vx * 1.7, y: 4.5, z: vz * 1.7 }, 0.9);
      this.events.fx('slam', person.position);
      this.events.hit(person, this.operator);
    }
  }

  // --- Crochet ------------------------------------------------------------------------

  private findGrab(people: readonly Person[]): Piece | Person | 'yard' | null {
    const { x, z } = this.hook;
    const isNear = (point: { x: number; z: number }, reach: number): boolean => distance2d(point, this.hook) < reach;
    const loose = nearest(
      [...this.bridge.pieces].filter((piece) => piece.item === 'container' && piece.mode === 'loose' && !piece.isFragment),
      (piece) => distance2d(piece.body.translation(), this.hook),
      CRANE.grabReach + 1,
    );
    if (loose && this.height < 3.2) return loose;
    const { position, size } = this.yard;
    const isAboveYard = Math.abs(x - position.x) < size.x / 2 && Math.abs(z - position.z) < size.z / 2 + 0.7;
    if (isAboveYard && this.height < 3.2 && this.nextSlot) return 'yard';
    const friend = nearest(
      people.filter((person) => person !== this.operator && !person.isAnchored && !person.anchorPoint && person.swimSeconds <= 0),
      (person) => (Math.abs(person.position.y + 1 - this.height) < 1.8 && isNear(person.position, CRANE.grabReach) ? distance2d(person.position, this.hook) : Infinity),
      CRANE.grabReach,
    );
    return friend;
  }

  private grab(found: Piece | Person | 'yard'): void {
    this.events.fx('hook', this.position);
    if (found instanceof Person) {
      this.cargo = found;
      found.stance = 'hang';
      found.work = null;
      found.stunSeconds = 0;
      this.events.notice(found, 'La grue t’a attrapé. Saute pour te décrocher, si l’endroit te convient.');
      return;
    }
    const block = found === 'yard' ? this.bridge.createPiece('container', this.blockCenter()) : found;
    block.carry();
    // Suspendu, il reste solide : on peut monter dessus, et se le prendre dans la figure.
    block.collider.setEnabled(true);
    this.cargo = block;
  }

  private drop(): void {
    const { cargo } = this;
    this.cargo = null;
    if (!cargo) return;
    const { vx, vz } = this.hook;
    this.events.fx('hook', this.position);
    if (cargo instanceof Person) {
      this.cargo = null;
      cargo.stance = null;
      cargo.anchorPoint = null;
      cargo.launch({ x: vx * 1.2, y: 1, z: vz * 1.2 }, 0.4);
      if (this.operator && this.operator !== cargo) this.events.hit(cargo, this.operator);
      return;
    }
    this.cargo = cargo;
    const slot = this.slotBelow();
    this.cargo = null;
    if (slot) {
      this.bridge.place(cargo, slot);
      this.events.fx('place', slot.center);
      this.events.placed(this.operator);
      return;
    }
    cargo.release();
    cargo.body.setLinvel({ x: vx, y: 0, z: vz }, true);
  }

  /** Emplacement libre juste dessous, si on porte un bloc. */
  private slotBelow(): SlotDef | null {
    if (!this.hasBlock) return null;
    const center = this.blockCenter();
    return nearest(
      this.level.slots.filter((slot) => slot.item === 'container' && Math.abs(center.y - slot.center.y) < 1.5 && this.bridge.isAvailable(slot)),
      (slot) => distance2d(slot.center, center),
      CRANE.placeReach,
    );
  }
}
