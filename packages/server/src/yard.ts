import RAPIER from '@dimforge/rapier3d-compat';
import {
  BUCKET_DOSES,
  CANNON_FLIGHT_SECONDS,
  CHOP,
  CRANE,
  DECKS_PER_LOG,
  ITEMS,
  LITTER,
  PHYSICS,
  SAW_SECONDS,
  SHORT_PIECES,
  SOAP,
  TREE_REGROW_SECONDS,
  distance2d,
} from '@pont/shared';
import type { FxKind, ItemId, Level, SlotDef, Vec3 } from '@pont/shared';
import type { Bridge } from './bridge';
import type { Person } from './person';
import { TREE_GROUP } from './piece';
import { addFixedBox } from './scenery';
import type { Piece } from './piece';

const TREE_RADIUS = 0.4;
const TREE_HEIGHT = 5;
const FALLING_LOG_SECONDS = 2.2;
const SCATTER_CHECK_SECONDS = 3;
/** Demi-largeur de route à garder libre pour le convoi, objets encombrants compris. */
const ROAD_CLEARANCE = 4;
const DT = 1 / PHYSICS.tickRate;

interface Tree {
  position: { x: number; z: number };
  body: RAPIER.RigidBody | null;
  progress: number;
  regrowSeconds: number;
}

export interface YardEvents {
  fx(kind: FxKind, position: Vec3): void;
  /** Pièces, stocks ou arbres ont changé. */
  changed(): void;
}

