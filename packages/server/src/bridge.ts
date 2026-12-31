import RAPIER from '@dimforge/rapier3d-compat';
import { GIRDER_Z, PHYSICS, STRENGTH, spanStrength, trussSlotId } from '@pont/shared';
import type { JointDef, JointLook, ItemId, Level, PieceKind, SlotDef, Vec3 } from '@pont/shared';
import { Piece, setBounciness } from './piece';

export interface JointState {
  readonly def: JointDef;
  look: JointLook;
  shoddy: boolean;
  /** Rouille déjà active. */
  rustLevel: number;
  /** Rouille semée, qui s'aggravera chaque matin. */
  rustSeeded: boolean;
  bomb: boolean;
  /** Contre-écrou posé aujourd'hui : plus personne n'y touche. */
  isLocked: boolean;
  load: number;
  /** Joueurs qui ont constaté le défaut : eux seuls peuvent changer le boulon. */
  knownBy: Set<string>;
}

const SHATTER_DELTA_V = 6;
const MAX_PIECES = 70;
const BOMB_RANGE = 1.1;
/** Au-delà, la roue est en l'air ou déjà dans le vide. */
const MAX_WHEEL_HEIGHT = 2;

const freshJoint = (def: JointDef): JointState => ({
  def,
  look: 'empty',
  shoddy: false,
  rustLevel: 0,
  rustSeeded: false,
  bomb: false,
  isLocked: false,
  load: 0,
  knownBy: new Set(),
});

const clampUnit = (value: number): number => Math.min(1, Math.max(0, value));

/** Le pont assemblé par les joueurs : emplacements remplis, boulons, charges, ruptures. */
export class Bridge {
  readonly pieces = new Set<Piece>();
  readonly joints = new Map<string, JointState>();
  private bouncy = false;
  private readonly placed = new Map<string, Piece>();
  private readonly slotById: ReadonlyMap<string, SlotDef>;
  private readonly anchor: RAPIER.RigidBody;

  constructor(
    private readonly world: RAPIER.World,
    readonly level: Level,
    private readonly isPierReady: (index: number) => boolean = () => true,
  ) {
    this.slotById = new Map(level.slots.map((slot) => [slot.id, slot]));
    this.anchor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    for (const def of level.joints) this.joints.set(def.id, freshJoint(def));
    for (const id of level.prebuilt) {
      const slot = this.slotById.get(id);
      if (slot) this.place(this.createPiece(slot.item, slot.center), slot);
    }
  }

  /** Sol en mousse : tout ce qui n'est pas posé rebondit. */
  set isBouncy(value: boolean) {
    this.bouncy = value;
    for (const piece of this.pieces) setBounciness(piece.collider, value);
  }

  get filledSlots(): string[] {
    return [...this.placed.keys()];
  }

  get looks(): Record<string, JointLook> {
    return Object.fromEntries([...this.joints].map(([id, joint]) => [id, joint.look]));
  }

  createPiece(item: ItemId, position: Vec3): Piece {
    const piece = new Piece(this.world, item, position, this.level.itemSizes[item] ?? { x: 1, y: 1, z: 1 });
    if (this.bouncy) setBounciness(piece.collider, true);
    this.pieces.add(piece);
    return piece;
  }

  removePiece(piece: Piece): void {
    this.world.removeRigidBody(piece.body);
    this.pieces.delete(piece);
  }

  /** Emplacement libre et accessible pour ce type de pièce. */
  isAvailable(slot: SlotDef): boolean {
    return (
      !this.placed.has(slot.id) &&
      slot.requires.every((id) => this.placed.has(id)) &&
      slot.requiresPiers.every((pier) => this.isPierReady(pier))
    );
  }

  hasSpanDeck(span: number): boolean {
    return this.level.slots
      .filter((slot) => slot.span === span && slot.kind !== 'truss')
      .every((slot) => this.placed.has(slot.id));
  }

