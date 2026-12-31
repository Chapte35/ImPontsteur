import RAPIER from '@dimforge/rapier3d-compat';
import { CARRY, DROWNING, GORGE, IDLE_INTENT, ITEMS, JOB_POWERS, MONDAY, PHYSICS, PLAYER, SPAWNS, emptyCareerStats } from '@pont/shared';
import type { Career, PersonInfo, PlayerIntent, PerkId, Pose, SabotageId, Vec3 } from '@pont/shared';
import type { Piece } from './piece';

export type WorkKind = 'bolt' | 'sabotage' | 'inspect' | 'unbolt' | 'crank' | 'chop' | 'rescue';

export interface Work {
  kind: WorkKind;
  /** Attache ou treuil visé. */
  targetId: string;
  /** Geste à deux, et personne en face : ça n'avance pas. */
  needsPartner: boolean;
  elapsed: number;
  duration: number;
}

export interface Stats {
  placed: number;
  bolted: number;
  inspected: number;
  falls: number;
  rides: number;
  rescues: number;
  gulls: number;
  secrets: number;
  votesRight: number;
  votesWrong: number;
}

export const emptyStats = (): Stats => ({ placed: 0, bolted: 0, inspected: 0, falls: 0, rides: 0, rescues: 0, gulls: 0, secrets: 0, votesRight: 0, votesWrong: 0 });

/** Ce que les règles du lundi matin changent au corps des gens. */
export interface Footing {
  /** Part de l'adhérence normale, 1 d'ordinaire. */
  grip: number;
  isBouncy: boolean;
  /** Facteur de vitesse avec une pièce dans les bras. */
  carry: number;
}

export const NORMAL_FOOTING: Footing = { grip: 1, isBouncy: false, carry: 1 };
const MAX_BOUNCE = 9;

const CAPSULE_HALF_TOTAL = PLAYER.halfHeight + PLAYER.radius;
const CARRY_HEIGHT = 1.2;
const SHOULDER = { side: 0.55, height: 0.75 };
const TURN_SPEED = 0.18;
const EMOTE_SECONDS = 1.7;
/** Amplitude du cou. Au-delà, à l'arrêt, c'est tout le corps qui pivote. */
const HEAD = { maxYaw: 1.2, maxPitch: 0.6 };
const FALLING_SPEED = -7;
const WATERLINE = GORGE.waterY + 0.35;
const MOON_GRAVITY = 0.45;

const STANCE_POSES: Record<NonNullable<Person['stance']>, Pose> = { duel: 'duel', cannon: 'air', crane: 'idle', hang: 'hang' };

const clamp = (value: number, limit: number): number => Math.max(-limit, Math.min(limit, value));

/** Un ouvrier, humain ou PNJ : corps physique bousculable, mains, et mémoire de la partie. */
export class Person {
  intent: PlayerIntent = IDLE_INTENT;
  body!: RAPIER.RigidBody;
  collider!: RAPIER.Collider;
  piece: Piece | null = null;
  work: Work | null = null;
  /** Vrai tant que la touche d'une action terminée n'a pas été relâchée. */
  mustRelease = false;
  isImpostor = false;
  money = 0;
  tool: SabotageId | null = null;
  inspectionsLeft = 0;
  /** Assis et inébranlable : les zadistes ont de l'entraînement. */
  isAnchored = false;
  celebrating = false;
  /** Place occupée sur le convoi, null à pied. */
  seat: number | null = null;
  abilityCooldown = 0;
  boostSeconds = 0;
  /** Projeté : le joueur ne contrôle plus sa trajectoire. */
  stunSeconds = 0;
  /** Secondes à barboter avant de regagner la berge. */
  swimSeconds = 0;
  soakedSeconds = 0;
  fallsToday = 0;
  highFiveCooldown = 0;
  /** Installé quelque part, au camp ou dans la grue. */
  stance: 'duel' | 'cannon' | 'crane' | 'hang' | null = null;
  anchorPoint: Vec3 | null = null;
  drinks = 0;
  soberIn = 0;
  sipSeconds = 0;
  highSeconds = 0;
  /** Réapparaît au camp de base plutôt qu'au pied du pont. */
  isInLobby = true;
  private emoteSeconds = 0;
  stats: Stats = emptyStats();
  career: Career = { stats: emptyCareerStats(), hat: 'job' };
  /** Déjà mis à pied dans cette partie : la trahison n'était pas parfaite. */
  wasSuspended = false;
  hasInsurance = false;
  voteWeight = 1;
  /** Primes gagnées, pour les afficher. */
  perks: PerkId[] = [];
  /** Primes gagnées le soir, à toucher demain. */
  morningPerks: PerkId[] = [];
  gift: SabotageId | null = null;
  hasPhotographed = false;
  /** Dernier à l'avoir bousculé, et depuis combien de temps. */
  shovedBy: { person: Person; seconds: number } | null = null;
  private footing: Footing = NORMAL_FOOTING;
  private lastFall = 0;
  private previousIntent: PlayerIntent = IDLE_INTENT;
  private yaw = Math.PI / 2;
  private grounded = true;