/** D'où viennent les matériaux : tas, forêt, scie, canon, bétonnière, objets perdus sur la berge. */
export class Yard {
  readonly trees: Tree[];
  readonly puddles: Array<{ x: number; z: number; secondsLeft: number }> = [];
  private readonly stock = new Map<ItemId, number>();
  private readonly shots: Array<{ slot: SlotDef; secondsLeft: number }> = [];
  private readonly fallingLogs: Array<{ piece: Piece; secondsLeft: number }> = [];
  /** Avancée du bloc suspendu à la grue, de 0 à 1. */
  craneProgress = 0;
  private hasTrusses = false;
  private sawSeconds = 0;
  private scatterSeconds = 0;
  private badPieces = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly level: Level,
    private readonly bridge: Bridge,
    private readonly random: () => number,
    private readonly events: YardEvents,
  ) {
    for (const { item, stock } of level.piles) if (stock !== null) this.stock.set(item, stock);
    this.trees = level.trees.map((position) => ({ position, body: this.plantTree(position), progress: 0, regrowSeconds: 0 }));
    this.refillScatter();
  }

  // --- Lecture -------------------------------------------------------------------

  get stockState(): Partial<Record<ItemId, number>> {
    return Object.fromEntries(this.stock);
  }

  get cutTrees(): number[] {
    return this.trees.flatMap((tree, i) => (tree.body ? [] : [i]));
  }

  get isSawing(): boolean {
    return this.sawSeconds > 0;
  }

  isInStock(item: ItemId): boolean {
    return (this.stock.get(item) ?? Infinity) > 0;
  }

  /** Prochain câble à tirer, null si rien n'est prêt à le recevoir. */
  get nextCable(): SlotDef | null {
    const inFlight = new Set(this.shots.map((shot) => shot.slot.id));
    return (
      this.level.slots.find((slot) => slot.item === 'cable' && !inFlight.has(slot.id) && this.bridge.isAvailable(slot)) ??
      null
    );
  }

  /** Prochain bloc à gruter, null s'il n'y en a plus. */
  get nextLift(): SlotDef | null {
    return this.level.slots.find((slot) => slot.item === 'container' && this.bridge.isAvailable(slot)) ?? null;
  }

  // --- Actions ---------------------------------------------------------------------

  /** Prend une pièce sur un tas. À appeler seulement si `isInStock`. */
  take(item: ItemId, near: Vec3): Piece {
    const left = this.stock.get(item);
    if (left !== undefined) this.stock.set(item, left - 1);
    const piece = this.bridge.createPiece(item, { ...near, y: 1.5 });
    if (this.badPieces > 0) {
      this.badPieces--;
      piece.isShort = true;
    } else {
      piece.isShort = this.random() < SHORT_PIECES.naturalChance;
    }
    return piece;
  }

  spoilNextPieces(): void {
    this.badPieces += SHORT_PIECES.badBatch;
  }

  fillBucket(near: Vec3): Piece {
    const bucket = this.bridge.createPiece('bucket', { ...near, y: 1.5 });
    bucket.doses = BUCKET_DOSES;
    this.events.fx('fill', near);
    return bucket;
  }

  spillSoap({ x, z }: Vec3): void {
    this.puddles.push({ x, z, secondsLeft: SOAP.seconds });
  }

  /** Le tronc disparaît dans la scie ; les planches sortent un peu plus tard. */
  feedSaw(log: Piece): void {
    this.bridge.removePiece(log);
    this.sawSeconds = SAW_SECONDS;
  }

  fireCable(reel: Piece): void {
    const slot = this.nextCable;
    const cannon = this.level.stations.find((station) => station.kind === 'cannon');
    if (!slot || !cannon) return;
    this.bridge.removePiece(reel);
    this.shots.push({ slot, secondsLeft: CANNON_FLIGHT_SECONDS });
    this.events.fx('cannon', { ...cannon.position, y: 1.2 });
  }

  /** Un pas de hache. Retourne true quand l'arbre tombe. */
  chop(index: number, person: Person, pace: number): boolean {
    const tree = this.trees[index];
    if (!tree?.body) return false;
    tree.progress += DT / (CHOP.seconds * pace);
    if (tree.progress < 1) return false;
    this.fell(tree, person);
    return true;
  }

  /** Un pas de grue. Retourne true quand le bloc est en place. */
  hoist(hasFullCrew: boolean, near: Vec3 | null): boolean {
    const slot = this.nextLift;
    if (!slot) {
      this.craneProgress = 0;
      return false;
    }
    const change = hasFullCrew ? DT / CRANE.seconds : (-DT * CRANE.decay) / CRANE.seconds;
    this.craneProgress = Math.max(0, this.craneProgress + change);
    if (this.craneProgress < 1) return false;
    this.craneProgress = 0;
    this.bridge.place(this.bridge.createPiece('container', slot.center), slot);
    this.events.fx('place', slot.center);
    if (near) this.events.fx('crank', near);
    return true;
  }

  /** Les renforts arrivent : leur tas devient solide en même temps qu'il devient visible. */
  deliverTrusses(): void {
    if (this.hasTrusses) return;
    this.hasTrusses = true;
    for (const { item, position, size } of this.level.piles) {
      if (ITEMS[item].kind === 'truss') addFixedBox(this.world, { ...position, y: size.y / 2 }, size);
    }
  }

  // --- Déroulé ---------------------------------------------------------------------

  startDay(): void {
    // La nuit porte conseil, et fait pousser les arbres.
    for (const tree of this.trees) {
      tree.body ??= this.plantTree(tree.position);
      tree.progress = 0;
    }
    this.puddles.length = 0;
    this.refillScatter();
  }

  /** À appeler après chaque pas de simulation. */
  update(people: readonly Person[]): void {
    this.updateSaw();
    this.updateLitter();
    this.regrowTrees(people);
    for (const shot of [...this.shots]) {
      shot.secondsLeft -= DT;
      if (shot.secondsLeft > 0) continue;
      this.shots.splice(this.shots.indexOf(shot), 1);
      this.bridge.place(this.bridge.createPiece('cable', shot.slot.center), shot.slot);
      this.events.fx('place', shot.slot.center);
      this.events.changed();
    }
    for (const log of [...this.fallingLogs]) {
      log.secondsLeft -= DT;
      // Ramassé, scié ou emporté : il n'écrasera plus personne.
      const isGone = !this.bridge.pieces.has(log.piece) || log.piece.mode !== 'loose';
      if (log.secondsLeft <= 0 || isGone) this.fallingLogs.splice(this.fallingLogs.indexOf(log), 1);
      else this.squash(log.piece, people);
    }
    for (const puddle of [...this.puddles]) {
      puddle.secondsLeft -= DT;
      if (puddle.secondsLeft > 0) continue;
      this.puddles.splice(this.puddles.indexOf(puddle), 1);
      this.events.changed();
    }
    this.scatterSeconds += DT;
    if (this.scatterSeconds > SCATTER_CHECK_SECONDS) {
      this.scatterSeconds = 0;
      if (this.refillScatter()) this.events.changed();
    }
  }

  /** Les pièces oubliées clignotent, puis disparaissent. */
  private updateLitter(): void {
    let changed = false;
    for (const piece of [...this.bridge.pieces]) {
      if (piece.mode !== 'loose' || piece.isScattered) continue;
      piece.idleSeconds += DT;
      const position = { ...piece.body.translation() };
      const limit =
        position.y < LITTER.sunkBelowY ? LITTER.sunkSeconds : piece.isFragment ? LITTER.fragmentSeconds : LITTER.pieceSeconds;
      if (piece.idleSeconds > limit) {
        this.bridge.removePiece(piece);
        this.events.fx('poof', position);
        changed = true;
      } else if (!piece.isExpiring && piece.idleSeconds > limit - LITTER.warningSeconds) {
        piece.isExpiring = true;
        changed = true;
      }
    }
    if (changed) this.events.changed();
  }

  /** Dégage la route avant le passage du convoi. */
  clearRoad(): void {
    for (const piece of [...this.bridge.pieces]) {
      const { z } = piece.body.translation();
      if (piece.mode !== 'loose' || (piece.isScattered && Math.abs(z) > ROAD_CLEARANCE)) continue;
      this.events.fx('poof', { ...piece.body.translation() });
      this.bridge.removePiece(piece);
    }
  }

  private regrowTrees(people: readonly Person[]): void {
    for (const tree of this.trees) {
      if (tree.body) continue;
      tree.regrowSeconds -= DT;
      // Jamais sous les pieds de quelqu'un.
      if (tree.regrowSeconds > 0 || people.some((person) => distance2d(person.position, tree.position) < 1.5)) continue;
      tree.body = this.plantTree(tree.position);
      tree.progress = 0;
      this.events.changed();
    }
  }

  private updateSaw(): void {
    if (this.sawSeconds <= 0) return;
    const saw = this.level.stations.find((station) => station.kind === 'saw');
    const before = this.sawSeconds;
    this.sawSeconds -= DT;
    if (!saw) return;
    if (Math.floor(before * 3) !== Math.floor(this.sawSeconds * 3)) this.events.fx('saw', { ...saw.position, y: 1.1 });
    if (this.sawSeconds > 0) return;
    this.stock.set('sawnDeck', (this.stock.get('sawnDeck') ?? 0) + DECKS_PER_LOG);
    this.events.fx('place', saw.position);
    this.events.changed();
  }

  private plantTree({ x, z }: { x: number; z: number }): RAPIER.RigidBody {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, TREE_HEIGHT / 2, z));
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(TREE_HEIGHT / 2, TREE_RADIUS).setCollisionGroups((TREE_GROUP << 16) | 0xffff),
      body,
    );
    return body;
  }

  /** L'arbre bascule à l'opposé du bûcheron. En théorie, il a prévenu tout le monde. */
  private fell(tree: Tree, person: Person): void {
    if (tree.body) this.world.removeRigidBody(tree.body);
    tree.body = null;
    tree.regrowSeconds = TREE_REGROW_SECONDS;
    const { x, z } = tree.position;
    const length = this.level.itemSizes.log?.x ?? 6;
    const log = this.bridge.createPiece('log', { x, y: length / 2 + 0.1, z });
    const distance = Math.max(0.1, distance2d(person.position, tree.position));
    let dx = (x - person.position.x) / distance;
    let dz = (z - person.position.z) / distance;
    // Jamais hors du chantier ni dans le ravin : quitte à tomber du mauvais côté du bûcheron.
    if (Math.abs(z + dz * length) > this.level.area.halfDepth) dz = -dz;
    if (x + dx * length > this.level.gorge.left) dx = -dx;
    // Tronc debout (son axe long à la verticale), puis une pichenette dans la bonne direction.
    log.body.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }, true);
    log.body.setAngvel({ x: dz * 0.9, y: 0, z: -dx * 0.9 }, true);
    log.previousVelocity = { ...log.body.linvel() };
    this.fallingLogs.push({ piece: log, secondsLeft: FALLING_LOG_SECONDS });
    this.events.fx('timber', { x, y: 3, z });
    this.events.changed();
  }

  private squash(log: Piece, people: readonly Person[]): void {
    const { x, y, z } = log.body.translation();
    const q = log.body.rotation();
    // Axe long du tronc dans le repère du monde.
    const axis = {
      x: 1 - 2 * (q.y * q.y + q.z * q.z),
      y: 2 * (q.x * q.y + q.w * q.z),
      z: 2 * (q.x * q.z - q.w * q.y),
    };
    for (const person of people) {
      if (person.isAnchored || person.stunSeconds > 0) continue;
      const p = person.position;
      const along = (p.x - x) * axis.x + (p.y - y) * axis.y + (p.z - z) * axis.z;
      if (Math.abs(along) > log.size.x / 2) continue;
      const gap = Math.hypot(p.x - x - axis.x * along, p.y - y - axis.y * along, p.z - z - axis.z * along);
      const velocity = log.body.velocityAtPoint(p);
      if (gap > 0.95 || velocity.y > -1.5) continue;
      person.launch({ x: (this.random() - 0.5) * 8, y: 5, z: (this.random() - 0.5) * 8 }, 1);
      this.events.fx('crash', p);
    }
  }

  /** La Récup : chaque trou du plancher doit avoir son objet sur la berge. Retourne true s'il en a fallu un nouveau. */
  private refillScatter(): boolean {
    const { scatter, slots } = this.level;
    if (scatter.length === 0) return false;
    const pieces = [...this.bridge.pieces].filter(
      (piece) => !piece.isFragment && piece.mode !== 'placed' && piece.body.translation().y > -1,
    );
    const filled = new Set(this.bridge.filledSlots);
    const missing = slots.filter((slot) => slot.kind === 'plank' && !filled.has(slot.id)).map((slot) => slot.item);
    let changed = false;
    for (const piece of pieces) {
      const index = missing.indexOf(piece.item);
      if (index !== -1) missing.splice(index, 1);
    }
    const free = scatter.filter((spot) => pieces.every((piece) => distance2d(piece.body.translation(), spot) > 3));
    for (const item of missing) {
      const [spot] = free.splice(Math.floor(this.random() * free.length), 1);
      if (!spot) break;
      const piece = this.bridge.createPiece(item, { ...spot, y: 0.6 });
      piece.isScattered = true;
      const angle = this.random() * 0.8 - 0.4;
      piece.body.setRotation({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) }, true);
      changed = true;
    }
    return changed;
  }
}