  /** Pièces en place sur une travée, avec leur emplacement. */
  piecesOf(span: number): Array<{ piece: Piece; slot: SlotDef }> {
    return [...this.placed].flatMap(([id, piece]) => {
      const slot = this.slotById.get(id);
      return slot?.span === span ? [{ piece, slot }] : [];
    });
  }

  /** Emporte une travée entière. */
  collapse(span: number): void {
    this.collapseSpan(span);
  }

  /** Nombre de travées qu'on peut traverser à pied d'affilée depuis le chantier. */
  get walkableSpans(): number {
    let count = 0;
    while (count < this.level.spanLengths.length && this.hasSpanDeck(count)) count++;
    return count;
  }

  get lockedJoints(): string[] {
    return [...this.joints.values()].filter((joint) => joint.isLocked).map((joint) => joint.def.id);
  }

  place(piece: Piece, slot: SlotDef): void {
    piece.place(slot);
    this.placed.set(slot.id, piece);
    for (const joint of this.jointsOf(slot.id)) this.joints.set(joint.def.id, { ...freshJoint(joint.def), look: 'loose' });
  }

  /** Boulon neuf : efface tous les défauts, volontaires ou non. */
  bolt(joint: JointState): void {
    this.joints.set(joint.def.id, { ...freshJoint(joint.def), look: 'bolted' });
  }

  isDefective(joint: JointState): boolean {
    return joint.shoddy || joint.bomb || joint.rustLevel > 0;
  }

  capacity(joint: JointState): number {
    const truss = this.placed.has(trussSlotId(joint.def.span, joint.def.side)) ? STRENGTH.truss : 0;
    if (joint.look !== 'bolted') return STRENGTH.loose;
    const reach = spanStrength(this.level.spanLengths[joint.def.span] ?? 0);
    const rust = STRENGTH.rust[Math.min(joint.rustLevel, STRENGTH.rust.length - 1)] ?? 1;
    return (STRENGTH.bolted * (joint.shoddy ? STRENGTH.shoddy : 1) * rust + truss) * reach;
  }

  /** La nuit emporte des pièces et desserre des boulons. */
  sufferNight(
    damage: { planks: number; bolts: number; girders: number; seized: number },
    random: () => number,
  ): void {
    const pick = <T>(items: T[], count: number): T[] => {
      const pool = [...items];
      return Array.from({ length: Math.min(count, pool.length) }, () => pool.splice(Math.floor(random() * pool.length), 1)).flat();
    };
    const slotsOf = (kind: PieceKind): string[] => this.filledSlots.filter((id) => this.slotById.get(id)?.kind === kind);
    for (const girderId of pick(slotsOf('girder'), damage.girders)) this.washAway(girderId);
    for (const plankId of pick(slotsOf('plank'), damage.planks)) this.washAway(plankId);
    const bolted = [...this.joints.values()].filter((joint) => joint.look === 'bolted');
    pick(bolted, damage.bolts).forEach((joint, i) => {
      this.joints.set(joint.def.id, { ...freshJoint(joint.def), look: i < damage.seized ? 'seized' : 'loose' });
    });
  }

  /** Retire une pièce et tout ce qui reposait dessus. */
  private washAway(slotId: string): void {
    for (const [id, piece] of [...this.placed]) {
      if (id !== slotId && !this.slotById.get(id)?.requires.includes(slotId)) continue;
      this.placed.delete(id);
      this.removePiece(piece);
    }
    for (const joint of this.jointsOf(slotId)) this.joints.set(joint.def.id, freshJoint(joint.def));
  }