  constructor(
    readonly info: PersonInfo,
    private readonly slot: number,
  ) {}

  get position(): Vec3 {
    return this.body.translation();
  }

  get facing(): { yaw: number; x: number; z: number } {
    return { yaw: this.yaw, x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
  }

  get isGrounded(): boolean {
    return this.grounded;
  }

  get isEmoting(): boolean {
    return this.emoteSeconds > 0;
  }

  get pose(): Pose {
    if (this.swimSeconds > 0) return 'swim';
    if (this.stance) return STANCE_POSES[this.stance];
    if (this.isAnchored || this.seat !== null) return this.celebrating ? 'cheer' : 'sit';
    if (this.work?.kind === 'inspect' || this.work?.kind === 'chop') return this.work.kind;
    if (this.work) return 'hammer';
    const { x, z } = this.body.linvel();
    const isMoving = Math.hypot(x, z) > 0.6 && Math.hypot(this.intent.moveX, this.intent.moveZ) > 0.1;
    if (this.piece) return isMoving ? 'carryRun' : 'carry';
    if (this.stunSeconds > 0 || (!this.grounded && this.body.linvel().y < FALLING_SPEED)) return 'flail';
    if (!this.grounded) return 'air';
    if (this.sipSeconds > 0) return 'drink';
    if (isMoving) return 'run';
    return this.celebrating || this.emoteSeconds > 0 ? 'cheer' : 'idle';
  }

  /** Tête par rapport au corps : [lacet, tangage]. C'est ce qui dit aux autres où l'on regarde. */
  get headTurn(): [number, number] {
    const { look } = this.intent;
    if (!look) return [0, 0];
    return [clamp(this.angleTo(look.yaw), HEAD.maxYaw), clamp(look.pitch, HEAD.maxPitch)];
  }

  /** Lance une petite danse. Retourne false si la précédente n'est pas finie. */
  emote(): boolean {
    if (this.emoteSeconds > 0) return false;
    this.emoteSeconds = EMOTE_SECONDS;
    return true;
  }

  /** Vrai uniquement au pas où la touche vient d'être enfoncée. */
  justPressed(key: 'use' | 'drop' | 'jump' | 'ability' | 'emote' | 'sabotage'): boolean {
    return this.intent[key] && !this.previousIntent[key];
  }

  endStep(): void {
    this.previousIntent = this.intent;
    if (!this.intent.use && !this.intent.inspect && !this.intent.sabotage) this.mustRelease = false;
  }

  spawn(world: RAPIER.World, at: Vec3 = this.spawnPoint()): void {
    const description = this.isAnchored ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic();
    this.body = world.createRigidBody(
      description.setTranslation(at.x, at.y, at.z).lockRotations().setCanSleep(false).setCcdEnabled(true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.capsule(PLAYER.halfHeight, PLAYER.radius)
        .setMass(PLAYER.mass)
        .setFriction(0)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),
      this.body,
    );
    this.collider = this.body.collider(0);
    this.piece = null;
    this.work = null;
    this.seat = null;
  }

  hasFallen(): boolean {
    return this.swimSeconds <= 0 && this.position.y < PLAYER.respawnBelowY;
  }

  respawn(): void {
    this.stats.falls++;
    this.work = null;
    this.stunSeconds = 0;
    this.body.setTranslation(this.spawnPoint(), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  /** À l'eau. `seconds` avant de retrouver la berge tout seul. */
  startSwimming(seconds: number): void {
    this.swimSeconds = seconds;
    this.fallsToday++;
    this.work = null;
    this.stunSeconds = 0;
  }

  /** Retour sur la berge, plus ou moins trempé. */
  leaveWater(soakedSeconds: number): void {
    this.swimSeconds = 0;
    this.soakedSeconds = soakedSeconds;
    this.respawn();
  }

  /** Oublie tout ce qui s'est passé au camp ou la veille. */
  recover(): void {
    this.swimSeconds = this.soakedSeconds = this.fallsToday = this.highFiveCooldown = 0;
    this.drinks = this.sipSeconds = this.highSeconds = 0;
    this.stance = this.anchorPoint = this.info.held = null;
  }

  /** À appeler avant chaque pas de simulation. */
  move(world: RAPIER.World, wind: number, footing: Footing = NORMAL_FOOTING): void {
    if (this.isAnchored || this.seat !== null) return;
    this.footing = footing;
    if (this.shovedBy && (this.shovedBy.seconds -= 1 / PHYSICS.tickRate) <= 0) this.shovedBy = null;
    this.grounded = this.checkGrounded(world);
    this.soakedSeconds = Math.max(0, this.soakedSeconds - 1 / PHYSICS.tickRate);
    this.highFiveCooldown = Math.max(0, this.highFiveCooldown - 1 / PHYSICS.tickRate);
    if (footing.isBouncy) this.bounce();
    this.body.setGravityScale(this.highSeconds > 0 ? MOON_GRAVITY : 1, true);
    if (this.swimSeconds > 0) {
      this.body.setLinvel({ x: 0, y: (WATERLINE - this.position.y) * 4, z: Math.sin(this.swimSeconds * 0.8) * 0.7 }, true);
      return;
    }
    if (this.anchorPoint) {
      this.body.setTranslation(this.anchorPoint, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }
    this.emoteSeconds = Math.max(0, this.emoteSeconds - 1 / PHYSICS.tickRate);
    this.boostSeconds = Math.max(0, this.boostSeconds - 1 / PHYSICS.tickRate);
    if (this.stunSeconds > 0) {
      this.stunSeconds -= 1 / PHYSICS.tickRate;
      return;
    }
    const { jump, look } = this.intent;
    const { moveX, moveZ } = this.staggered();
    if (Math.hypot(moveX, moveZ) > 0.1 && !this.work) this.turnTowards(Math.atan2(moveX, moveZ));
    else if (look && !this.work && !this.piece && Math.abs(this.angleTo(look.yaw)) > HEAD.maxYaw) this.turnTowards(look.yaw);
    // On bricole à l'arrêt : c'est ce qui rend un saboteur repérable.
    const speed = this.work ? 0 : PLAYER.speed * this.carrySpeed() * (this.boostSeconds > 0 ? JOB_POWERS.rallySpeed : 1) * (this.soakedSeconds > 0 ? DROWNING.soakedSpeed : 1);
    const pull = this.partnerPull();
    const velocity = this.body.linvel();
    const changeX = moveX * speed + pull.x - velocity.x;
    const changeZ = moveZ * speed + pull.z + (this.work ? 0 : wind) - velocity.z;
    const scale = Math.min(1, (PLAYER.acceleration * (this.info.job === 'stuntman' ? 1 : footing.grip)) / PHYSICS.tickRate / Math.max(1e-6, Math.hypot(changeX, changeZ)));
    const jumps = jump && !this.work && this.grounded;
    const jumpSpeed = this.piece ? PLAYER.loadedJumpSpeed : PLAYER.jumpSpeed;
    this.body.setLinvel(
      { x: velocity.x + changeX * scale, y: jumps ? jumpSpeed : velocity.y, z: velocity.z + changeZ * scale },
      true,
    );
  }

  /** Sol en mousse : on repart presque aussi vite qu'on est arrivé. */
  private bounce(): void {
    const { x, y, z } = this.body.linvel();
    const hasLanded = this.grounded && this.lastFall < -MONDAY.minBounceSpeed && y > this.lastFall * 0.5;
    if (hasLanded) this.body.setLinvel({ x, y: Math.min(MAX_BOUNCE, -this.lastFall * MONDAY.bounce), z }, true);
    this.lastFall = hasLanded ? 0 : y;
  }

  /** Place la pièce portée : au-dessus de la tête, ou tendue entre deux porteurs. */
  updateCarriedPiece(partner: Person | null): void {
    if (!this.piece) return;
    const { x, y, z } = this.position;
    let direction = { x: this.facing.x, z: this.facing.z };
    // Seul, on porte sur l'épaule droite : au-dessus de la tête, la pièce cacherait le joueur.
    let center = {
      x: x - this.facing.z * SHOULDER.side,
      y: y + SHOULDER.height,
      z: z + this.facing.x * SHOULDER.side,
    };
    if (partner) {
      const other = partner.position;
      const length = Math.max(0.01, Math.hypot(other.x - x, other.z - z));
      direction = { x: (other.x - x) / length, z: (other.z - z) / length };
      center = { x: (x + other.x) / 2, y: (y + other.y) / 2 + CARRY_HEIGHT, z: (z + other.z) / 2 };
    }
    // La longueur de la pièce suit la marche, qu'elle soit longue selon x ou selon z.
    const angle = Math.atan2(direction.x, direction.z) - (this.piece.size.z > this.piece.size.x ? 0 : Math.PI / 2);
    this.piece.body.setNextKinematicTranslation(center);
    this.piece.body.setNextKinematicRotation({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) });
  }

  /** Renseigné par la partie : l'autre porteur de la même pièce. */
  partner: Person | null = null;

  private carrySpeed(): number {
    const pace = this.info.job === 'stuntman' ? JOB_POWERS.stuntmanSpeed : 1;
    if (!this.piece) return pace;
    if (this.partner) return [this, this.partner].some(({ info }) => info.job === 'bouncer') ? JOB_POWERS.bouncerDuo : CARRY.duoSpeed;
    const { soloSpeed, canShare } = ITEMS[this.piece.item];
    return (this.info.job === 'strongman' && canShare ? JOB_POWERS.strongmanCarry : soloSpeed * pace) * this.footing.carry;
  }

  /** Rappel élastique entre deux porteurs : celui qui traîne se fait tirer, mais jamais pousser dans le vide. */
  private partnerPull(): { x: number; z: number } {
    if (!this.partner) return { x: 0, z: 0 };
    const dx = this.partner.position.x - this.position.x;
    const dz = this.partner.position.z - this.position.z;
    const distance = Math.max(0.01, Math.hypot(dx, dz));
    const strength = Math.max(-0.8, Math.min(3, (distance - CARRY.duoDistance) * 3));
    return { x: (dx / distance) * strength, z: (dz / distance) * strength };
  }

  /** Direction voulue, corrigée par ce qu'il a bu. */
  private staggered(): { moveX: number; moveZ: number } {
    const { moveX, moveZ } = this.intent;
    if (this.drinks === 0) return { moveX, moveZ };
    const drift = Math.sin(this.soberIn * 2.1 + this.slot) * 0.26 * this.drinks;
    const [cos, sin] = [Math.cos(drift), Math.sin(drift)];
    return { moveX: moveX * cos - moveZ * sin, moveZ: moveX * sin + moveZ * cos };
  }

  private turnTowards(target: number): void {
    this.yaw += this.angleTo(target) * TURN_SPEED;
  }

  /** Écart signé entre l'orientation du corps et une direction, entre -π et π. */
  private angleTo(yaw: number): number {
    return Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
  }

  /** Projette la personne ; elle reprend le contrôle après `seconds`. */
  launch(velocity: Vec3, seconds: number): void {
    this.body.setLinvel(velocity, true);
    this.stunSeconds = seconds;
    this.work = null;
  }

  faceTowards(point: Vec3): void {
    this.turnTowards(Math.atan2(point.x - this.position.x, point.z - this.position.z));
  }

  private spawnPoint(): Vec3 {
    const spawn = this.isInLobby ? SPAWNS.lobby : SPAWNS.site;
    // Deux rangées de quatre, pour ne pas empiler tout le monde au même endroit.
    return {
      x: spawn.x - Math.floor(this.slot / 4) * 1.4,
      y: spawn.y,
      z: spawn.z + (this.slot % 4) * 1.3,
    };
  }

  private checkGrounded(world: RAPIER.World): boolean {
    const ray = new RAPIER.Ray(this.position, { x: 0, y: -1, z: 0 });
    return world.castRay(ray, CAPSULE_HALF_TOTAL + 0.15, true, undefined, undefined, undefined, this.body) !== null;
  }
}