  /** Chaque matin : la rouille progresse et la nature ajoute sa part. Retourne les boulons touchés par la nature. */
  startDay(naturalDefects: number, random: () => number): JointState[] {
    for (const piece of [...this.pieces]) {
      if (piece.mode === 'loose' && !piece.isScattered) this.removePiece(piece);
    }
    const healthy: JointState[] = [];
    for (const joint of this.joints.values()) {
      joint.load = 0;
      joint.isLocked = false;
      if (joint.look === 'broken' && !this.placed.has(joint.def.girderId)) joint.look = 'empty';
      if (joint.rustSeeded) joint.rustLevel++;
      if (joint.look === 'bolted' && !this.isDefective(joint)) healthy.push(joint);
    }
    const touched: JointState[] = [];
    while (touched.length < naturalDefects && healthy.length > 0) {
      const [joint] = healthy.splice(Math.floor(random() * healthy.length), 1);
      if (!joint) break;
      joint.rustLevel = 1;
      joint.rustSeeded = true;
      touched.push(joint);
    }
    return touched;
  }

  /**
   * Charge les attaches sous le véhicule : chaque roue au-dessus d'une travée lui transmet sa part
   * du poids, répartie entre les bouts de poutre par bras de levier. Volontairement géométrique :
   * les forces du solveur sautent à chaque raccord de planche, et un joueur couché sous une roue
   * suffirait à « soulager » le pont. Un pont sain ne cède jamais par malchance.
   */
  applyLoad(vehicle: RAPIER.RigidBody): { broken: JointState[]; stress: number[] } {
    const loads = this.collectLoads(vehicle);
    const stress: number[] = [];
    const broken: JointState[] = [];
    for (const joint of this.joints.values()) {
      if (joint.look === 'empty' || joint.look === 'broken') continue;
      joint.load += ((loads.get(joint.def.id) ?? 0) - joint.load) * STRENGTH.loadSmoothing;
      const ratio = joint.load / this.capacity(joint);
      stress[joint.def.span] = Math.max(stress[joint.def.span] ?? 0, ratio);
      if (ratio > 1) broken.push(joint);
    }
    for (const joint of broken) this.collapseSpan(joint.def.span);
    return { broken, stress };
  }

  /** Bombes sous le véhicule. Souffle tout ce qui n'est pas fixé. */
  detonate(vehicle: RAPIER.RigidBody): JointState[] {
    const { x } = vehicle.translation();
    const detonated = [...this.joints.values()].filter(
      (joint) => joint.bomb && joint.look === 'bolted' && Math.abs(joint.def.position.x - x) < BOMB_RANGE,
    );
    for (const joint of detonated) {
      this.collapseSpan(joint.def.span);
      const mass = vehicle.mass();
      // Le convoi roule sur des rails invisibles ; une bombe l'en sort.
      vehicle.setEnabledTranslations(true, true, true, true);
      vehicle.setEnabledRotations(true, true, true, true);
      vehicle.applyImpulse({ x: 0, y: mass * 2.5, z: -joint.def.side * mass * 2 }, true);
      vehicle.applyTorqueImpulse({ x: -joint.def.side * mass * 3, y: 0, z: mass * 2 }, true);
    }
    return detonated;
  }

  /** Casse en deux les pièces qui viennent de prendre un gros choc. Retourne les points d'impact. */
  shatterOnImpact(): Vec3[] {
    const impacts: Vec3[] = [];
    for (const piece of [...this.pieces]) {
      if (piece.mode !== 'loose') continue;
      const velocity = { ...piece.body.linvel() };
      const before = piece.previousVelocity;
      piece.previousVelocity = velocity;
      const deltaV = Math.hypot(velocity.x - before.x, velocity.y - before.y, velocity.z - before.z);
      if (deltaV < SHATTER_DELTA_V || piece.isFragment || this.pieces.size >= MAX_PIECES) continue;
      impacts.push({ ...piece.body.translation() });
      this.splitInHalf(piece);
    }
    return impacts;
  }

  private jointsOf(girderId: string): JointState[] {
    return [...this.joints.values()].filter((joint) => joint.def.girderId === girderId);
  }

  private collectLoads(vehicle: RAPIER.RigidBody): Map<string, number> {
    const loads = new Map<string, number>();
    const wheels = Array.from({ length: vehicle.numColliders() }, (_, i) => vehicle.collider(i)).filter(
      (collider) => collider.shapeType() === RAPIER.ShapeType.Ball,
    );
    const share = (vehicle.mass() * -PHYSICS.gravity) / wheels.length;
    for (const wheel of wheels) {
      const { x, y, z } = wheel.translation();
      if (Math.abs(y) > MAX_WHEEL_HEIGHT) continue;
      const girder = this.level.slots.find((slot) => slot.kind === 'girder' && Math.abs(x - slot.center.x) <= slot.size.x / 2);
      if (!girder) continue;
      const right = clampUnit((x - girder.center.x) / girder.size.x + 0.5);
      const front = clampUnit((z + GIRDER_Z) / (GIRDER_Z * 2));
      for (const joint of this.joints.values()) {
        if (joint.def.span !== girder.span) continue;
        const alongShare = joint.def.end === 1 ? right : 1 - right;
        const acrossShare = joint.def.side === 1 ? front : 1 - front;
        loads.set(joint.def.id, (loads.get(joint.def.id) ?? 0) + share * alongShare * acrossShare);
      }
    }
    return loads;
  }

  /** Une attache lâche, la travée se tord et suit : la rupture est toujours franche et lisible. */
  private collapseSpan(span: number): void {
    for (const joint of this.joints.values()) if (joint.def.span === span) this.breakJoint(joint);
  }

  private breakJoint(joint: JointState): void {
    if (joint.look === 'broken' || joint.look === 'empty') return;
    joint.look = 'broken';
    const { girderId } = joint.def;
    const girder = this.placed.get(girderId);
    if (!girder) return;
    // Tout ce qui reposait sur la poutre part avec elle.
    for (const [slotId, piece] of [...this.placed]) {
      if (slotId !== girderId && !this.slotById.get(slotId)?.requires.includes(girderId)) continue;
      this.placed.delete(slotId);
      piece.release();
    }
    // Une poutre sur deux reste pendue par un bout au lieu de simplement disparaître.
    if (joint.def.side !== 1) return;
    const hinge = this.level.joints.find((other) => other.girderId === girderId && other.end !== joint.def.end);
    if (!hinge) return;
    const { x, y, z } = girder.body.translation();
    const local = { x: hinge.position.x - x, y: hinge.position.y - y, z: hinge.position.z - z };
    this.world.createImpulseJoint(RAPIER.JointData.spherical(hinge.position, local), this.anchor, girder.body, true);
  }

  private splitInHalf(piece: Piece): void {
    const alongX = piece.size.x >= piece.size.z;
    const { x, y, z } = piece.body.translation();
    const rotation = piece.body.rotation();
    const size = alongX ? { ...piece.size, x: piece.size.x / 2 } : { ...piece.size, z: piece.size.z / 2 };
    const axis = rotateVector(alongX ? { x: size.x / 2, y: 0, z: 0 } : { x: 0, y: 0, z: size.z / 2 }, rotation);
    for (const direction of [-1, 1]) {
      const position = { x: x + axis.x * direction, y: y + axis.y * direction, z: z + axis.z * direction };
      const half = new Piece(this.world, piece.item, position, size, true);
      half.body.setRotation(rotation, true);
      half.body.setLinvel(piece.body.velocityAtPoint(position), true);
      half.body.setAngvel({ x: direction * 1.5, y: 0, z: direction * 2 }, true);
      half.previousVelocity = { ...half.body.linvel() };
      this.pieces.add(half);
    }
    this.removePiece(piece);
  }
}

function rotateVector(v: Vec3, q: RAPIER.Rotation): Vec3 {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + q.y * tz - q.z * ty,
    y: v.y + q.w * ty + q.z * tx - q.x * tz,
    z: v.z + q.w * tz + q.x * ty - q.y * tx,
  };
}
