import RAPIER from '@dimforge/rapier3d-compat';
import {
  BIOMES,
  BLUEPRINTS,
  BRIDGE_SIZES,
  CHOP,
  CRANE,
  DRAWBRIDGE,
  DROWNING,
  EVENTS,
  HIGH_FIVE,
  JOBS,
  JOB_POWERS,
  MATCH,
  NETWORK,
  PHYSICS,
  SABOTAGES,
  SLOW_MOTION,
  SOAP,
  VEHICLES,
  WALLET,
  WINCH,
  WORK,
  bridgeSizeFor,
  describeJoint,
  distance2d,
  getJob,
  getLevel,
  getVehicle,
} from '@pont/shared';
import type {
  BiomeId,
  BlueprintId,
  BridgeSize,
  EntityInfo,
  EntityTransform,
  FxKind,
  GameState,
  JobId,
  JobStats,
  Level,
  LogEntry,
  MatchResult,
  Phase,
  PlayerIntent,
  Pose,
  PracticeRole,
  PrivateState,
  SabotageId,
  SizeChoice,
  StationDef,
  Vec3,
  VehicleId,
  VehicleSpec,
} from '@pont/shared';
import { BotBrain } from './bot';
import type { BotWorld } from './bot';
import { Bridge } from './bridge';
import type { JointState } from './bridge';
import { CampLife } from './camp-life';
import { Drawbridge } from './drawbridge';
import { emptyJobStats } from './job-stats';
import { sweepRoad } from './convoy-path';
import { NO_TARGETS, describeMachine, describeUse, findTargets, nearest, nearestBolted, stationNear, targetIdOf } from './interactions';
import type { Surroundings, UseTarget } from './interactions';
import { createReport } from './match-report';
import { NpcCrew } from './npc';
import { Person } from './person';
import type { WorkKind } from './person';
import type { Piece } from './piece';
import { Riders } from './riders';
import { Playground } from './playground';
import { Piers, buildDecor, buildTerrain } from './scenery';
import type { DecorBody } from './scenery';
import { Vehicle } from './vehicle';
import { Yard } from './yard';

/** Ce que le jeu a besoin de dire au monde extérieur. Le réseau l'implémente, les tests aussi. */
export interface GameEvents {
  stateChanged(state: GameState): void;
  entitiesChanged(entities: EntityInfo[]): void;
  privateChanged(playerId: string, state: PrivateState): void;
  fx(kind: FxKind, position: Vec3): void;
  announce(title: string, text: string): void;
  /** Message destiné à un seul joueur. */
  notice(playerId: string, text: string): void;
  /** Métiers des humains au lancement d'une partie, puis ceux des vainqueurs. */
  jobsPicked?(jobs: JobId[]): void;
  jobsWon?(jobs: JobId[]): void;
}

const BOT_NAMES = ['Gwenaël', 'Maëlle', 'Yann', 'Soizic', 'Erwan', 'Nolwenn', 'Loïc'];
const PRACTICE_ROLES: readonly PracticeRole[] = ['random', 'impostor', 'builder'];
const SIZE_CHOICES: readonly SizeChoice[] = ['auto', 'short', 'medium', 'long'];
const CRANK_SOUND_TICKS = 24;

const WORK_LABELS: Record<WorkKind, string> = {
  bolt: 'Fixation',
  sabotage: 'Sabotage',
  inspect: 'Inspection',
  unbolt: '',
  crank: 'Treuil',
  chop: 'Bûcheronnage',
  rescue: 'Sauvetage',
};

const inspectionsFor = (person: Person): number =>
  person.info.job === 'inspector' ? JOB_POWERS.inspectorInspections : WORK.inspectionsPerDay;

const COLORS = ['#f5c400', '#e4572e', '#2e86ab', '#6bab5a', '#9b5de5', '#f78fb3', '#f4f1e8', '#3fc1c9'];
const PRIVATE_EVERY_TICKS = 5;
const LEAK_EVERY_SECONDS = 1.1;
const AFTER_TEST_SECONDS = 3.5;
const DT = 1 / PHYSICS.tickRate;

const round = (value: number): number => Math.round(value * 1000) / 1000;

const MORNING_NEWS: Record<number, string> = {
  2: 'L’orage a emporté un bout du plancher, et une fixation rouille quelque part. Les renforts sont livrés !',
  3: 'La crue a emporté une travée. Sans renforts partout, c’est la baignade.',
};

type ChanceEvent = 'wind' | 'activists' | 'cancelled';

export class Game {
  private readonly players = new Map<string, Person>();
  private readonly lastPrivate = new Map<string, string>();
  private world!: RAPIER.World;
  private readonly bots = new Map<string, BotBrain>();
  /** Qui a bricolé chaque attache en dernier : visible de tous, donc utilisable par les bots pour voter. */
  private readonly lastWorkers = new Map<string, string>();
  private suspects: string[] = [];
  private readonly claims = new Set<string>();
  private practiceRole: PracticeRole = 'random';
  private biome: BiomeId = 'meadow';
  private level!: Level;
  private piers!: Piers;
  private decor: DecorBody[] = [];
  private yard!: Yard;
  private playground!: Playground;
  private goals = 0;
  private isClockMoved = false;
  private riders: Riders | null = null;
  private bridge!: Bridge;
  private npcs!: NpcCrew;
  private vehicle: Vehicle | null = null;
  private drawbridge: Drawbridge | null = null;
  private campLife!: CampLife;
  private convoys: VehicleId[] = [];
  private leakSeconds = 0;
  /** Remplacé par le serveur quand un fichier de statistiques existe. */
  jobStats: JobStats = emptyJobStats();
  private phase: Phase = 'lobby';
  private day = 1;
  private timeLeft: number | null = null;
  private crossings: boolean[] = [];
  private log: LogEntry[] = [];
  private debrief: string | null = null;
  private result: MatchResult | null = null;
  private votes = new Map<string, string | null>();
  private verdict: { success: boolean; secondsLeft: number } | null = null;
  private stress: number[] = [];
  private slowSeconds = 0;
  private windSeconds = 0;
  private plansHiddenSeconds = 0;
  private chanceEvent: { kind: ChanceEvent; atTimeLeft: number } | null = null;
  private tick = 0;

  constructor(
    private readonly events: GameEvents,
    private readonly random: () => number = Math.random,
    blueprint?: BlueprintId,
    private sizeChoice: SizeChoice = 'auto',
  ) {
    this.biome = this.randomBiome();
    this.resetMatch(blueprint ?? this.randomBlueprint());
  }

  /** À attendre avant d'instancier une partie. */
  static async load(): Promise<void> {
    await RAPIER.init();
  }

  // --- Lecture ---------------------------------------------------------------

  get timeScale(): number {
    return this.slowSeconds > 0 ? SLOW_MOTION.scale : 1;
  }

  get state(): GameState {
    return {
      phase: this.phase,
      blueprint: this.level.blueprint.id,
      biome: this.biome,
      size: this.level.size,
      sizeChoice: this.sizeChoice,
      practiceRole: this.practiceRole,
      day: this.day,
      convoys: this.convoys,
      jobStats: this.jobStats,
      track: this.phase === 'lobby' ? this.campLife.track : 0,
      cannonRecord: this.campLife.record,
      isBoatComing: this.drawbridge?.isBoatComing ?? false,
      people: this.everyone().map((person) => person.info),
      filledSlots: this.bridge.filledSlots,
      joints: this.bridge.looks,
      readyPiers: this.piers.progress.flatMap((_, i) => (this.piers.isReady(i) ? [i] : [])),
      stock: this.yard.stockState,
      cutTrees: this.yard.cutTrees,
      puddles: this.yard.puddles.map(({ x, z }) => ({ x, z })),
      goals: this.goals,
      lockedJoints: this.bridge.lockedJoints,
      crossings: this.crossings,
      plansHidden: this.plansHiddenSeconds > 0,
      voted: [...this.votes.keys()],
      debrief: this.debrief,
      result: this.result,
    };
  }

  get entityInfos(): EntityInfo[] {
    return [...this.allEntities()].map(({ info }) => info);
  }

  get frame(): { transforms: EntityTransform[]; poses: Record<string, Pose>; looks: Record<string, [number, number]>; timeLeft: number | null; stress: number[]; wind: number; piers: number[]; lift: number; crane: number; duel: number | null; cannonPower: number | null } {
    return {
      transforms: [...this.allEntities()].map(({ info, body, yaw }) => {
        const p = body.translation();
        const q = yaw === undefined ? body.rotation() : { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
        return [info.id, round(p.x), round(p.y), round(p.z), round(q.x), round(q.y), round(q.z), round(q.w)];
      }),
      poses: Object.fromEntries(this.everyone().map((person) => [person.info.id, person.pose])),
      looks: Object.fromEntries(
        this.everyone().map((person): [string, [number, number]] => {
          const [yaw, pitch] = person.headTurn;
          return [person.info.id, [round(yaw), round(pitch)]];
        }),
      ),
      timeLeft: this.timeLeft === null ? null : Math.max(0, Math.ceil(this.timeLeft)),
      stress: Array.from({ length: this.level.spanLengths.length }, (_, span) => round(this.stress[span] ?? 0)),
      wind: round(this.wind),
      piers: this.piers.progress.map(round),
      lift: round(this.drawbridge?.lift ?? 0),
      crane: round(this.yard.craneProgress),
      duel: this.campLife.duel === null ? null : round(this.campLife.duel),
      cannonPower: this.campLife.cannonPower === null ? null : round(this.campLife.cannonPower),
    };
  }

  // --- Commandes des joueurs ---------------------------------------------------

  /** Retourne false si la partie est pleine. */
  addPlayer(id: string, name: string, isBot = false): boolean {
    // Un humain passe toujours avant un bot.
    if (this.players.size >= NETWORK.maxPlayers && !isBot && this.phase === 'lobby') this.removeBot();
    if (this.players.size >= NETWORK.maxPlayers) return false;
    const usedColors = new Set([...this.players.values()].map((person) => person.info.color));
    const slot = COLORS.findIndex((color) => !usedColors.has(color));
    const person = new Person(
      {
        id,
        name,
        color: COLORS[slot] ?? '#ffffff',
        job: JOBS[slot % JOBS.length]?.id ?? 'foreman',
        npc: false,
        bot: isBot,
        ready: false,
        suspended: false,
        held: null,
      },
      slot,
    );
    person.inspectionsLeft = inspectionsFor(person);
    person.isInLobby = this.phase === 'lobby';
    person.spawn(this.world);
    this.players.set(id, person);
    if (isBot) this.bots.set(id, new BotBrain(person, this.createBotWorld(person)));
    this.fitBridgeToCrew();
    this.publishAll();
    return true;
  }

  removePlayer(id: string): void {
    const person = this.players.get(id);
    if (!person) return;
    this.dropPiece(person);
    this.campLife.release(person);
    this.world.removeRigidBody(person.body);
    this.players.delete(id);
    this.bots.get(id)?.releaseClaims();
    this.bots.delete(id);
    this.votes.delete(id);
    this.lastPrivate.delete(id);
    // Plus aucun humain : les bots rentrent chez eux et les prochains arrivants repartent de zéro.
    if (!person.info.bot && this.humans.length === 0) {
      for (const botId of [...this.bots.keys()]) this.players.delete(botId);
      this.bots.clear();
      this.biome = this.randomBiome();
      this.resetMatch(this.randomBlueprint());
    }
    this.fitBridgeToCrew();
    this.publishAll();
  }

  setIntent(id: string, intent: PlayerIntent): void {
    const person = this.players.get(id);
    if (person) person.intent = intent;
  }

  /** « Prêt » : lance la partie, avance le test ou relance après le bilan, selon la phase. */
  toggleReady(id: string): void {
    const person = this.players.get(id);
    if (!person) return;
    if (this.phase === 'result') {
      this.biome = this.randomBiome();
      this.resetMatch(this.randomBlueprint());
      this.publishAll();
      return;
    }
    if (this.phase !== 'lobby' && this.phase !== 'build') return;
    person.info.ready = !person.info.ready;
    if (this.humans.every((other) => other.info.ready)) {
      if (this.phase === 'lobby') this.startMatch();
      else this.startTest();
    }
    this.publishState();
  }

  // --- Réglages du salon -------------------------------------------------------

  setJob(id: string, job: JobId): void {
    const person = this.players.get(id);
    if (!person || this.phase !== 'lobby') return;
    person.info.job = job;
    person.inspectionsLeft = inspectionsFor(person);
    this.publishState();
  }

  addBot(): void {
    if (this.phase !== 'lobby') return;
    const used = new Set([...this.players.values()].map((person) => person.info.name));
    const name = BOT_NAMES.find((item) => !used.has(item));
    if (name) this.addPlayer(`bot-${name}`, name, true);
  }

  removeBot(): void {
    const last = [...this.bots.keys()].at(-1);
    if (last && this.phase === 'lobby') this.removePlayer(last);
  }

  nextBlueprint(): void {
    if (this.phase !== 'lobby') return;
    const index = BLUEPRINTS.findIndex((item) => item.id === this.level.blueprint.id);
    this.resetMatch(BLUEPRINTS[(index + 1) % BLUEPRINTS.length]?.id ?? 'steel');
    this.publishAll();
  }

  nextBiome(): void {
    if (this.phase !== 'lobby') return;
    const index = BIOMES.findIndex((item) => item.id === this.biome);
    this.biome = BIOMES[(index + 1) % BIOMES.length]?.id ?? 'meadow';
    this.publishState();
  }

  nextSize(): void {
    if (this.phase !== 'lobby') return;
    const index = SIZE_CHOICES.indexOf(this.sizeChoice);
    this.sizeChoice = SIZE_CHOICES[(index + 1) % SIZE_CHOICES.length] ?? 'auto';
    this.fitBridgeToCrew();
    this.publishAll();
  }

  private get wantedSize(): BridgeSize {
    return this.sizeChoice === 'auto' ? bridgeSizeFor(this.players.size) : this.sizeChoice;
  }

  /** Allonge ou raccourcit le pont quand l'équipe change. La berge du camp ne bouge pas : chacun y reste où il est. */
  private fitBridgeToCrew(): void {
    if (this.phase !== 'lobby' || this.level.size === this.wantedSize) return;
    const { goals } = this;
    const { track, record } = this.campLife;
    const before = [...this.players.values()].map((person) => ({
      person,
      position: { ...person.position },
      ready: person.info.ready,
    }));
    this.resetMatch(this.level.blueprint.id);
    this.goals = goals;
    this.campLife.track = track;
    this.campLife.record = record;
    for (const { person, position, ready } of before) {
      person.body.setTranslation(position, true);
      person.info.ready = ready;
    }
  }

  /** Choisir son camp gâcherait une vraie partie : réservé à l'humain seul avec des bots. */
  nextPracticeRole(): void {
    if (this.phase !== 'lobby' || this.humans.length !== 1) return;
    const index = PRACTICE_ROLES.indexOf(this.practiceRole);
    this.practiceRole = PRACTICE_ROLES[(index + 1) % PRACTICE_ROLES.length] ?? 'random';
    this.publishState();
  }

  buySabotage(id: string, sabotageId: SabotageId): void {
    const person = this.players.get(id);
    const spec = SABOTAGES.find((item) => item.id === sabotageId);
    if (!person?.isImpostor || !spec || this.phase !== 'build' || person.info.suspended) return;
    if (person.money < spec.cost) {
      this.events.notice(id, `Il te manque ${spec.cost - person.money} 💰. Travaille un peu, ça paye.`);
      return;
    }
    if (spec.mode === 'joint') {
      person.tool = spec.id;
      this.events.notice(id, `${spec.name} en poche. Approche-toi d’une fixation et maintiens la touche saboter.`);
      return;
    }
    if (spec.id === 'clock' && this.isClockMoved) {
      this.events.notice(id, 'Déjà fait aujourd’hui. Deux fois, ça se verrait.');
      return;
    }
    if (spec.id === 'activists' && this.npcs.people.some((npc) => npc.isAnchored)) {
      this.events.notice(id, 'Ils sont déjà là. Même eux ont une limite.');
      return;
    }
    person.money -= spec.cost;
    this.record('sabotage', `${person.info.name} a payé : ${spec.name}.`);
    this.applyInstantSabotage(person, spec.id);
  }

  private applyInstantSabotage(person: Person, sabotage: SabotageId): void {
    const { id } = person.info;
    if (sabotage === 'badBatch') {
      this.yard.spoilNextPieces();
      this.events.notice(id, 'Les 3 prochaines pièces seront trop courtes. Évite d’en prendre une.');
    } else if (sabotage === 'soap') {
      this.yard.spillSoap(person.position);
      this.events.notice(id, 'Flaque posée. Bouge, vite.');
      this.publishState();
    } else if (sabotage === 'clock') {
      this.isClockMoved = true;
      this.timeLeft = Math.max(5, (this.timeLeft ?? 0) - EVENTS.clockPenaltySeconds);
      this.events.announce('La journée raccourcit', 'Quelqu’un a déclaré que c’était vendredi. 20 secondes de moins.');
    } else if (sabotage === 'grandson') {
      this.npcs.addGrandson();
      this.events.announce('Stagiaire', 'Kylian, le petit-fils du maire, vient « donner un coup de main ».');
      this.publishAll();
    } else if (sabotage === 'activists' || sabotage === 'cancelled') {
      this.triggerEvent(sabotage);
    }
  }

  vote(id: string, targetId: string | null): void {
    if (this.phase !== 'vote' || !this.players.has(id) || !this.hasVote()) return;
    if (targetId !== null && !this.players.has(targetId)) return;
    this.votes.set(id, targetId);
    if (this.votes.size >= this.players.size) this.endVote();
    else this.publishState();
  }

  // --- Simulation --------------------------------------------------------------

  step(): void {
    this.tick++;
    this.updateTimers();
    if (this.npcs.update(this.bridge)) this.publishAll();
    const people = this.everyone();
    for (const bot of this.bots.values()) bot.update();
    for (const person of this.players.values()) {
      person.abilityCooldown = Math.max(0, person.abilityCooldown - DT);
      if (person.justPressed('ability')) this.useAbility(person);
      if (person.justPressed('emote')) this.celebrate(person);
      if (this.phase === 'build') this.act(person);
      else if (this.phase === 'test') this.holdCapstan(person);
      else person.work = null;
      if (this.phase === 'test') this.boardVehicle(person);
      if (this.phase === 'lobby') this.campLife.act(person, people);
      person.endStep();
    }
    if (this.phase === 'build' || this.phase === 'test') this.runMachines();
    this.updateSwimmers();
    for (const person of people) {
      if (person.hasFallen()) this.fallInWater(person);
      person.move(this.world, this.wind);
    }
    for (const person of this.players.values()) {
      // Le premier des deux porteurs place la pièce pour les deux.
      const isLead = !person.partner || person.info.id < person.partner.info.id;
      if (person.piece && isLead) person.updateCarriedPiece(person.partner);
    }
    this.vehicle?.drive();
    this.world.step();
    this.riders?.update(people);
    this.playground.update(people);
    if (this.phase === 'lobby') this.campLife.update([...this.players.values()]);
    if (this.phase === 'build') {
      this.yard.update(people);
    }
    if (this.phase === 'build' || this.phase === 'test') this.slipOnSoap(people);
    this.updateCollapse();
    this.updateTest();
    if (this.tick % PRIVATE_EVERY_TICKS === 0) this.publishPrivate();
  }

  private updateTimers(): void {
    if (this.slowSeconds > 0) this.slowSeconds -= DT / SLOW_MOTION.scale;
    if (this.windSeconds > 0) this.windSeconds -= DT;
    if (this.plansHiddenSeconds > 0) {
      this.plansHiddenSeconds -= DT;
      if (this.plansHiddenSeconds <= 0) this.publishState();
    }
    if (this.timeLeft === null) return;
    this.timeLeft -= DT;
    if (this.chanceEvent && this.phase === 'build' && this.timeLeft < this.chanceEvent.atTimeLeft) {
      this.triggerEvent(this.chanceEvent.kind);
      this.chanceEvent = null;
    }
    if (this.timeLeft > 0) return;
    if (this.phase === 'build') this.startTest();
    else if (this.phase === 'vote') this.endVote();
  }

  private act(person: Person): void {
    if (person.intent.drop) this.dropPiece(person);
    const targets = findTargets(person, this.surroundings);
    if (person.justPressed('use') && !person.mustRelease && targets.use && this.useInstantly(person, targets.use)) {
      person.mustRelease = true;
      person.work = null;
      return;
    }
    const { use } = targets;
    const boltTarget = use?.type === 'bolt' || use?.type === 'seized' || use?.type === 'replaceBolt' ? use.joint : null;
    if (person.mustRelease) person.work = null;
    else if (person.intent.sabotage && targets.sabotage) this.workOn(person, 'sabotage', targets.sabotage);
    else if (person.intent.use && boltTarget) this.workOn(person, 'bolt', boltTarget);
    else if (person.intent.use && use?.type === 'machine') {
      const { id, kind } = use.station;
      if (person.work?.targetId !== id) {
        const duration = kind === 'winch' ? WINCH.seconds : CRANE.seconds;
        person.work = { kind: 'crank', targetId: id, needsPartner: true, elapsed: 0, duration };
      }
    } else if (person.intent.use && use?.type === 'rescue') this.rescue(person, use.id, use.swimmer);
    else if (person.intent.use && use?.type === 'chop') this.chop(person, use.index);
    else if (person.intent.inspect && targets.inspect) this.workOn(person, 'inspect', targets.inspect);
    else person.work = null;
  }

  /** Actions immédiates. Retourne false si la cible demande un geste maintenu. */
  private useInstantly(person: Person, target: UseTarget): boolean {
    switch (target.type) {
      case 'pile':
        this.pickUp(person, this.yard.take(target.pile.item, target.pile.position));
        this.publishState();
        return true;
      case 'mixer':
        this.pickUp(person, this.yard.fillBucket(person.position));
        return true;
      case 'saw':
      case 'cannon': {
        const { piece } = person;
        if (!piece) return false;
        this.releaseHands(person);
        if (target.type === 'saw') this.yard.feedSaw(piece);
        else this.yard.fireCable(piece);
        this.reward(person, 'placed');
        this.publishAll();
        return true;
      }
      case 'pickup':
        this.pickUp(person, target.piece);
        return true;
      case 'help':
        person.piece = target.carrier.piece;
        person.partner = target.carrier;
        target.carrier.partner = person;
        this.events.fx('pickup', person.position);
        return true;
      case 'place': {
        const { piece } = person;
        if (!piece) return false;
        this.releaseHands(person);
        if (piece.isShort) {
          this.rejectShortPiece(person, piece);
          return true;
        }
        this.bridge.place(piece, target.slot);
        this.reward(person, 'placed');
        this.events.fx('place', target.slot.center);
        this.publishAll();
        return true;
      }
      default:
        return false;
    }
  }

  private rejectShortPiece(person: Person, piece: Piece): void {
    this.events.fx('snap', person.position);
    this.bridge.removePiece(piece);
    this.events.notice(person.info.id, 'Trop court de dix centimètres ! Retour au tas. Le hasard, ou quelqu’un ?');
    this.publishAll();
  }

  private chop(person: Person, index: number): void {
    const tree = this.yard.trees[index];
    if (!tree) return;
    const pace = this.paceOf(person);
    const targetId = `tree-${index}`;
    if (person.work?.targetId !== targetId) {
      person.work = { kind: 'chop', targetId, needsPartner: false, elapsed: 0, duration: CHOP.seconds * pace };
    }
    const position = { ...tree.position, y: 0.9 };
    person.faceTowards(position);
    const strikeEvery = (CHOP.seconds * pace) / CHOP.strikes;
    const before = Math.floor(person.work.elapsed / strikeEvery + 0.5);
    person.work.elapsed += DT;
    if (Math.floor(person.work.elapsed / strikeEvery + 0.5) > before) this.events.fx('chop', position);
    if (!this.yard.chop(index, person, pace)) return;
    person.work = null;
    person.mustRelease = true;
    this.reward(person, 'placed');
  }

  /** Courir dans le savon se termine toujours de la même façon. Le cascadeur, lui, marche dessus. */
  private slipOnSoap(people: readonly Person[]): void {
    for (const person of people) {
      if (person.info.job === 'stuntman' || person.isAnchored || person.stunSeconds > 0 || person.position.y > 1.2) continue;
      const { x, z } = person.body.linvel();
      if (Math.hypot(x, z) < SOAP.minSpeed) continue;
      if (!this.yard.puddles.some((puddle) => distance2d(puddle, person.position) < SOAP.radius)) continue;
      this.dropPiece(person);
      person.launch({ x: x * 1.3, y: 3.5, z: z * 1.3 }, 0.9);
      this.events.fx('slip', person.position);
    }
  }

  /** Durée d'un geste par rapport à la normale : le mécano est rapide, l'apprenti l'est quand on le regarde. */
  private paceOf(person: Person): number {
    if (person.info.job === 'mechanic') return JOB_POWERS.mechanicWork;
    if (person.info.job !== 'apprentice') return 1;
    const isSupervised = [...this.players.values()].some(
      (other) => other.info.job !== 'apprentice' && distance2d(other.position, person.position) < JOB_POWERS.apprenticeRadius,
    );
    return isSupervised ? JOB_POWERS.mechanicWork : 1;
  }

  /** Fêter seul fait des confettis. À deux, côte à côte, ça donne des ailes. */
  private celebrate(person: Person): void {
    if (!person.emote()) return;
    this.events.fx('party', person.position);
    const partner = nearest(
      [...this.players.values()].filter((other) => other !== person && other.isEmoting && other.highFiveCooldown === 0),
      (other) => distance2d(other.position, person.position),
      HIGH_FIVE.reach,
    );
    if (!partner || person.highFiveCooldown > 0) return;
    for (const friend of [person, partner]) {
      friend.highFiveCooldown = HIGH_FIVE.cooldown;
      friend.boostSeconds = Math.max(friend.boostSeconds, HIGH_FIVE.seconds);
      this.events.notice(friend.info.id, 'Tope là ! Vous courez plus vite pendant 6 secondes.');
    }
    this.events.fx('highfive', person.position);
  }

  private rescue(person: Person, targetId: string, swimmer: Person): void {
    const duration = DROWNING.rescueSeconds * (person.info.job === 'cook' ? 0.5 : 1);
    if (person.work?.kind !== 'rescue') person.work = { kind: 'rescue', targetId, needsPartner: false, elapsed: 0, duration };
    person.faceTowards(swimmer.position);
    person.work.elapsed += DT;
    if (person.work.elapsed < person.work.duration) return;
    person.work = null;
    person.mustRelease = true;
    person.stats.rescues++;
    swimmer.leaveWater(0);
    this.events.fx('rescue', swimmer.position);
    this.events.notice(swimmer.info.id, `${person.info.name} t’a repêché. Tu lui dois une cervoise.`);
  }

  private workOn(person: Person, kind: WorkKind, joint: JointState): void {
    const pace = this.paceOf(person);
    const duration = kind === 'inspect' ? WORK.inspectSeconds : WORK.seconds * pace;
    if (person.work?.kind !== kind || person.work.targetId !== joint.def.id) {
      person.work = { kind, targetId: joint.def.id, needsPartner: false, elapsed: 0, duration };
    }
    const { work } = person;
    // Boulon grippé : tout le monde pousse, mais rien ne bouge tant qu'on n'est pas assez.
    work.needsPartner = joint.look === 'seized' && person.info.job !== 'mechanic' && this.crewOn(joint.def.id) < this.requiredCrew;
    person.faceTowards(joint.def.position);
    const strikeEvery = duration / WORK.strikes;
    const strikesBefore = Math.floor(work.elapsed / strikeEvery + 0.5);
    if (work.needsPartner) return;
    work.elapsed += DT;
    if (kind !== 'inspect' && Math.floor(work.elapsed / strikeEvery + 0.5) > strikesBefore) {
      this.events.fx('hammer', joint.def.position);
    }
    if (work.elapsed < duration) return;
    person.work = null;
    person.mustRelease = true;
    if (kind === 'inspect') this.finishInspection(person, joint);
    else this.finishBolt(person, joint, kind === 'sabotage');
  }

  private finishInspection(person: Person, joint: JointState): void {
    person.inspectionsLeft--;
    person.stats.inspected++;
    if (!this.bridge.isDefective(joint)) {
      this.events.notice(person.info.id, 'Impeccable. Suspectement impeccable.');
      return;
    }
    joint.knownBy.add(person.info.id);
    const diagnosis = joint.bomb ? 'Ça fait TIC-TAC' : joint.shoddy ? 'C’est du plastique' : 'C’est rongé';
    this.events.notice(person.info.id, `${diagnosis} ! Toi seul le sais. Refais cette fixation.`);
  }

  private finishBolt(person: Person, joint: JointState, isSabotage: boolean): void {
    this.events.fx('bolted', joint.def.position);
    this.lastWorkers.set(joint.def.id, person.info.id);
    const place = describeJoint(joint.def);
    if (!isSabotage) {
      this.useMortar(person);
      this.bridge.bolt(joint);
      this.reward(person, 'bolted');
      this.publishState();
      return;
    }
    const spec = SABOTAGES.find((item) => item.id === person.tool);
    if (!spec) return;
    person.money -= spec.cost;
    if (spec.id === 'loosen') {
      joint.look = 'loose';
      this.events.fx('unbolted', joint.def.position);
      this.record('sabotage', `${person.info.name} a desserré : ${place}.`);
      this.publishState();
      return;
    }
    // Une fixation sabotée a exactement l'air d'une fixation serrée.
    if (joint.look === 'loose') this.bridge.bolt(joint);
    const current = this.bridge.joints.get(joint.def.id) ?? joint;
    if (spec.id === 'shoddy') current.shoddy = true;
    if (spec.id === 'rust') current.rustSeeded = true;
    if (spec.id === 'bomb') current.bomb = true;
    this.record('sabotage', `${person.info.name} a posé « ${spec.name} » : ${place}.`);
    this.events.notice(person.info.id, `${spec.name} : c’est fait. Prends l’air innocent.`);
    this.publishState();
  }

  private useMortar(person: Person): void {
    const { piece } = person;
    if (piece?.kind !== 'bucket') return;
    piece.doses--;
    if (piece.doses > 0) return;
    this.releaseHands(person);
    this.bridge.removePiece(piece);
    this.events.entitiesChanged(this.entityInfos);
  }

  private pickUp(person: Person, piece: Piece): void {
    piece.carry();
    person.piece = piece;
    this.events.fx('pickup', person.position);
    this.events.entitiesChanged(this.entityInfos);
  }

  /** Lâche la pièce ; un éventuel partenaire se retrouve seul avec. */
  private dropPiece(person: Person): void {
    const { piece, partner } = person;
    if (!piece) return;
    person.piece = null;
    person.partner = null;
    if (partner) partner.partner = null;
    else piece.release();
  }

  private releaseHands(person: Person): void {
    const { partner } = person;
    for (const carrier of [person, partner]) {
      if (!carrier) continue;
      carrier.piece = null;
      carrier.partner = null;
    }
  }

  private reward(person: Person, stat: 'placed' | 'bolted'): void {
    person.stats[stat]++;
    if (person.isImpostor) person.money = Math.min(WALLET.max, person.money + WALLET.perJob);
  }

  private fallInWater(person: Person): void {
    this.events.fx('splash', person.position);
    this.dropPiece(person);
    // Au camp et pour les PNJ, une chute n'est qu'une blague.
    if (person.info.npc || this.phase === 'lobby') person.respawn();
    else person.startSwimming(this.drowningSeconds(person));
  }

  private drowningSeconds(person: Person): number {
    if (this.phase !== 'build') return DROWNING.testSeconds;
    const base = this.players.size === 1 ? DROWNING.aloneSeconds : DROWNING.seconds;
    return Math.min(DROWNING.maxSeconds, base + person.fallsToday * DROWNING.repeatSeconds);
  }

  private updateSwimmers(): void {
    for (const person of this.players.values()) {
      if (person.swimSeconds <= 0) continue;
      person.swimSeconds -= DT;
      if (person.swimSeconds <= 0) person.leaveWater(DROWNING.soakedSeconds);
    }
  }

  // --- Travail d'équipe ----------------------------------------------------------

  private get humans(): Person[] {
    return [...this.players.values()].filter((person) => !person.info.bot);
  }

  /** Deux personnes pour les gros travaux, sauf s'il ne reste qu'un ouvrier valide. */
  private get requiredCrew(): number {
    const able = [...this.players.values()].filter((person) => !person.info.suspended).length;
    return Math.max(1, Math.min(WINCH.crew, able));
  }

  private crewOn(targetId: string): number {
    return [...this.players.values()].filter((person) => person.work?.targetId === targetId).length;
  }

  /** Treuils, grue et cabestans : même geste, à deux, chacun à son poste. */
  private runMachines(): void {
    const crew = [...this.players.values()].filter((person) => person.work?.kind === 'crank');
    // Deux personnes sur la même manivelle ne comptent que pour une.
    const posts = new Set(crew.map((person) => person.work?.targetId)).size;
    const hasFullCrew = posts >= this.requiredCrew;
    for (const person of crew) if (person.work) person.work.needsPartner = !hasFullCrew;
    if (hasFullCrew && this.tick % CRANK_SOUND_TICKS === 0) {
      for (const person of crew) this.events.fx('crank', person.position);
    }
    if (this.phase === 'test') {
      this.drawbridge?.update(hasFullCrew);
      return;
    }
    if (this.piers.pending !== null) this.raisePier(this.piers.pending, hasFullCrew, crew);
    else if (this.yard.hoist(hasFullCrew, crew[0]?.position ?? null)) {
      for (const person of crew) {
        person.work = null;
        person.mustRelease = true;
        this.reward(person, 'placed');
      }
      this.publishAll();
    }
  }

  private raisePier(index: number, hasFullCrew: boolean, crew: readonly Person[]): void {
    if (!this.piers.crank(hasFullCrew)) return;
    this.events.fx('place', { x: this.level.pierXs[index] ?? 0, y: 0, z: 0 });
    for (const person of crew) person.work = null;
    this.publishState();
  }

  /** Pendant le passage du bateau, les cabestans sont la seule chose à faire. Lâcher, c'est couler quelqu'un. */
  private holdCapstan(person: Person): void {
    const capstan = this.capstanFor(person);
    if (!capstan || !person.intent.use) {
      person.work = null;
      return;
    }
    if (person.work?.targetId === capstan.id) return;
    person.work = { kind: 'crank', targetId: capstan.id, needsPartner: true, elapsed: 0, duration: DRAWBRIDGE.liftSeconds };
  }

  private capstanFor(person: Person): StationDef | null {
    const canAct = this.drawbridge?.isBoatComing && !person.info.suspended && person.seat === null && person.swimSeconds <= 0;
    return canAct ? stationNear(person.position, this.bridge, 'capstan') : null;
  }

  // --- Pouvoirs de métier ----------------------------------------------------------

  private useAbility(person: Person): void {
    const { job, suspended, id } = person.info;
    const isActive = this.phase === 'build' || this.phase === 'test' || this.phase === 'lobby';
    const isBusy = person.seat !== null || person.stance !== null || person.swimSeconds > 0;
    if (!isActive || suspended || person.abilityCooldown > 0 || isBusy) return;
    if (!this.applyAbility(person, job, (text) => this.events.notice(id, text))) return;
    person.abilityCooldown = getJob(job).ability.cooldown;
  }

  /** Retourne false si le pouvoir n'a pas pu servir : il n'est alors pas consommé. */
  private applyAbility(person: Person, job: JobId, notify: (text: string) => void): boolean {
    const { position, facing } = person;
    switch (job) {
      case 'strongman':
        this.shove(person);
        return true;
      case 'foreman':
        for (const other of this.players.values()) {
          if (distance2d(other.position, position) < JOB_POWERS.rallyRadius) other.boostSeconds = JOB_POWERS.rallySeconds;
        }
        this.events.fx('rally', position);
        return true;
      case 'stuntman':
        if (person.partner) {
          notify('Pas à deux sous la même pièce.');
          return false;
        }
        person.launch(
          { x: facing.x * JOB_POWERS.leapSpeed, y: JOB_POWERS.leapLift, z: facing.z * JOB_POWERS.leapSpeed },
          0.9,
        );
        this.events.fx('leap', position);
        return true;
      case 'bouncer': {
        const target = nearest(this.reachableColleagues(person), (other) => distance2d(other.position, position), JOB_POWERS.throwReach);
        if (!target) {
          notify('Personne à portée de lancer. Ils ont dû se méfier.');
          return false;
        }
        this.dropPiece(target);
        target.launch({ x: facing.x * JOB_POWERS.leapSpeed, y: JOB_POWERS.leapLift, z: facing.z * JOB_POWERS.leapSpeed }, 0.9);
        this.events.notice(target.info.id, `${person.info.name} t’a lancé. C’était pour ton bien.`);
        this.events.fx('throw', position);
        return true;
      }
      case 'cook': {
        const guests = this.reachableColleagues(person).filter((other) => distance2d(other.position, position) < JOB_POWERS.mealRadius);
        if (guests.length === 0) {
          notify('Personne à nourrir dans le coin.');
          return false;
        }
        for (const guest of guests) {
          guest.soakedSeconds = 0;
          guest.abilityCooldown = 0;
          this.events.notice(guest.info.id, 'Galette-saucisse ! Au sec, et pouvoir rechargé.');
        }
        this.events.fx('meal', position);
        return true;
      }
      case 'apprentice': {
        const tutor = nearest(
          this.reachableColleagues(person).filter((other) => other.info.job !== 'apprentice'),
          (other) => distance2d(other.position, position),
          JOB_POWERS.copyRadius,
        );
        if (!tutor) {
          notify('Personne à copier. C’est comme à l’école, il faut un voisin.');
          return false;
        }
        return this.applyAbility(person, tutor.info.job, notify);
      }
      case 'inspector':
      case 'mechanic': {
        const joint = this.phase === 'build' ? nearestBolted(person, this.bridge) : null;
        if (!joint) {
          notify('Approche-toi d’une fixation serrée.');
          return false;
        }
        if (job === 'mechanic') {
          joint.isLocked = true;
          this.events.fx('lock', joint.def.position);
          this.record('info', `${person.info.name} a verrouillé : ${describeJoint(joint.def)}.`);
          notify('Contre-écrou posé. S’il était déjà pourri, il l’est toujours.');
          this.publishState();
          return true;
        }
        const count = [...this.bridge.joints.values()].filter(
          (other) => other.def.span === joint.def.span && other.look === 'bolted' && this.bridge.isDefective(other),
        ).length;
        notify(
          count === 0
            ? `Travée ${joint.def.span + 1} : rien à signaler.`
            : `Travée ${joint.def.span + 1} : ${count} fixation${count > 1 ? 's' : ''} défectueuse${count > 1 ? 's' : ''}. Reste à trouver laquelle.`,
        );
        return true;
      }
    }
  }

  /** Ceux qu'on peut attraper, nourrir ou copier : ni assis, ni à l'eau. */
  private reachableColleagues(person: Person): Person[] {
    return [...this.players.values()].filter(
      (other) => other !== person && other.seat === null && other.stance === null && other.swimSeconds <= 0,
    );
  }

  private shove(person: Person): void {
    const { position } = person;
    this.events.fx('shove', position);
    const push = (target: Vec3): { x: number; z: number } | null => {
      const distance = distance2d(target, position);
      if (distance > JOB_POWERS.shoveRadius || Math.abs(target.y - position.y) > 2) return null;
      const scale = JOB_POWERS.shoveSpeed / Math.max(0.3, distance);
      return { x: (target.x - position.x) * scale, z: (target.z - position.z) * scale };
    };
    for (const other of this.reachableColleagues(person)) {
      const speed = other.info.job === 'bouncer' ? null : push(other.position);
      if (!speed) continue;
      this.dropPiece(other);
      other.launch({ ...speed, y: 4 }, 0.7);
    }
    const loose = [...this.bridge.pieces].filter((piece) => piece.mode === 'loose').map((piece) => piece.body);
    for (const body of [...this.decor.map((item) => item.body), ...loose]) {
      const speed = push(body.translation());
      if (speed) body.setLinvel({ ...speed, y: 3.5 }, true);
    }
  }

  // --- Convoi ------------------------------------------------------------------------

  private boardVehicle(person: Person): void {
    const { riders } = this;
    if (!riders) return;
    if (person.seat !== null) {
      if (person.justPressed('use') || person.justPressed('jump')) riders.dismount(person, 4.5);
      return;
    }
    if (!person.justPressed('use')) return;
    const seat = riders.freeSeatFor(person, this.everyone());
    if (seat === null) return;
    riders.mount(person, seat);
    this.events.fx('pickup', person.position);
  }

  private ejectRiders(): void {
    for (const person of this.players.values()) this.riders?.dismount(person, 6, 7);
  }

  private updateCollapse(): void {
    // Sur le chantier, on peut lâcher un tronc sans qu'il éclate.
    if (this.phase !== 'test') return;
    const impacts = this.bridge.shatterOnImpact();
    if (impacts.length === 0) return;
    for (const impact of impacts) this.events.fx('crash', impact);
    this.events.entitiesChanged(this.entityInfos);
  }

  private updateTest(): void {
    if (this.phase !== 'test' || !this.vehicle) return;
    this.leakBehind(this.vehicle);
    const obstacles = this.decor.map((item) => item.body);
    for (const impact of sweepRoad(this.vehicle, this.vehicleSpec, obstacles, this.everyone())) this.events.fx('crash', impact);
    for (const joint of this.bridge.detonate(this.vehicle.body)) {
      this.events.fx('explosion', joint.def.position);
      this.record('break', `BOUM : ${describeJoint(joint.def)}.`);
      this.startSlowMotion();
      this.publishState();
    }
    const { broken, stress } = this.bridge.applyLoad(this.vehicle.body);
    this.stress = stress;
    for (const joint of broken) {
      const cause = joint.shoddy ? 'fixation foireuse' : joint.rustLevel > 0 ? 'rouille' : null;
      const worker = this.lastWorkers.get(joint.def.id);
      if (worker && this.players.has(worker)) this.suspects.push(worker);
      this.record('break', `Rupture : ${describeJoint(joint.def)}${cause ? ` (${cause})` : ''}.`);
      this.events.fx('snap', joint.def.position);
      this.startSlowMotion();
    }
    if (broken.length > 0) this.publishState();

    // Passer par-dessus bord ne demande pas que le pont casse : il suffit qu'il en manque un bout.
    if (this.vehicle.body.translation().y < 0) this.ejectRiders();
    if (this.verdict) {
      this.verdict.secondsLeft -= DT;
      if (this.verdict.secondsLeft <= 0) this.endTest(this.verdict.success);
      return;
    }
    const outcome = this.vehicle.outcome();
    if (!outcome) return;
    const success = outcome === 'crossed';
    this.verdict = { success, secondsLeft: AFTER_TEST_SECONDS };
    if (outcome === 'fallen') this.events.fx('splash', this.vehicle.body.translation());
    if (success) {
      for (const person of this.players.values()) person.celebrating = true;
      this.events.fx('cheer', this.vehicle.body.translation());
    }
    this.events.announce(success ? 'Il est passé !' : outcome === 'stuck' ? 'Coincé' : 'À l’eau', this.verdictText(success));
  }

  /** Certains chargements fuient, et le pont devient une patinoire derrière eux. */
  private leakBehind(vehicle: Vehicle): void {
    const { x } = vehicle.body.translation();
    const { left, right } = this.level.gorge;
    if (!this.vehicleSpec.isLeaking || !vehicle.isRolling || x < left - 8 || x > right + 8) return;
    this.leakSeconds -= DT;
    if (this.leakSeconds > 0) return;
    this.leakSeconds = LEAK_EVERY_SECONDS;
    this.yard.spillSoap({ x: x - this.vehicleSpec.size.x / 2 - 1, y: 0, z: (this.random() - 0.5) * 2 });
    this.publishState();
  }

  private startSlowMotion(): void {
    this.vehicle?.stall();
    this.ejectRiders();
    if (!this.verdict && this.slowSeconds <= 0) this.slowSeconds = SLOW_MOTION.seconds;
  }

  // --- Déroulé de la partie ----------------------------------------------------

  private get vehicleSpec(): VehicleSpec {
    const id = this.convoys[Math.min(this.day, this.convoys.length) - 1];
    if (!id) throw new Error(`Aucun convoi pour le jour ${this.day}`);
    return getVehicle(id);
  }

  /** Un convoi par jour, tiré au sort parmi ceux du bon tonnage. */
  private drawConvoys(): VehicleId[] {
    return Array.from({ length: MATCH.days }, (_, i) => {
      const candidates = VEHICLES.filter((spec) => spec.day === i + 1);
      const spec = candidates[Math.floor(this.random() * candidates.length)];
      if (!spec) throw new Error(`Aucun convoi prévu le jour ${i + 1}`);
      return spec.id;
    });
  }

  private get wind(): number {
    if (this.windSeconds <= 0) return 0;
    return Math.sin(this.windSeconds * 1.3) * EVENTS.windSpeed;
  }

  private startMatch(): void {
    // Chantier neuf : ce qui a volé, roulé ou brûlé pendant l'attente ne doit pas encombrer la partie.
    this.resetMatch(this.level.blueprint.id);
    this.events.jobsPicked?.(this.humans.map((person) => person.info.job));
    const candidates = [...this.players.values()];
    let count = MATCH.impostors(candidates.length);
    for (const person of candidates) person.money = 0;
    const [human] = this.humans;
    if (human && this.humans.length === 1 && this.practiceRole !== 'random') {
      // Entraînement : on place l'humain en tête ou hors de la liste des candidats.
      candidates.splice(candidates.indexOf(human), 1);
      if (this.practiceRole === 'impostor' && count > 0) {
        human.isImpostor = true;
        human.money = WALLET.start;
        count--;
      }
    }
    for (let i = 0; i < count; i++) {
      const [impostor] = candidates.splice(Math.floor(this.random() * candidates.length), 1);
      if (!impostor) break;
      impostor.isImpostor = true;
      impostor.money = WALLET.start;
    }
    for (const person of this.players.values()) {
      person.isInLobby = false;
      this.world.removeRigidBody(person.body);
      person.spawn(this.world);
    }
    this.startDay(1);
  }

  private startDay(day: number): void {
    this.day = day;
    this.phase = 'build';
    this.verdict = null;
    this.stress = [];
    this.debrief = null;
    this.isClockMoved = false;
    this.suspects = [];
    this.claims.clear();
    for (const person of this.players.values()) this.riders?.dismount(person, 1);
    this.riders = null;
    if (this.vehicle) this.world.removeRigidBody(this.vehicle.body);
    this.vehicle = null;
    if (this.drawbridge) this.world.removeRigidBody(this.drawbridge.boat);
    this.drawbridge = null;
    if (day >= MATCH.trussDay) this.yard.deliverTrusses();
    for (const person of this.players.values()) {
      if (person.swimSeconds > 0) person.leaveWater(0);
      person.recover();
      person.info.ready = false;
      person.celebrating = false;
      person.inspectionsLeft = inspectionsFor(person);
    }
    const { spans } = BRIDGE_SIZES[this.level.size];
    const planBonus = ((this.level.blueprint.extraSeconds * spans) / 3) * (day === 1 ? 1 : 0.5);
    const bonus = (this.crossings.at(-1) ? MATCH.successBonusSeconds : 0) + planBonus;
    const duration = MATCH.buildSeconds(this.players.size, day, spans) + bonus;
    this.timeLeft = duration;
    const events: ChanceEvent[] = ['wind', 'activists', 'cancelled'];
    const kind = events[Math.floor(this.random() * events.length)];
    // Rien le premier jour : on laisse découvrir le chantier avant de le pourrir.
    this.chanceEvent = day > 1 && kind ? { kind, atTimeLeft: duration * (0.4 + this.random() * 0.3) } : null;

    const damage = MATCH.nightDamage[day - 1];
    if (damage) this.bridge.sufferNight(damage, this.random);
    const touched = this.bridge.startDay(day > 1 ? MATCH.naturalDefects : 0, this.random);
    for (const joint of touched) this.record('nature', `La pluie a rouillé : ${describeJoint(joint.def)}.`);
    const { name, tons, quirk } = this.vehicleSpec;
    this.yard.startDay();
    const morning = day === 1 ? `${this.level.blueprint.steps.join('. ')}.` : (MORNING_NEWS[day] ?? '');
    this.events.announce(`Jour ${day} : ${name}`, `${tons} tonnes. ${quirk} ${morning}`);
    this.publishAll();
  }

  private startTest(): void {
    this.phase = 'test';
    this.timeLeft = null;
    this.windSeconds = 0;
    this.plansHiddenSeconds = 0;
    this.chanceEvent = null;
    this.npcs.clear();
    for (const person of this.players.values()) {
      this.dropPiece(person);
      person.work = null;
      person.info.ready = false;
    }
    this.yard.clearRoad();
    if (this.level.liftSpan === null) {
      this.launchConvoy();
      return;
    }
    this.drawbridge = new Drawbridge(this.world, this.level, this.bridge, {
      crashed: (position) => {
        this.record('break', 'Le mât du bateau a emporté le tablier. Personne ne tenait les cabestans ?');
        this.events.fx('explosion', position);
        this.events.announce('CRAC', 'Le pont n’était pas levé. Le bateau non plus, maintenant.');
        this.publishAll();
      },
      cleared: () => this.launchConvoy(),
    });
    this.events.announce('Un bateau !', 'Tenez les deux cabestans jusqu’à ce qu’il soit passé. Ensuite, lâchez tout.');
    this.events.fx('horn', { x: 0, y: 0, z: 0 });
    this.publishAll();
  }

  private launchConvoy(): void {
    this.vehicle = new Vehicle(this.world, this.vehicleSpec, this.level.finishX, this.level.startX);
    this.riders = new Riders(this.vehicle, this.vehicleSpec);
    this.leakSeconds = 0;
    this.events.fx('horn', { x: this.level.area.left, y: 0, z: 0 });
    this.events.announce('Test de charge', `${this.vehicleSpec.name} arrive. Dégagez du pont, ou montez dessus.`);
    this.publishAll();
  }

  private endTest(success: boolean): void {
    this.crossings = [...this.crossings, success];
    this.record('info', this.verdictText(success));
    this.slowSeconds = 0;
    if (this.day >= MATCH.days) {
      this.phase = 'result';
      this.timeLeft = null;
      const people = [...this.players.values()];
      this.result = createReport(people, people.some((person) => person.isImpostor), success, this.log);
      const winners = this.humans.filter((person) => person.isImpostor !== success);
      this.events.jobsWon?.(winners.map((person) => person.info.job));
    } else {
      this.phase = 'vote';
      this.votes.clear();
      this.timeLeft = this.hasVote() ? MATCH.voteSeconds : MATCH.debriefSeconds;
      this.debrief = this.verdictText(success);
    }
    this.publishState();
  }

  private endVote(): void {
    for (const person of this.players.values()) person.info.suspended = false;
    if (this.hasVote()) this.applyVotes();
    this.votes.clear();
    this.startDay(this.day + 1);
  }

  /** Mise à pied si quelqu'un devance strictement tous les autres choix, vote blanc compris. */
  private applyVotes(): void {
    const tally = new Map<string | null, number>();
    for (const id of this.players.keys()) {
      const choice = this.votes.get(id) ?? null;
      tally.set(choice, (tally.get(choice) ?? 0) + 1);
    }
    const [first, second] = [...tally].sort((a, b) => b[1] - a[1]);
    const target = first && first[0] !== null && first[1] > (second?.[1] ?? 0) ? this.players.get(first[0]) : null;
    if (!target) return;
    target.info.suspended = true;
    this.record('info', `${target.info.name} a été mis à pied par ses collègues.`);
    this.events.notice(target.info.id, 'Tu es mis à pied aujourd’hui. Tu peux regarder, et râler.');
  }

  private hasVote(): boolean {
    return this.players.size >= MATCH.minPlayersForImpostor;
  }

  /** Même annonce que l'événement soit dû au hasard ou acheté : c'est tout l'intérêt. */
  private triggerEvent(kind: ChanceEvent): void {
    switch (kind) {
      case 'wind':
        this.windSeconds = EVENTS.windSeconds;
        this.events.announce('Coup de vent', 'Avis de tempête. En Bretagne, on appelle ça « un temps correct ».');
        break;
      case 'activists':
        this.npcs.addActivists();
        this.events.announce('ZAD', 'Des zadistes s’assoient à l’entrée du pont. Ils ont apporté du houmous.');
        break;
      case 'cancelled':
        this.plansHiddenSeconds = EVENTS.cancelledSeconds;
        this.events.announce('Le chef s’est fait cancel', 'Un tweet de 2011. Sans plans, on ne pose plus rien loin d’un chef de chantier.');
        break;
    }
    this.publishAll();
  }

  private verdictText(success: boolean): string {
    const { name } = this.vehicleSpec;
    return success ? `${name} est arrivé entier.` : `${name} n’est jamais arrivé.`;
  }

  private randomBlueprint(): BlueprintId {
    return BLUEPRINTS[Math.floor(this.random() * BLUEPRINTS.length)]?.id ?? 'steel';
  }

  private randomBiome(): BiomeId {
    const others = BIOMES.filter((item) => item.id !== this.biome);
    return others[Math.floor(this.random() * others.length)]?.id ?? 'meadow';
  }

  private resetMatch(blueprint: BlueprintId): void {
    this.world?.free();
    this.world = new RAPIER.World({ x: 0, y: PHYSICS.gravity, z: 0 });
    this.world.timestep = DT;
    this.level = getLevel(blueprint, this.wantedSize);
    buildTerrain(this.world, this.level);
    this.decor = buildDecor(this.world, this.level);
    this.piers = new Piers(this.world, this.level);
    this.bridge = new Bridge(this.world, this.level, (index) => this.piers.isReady(index));
    this.yard = new Yard(this.world, this.level, this.bridge, this.random, {
      fx: (kind, position) => this.events.fx(kind, position),
      changed: () => this.publishAll(),
    });
    this.playground = new Playground(this.decor, {
      boing: (position) => this.events.fx('boing', position),
      goal: (position) => {
        this.goals++;
        this.events.fx('goal', position);
        this.publishState();
      },
    });
    this.goals = 0;
    this.campLife = new CampLife({
      fx: (kind, position) => this.events.fx(kind, position),
      notice: (person, text) => this.events.notice(person.info.id, text),
      announce: (title, text) => this.events.announce(title, text),
      chooseJob: (person, job) => {
        this.setJob(person.info.id, job);
        this.events.fx('bolted', person.position);
      },
      changed: () => this.publishState(),
    });
    this.convoys = this.drawConvoys();
    this.drawbridge = null;
    this.riders = null;
    this.suspects = [];
    this.lastWorkers.clear();
    this.claims.clear();
    this.npcs = new NpcCrew(this.world, this.random, (joint) => {
      joint.look = 'loose';
      this.events.fx('unbolted', joint.def.position);
      this.publishState();
    });
    this.vehicle = null;
    this.phase = 'lobby';
    this.day = 1;
    this.timeLeft = null;
    this.crossings = [];
    this.log = [];
    this.debrief = null;
    this.result = null;
    this.verdict = null;
    this.stress = [];
    this.votes.clear();
    this.slowSeconds = 0;
    this.windSeconds = 0;
    this.plansHiddenSeconds = 0;
    this.chanceEvent = null;
    for (const person of this.players.values()) {
      person.isImpostor = false;
      person.money = 0;
      person.tool = null;
      person.partner = null;
      person.celebrating = false;
      person.inspectionsLeft = inspectionsFor(person);
      person.abilityCooldown = 0;
      person.boostSeconds = 0;
      person.stunSeconds = 0;
      person.isInLobby = true;
      person.stats = { placed: 0, bolted: 0, inspected: 0, falls: 0, rides: 0, rescues: 0 };
      person.recover();
      person.info.ready = false;
      person.info.suspended = false;
      person.spawn(this.world);
    }
  }

  // --- Publication ---------------------------------------------------------------

  private get surroundings(): Surroundings {
    return {
      people: this.everyone(),
      bridge: this.bridge,
      yard: this.yard,
      plansHidden: this.plansHiddenSeconds > 0,
      day: this.day,
      hasSunkenPier: this.piers.pending !== null,
    };
  }

  private createBotWorld(person: Person): BotWorld {
    const game = this;
    return {
      get phase() {
        return game.phase;
      },
      get day() {
        return game.day;
      },
      get bridge() {
        return game.bridge;
      },
      get people() {
        return game.everyone();
      },
      get vehicle() {
        return game.vehicle;
      },
      get hasSunkenPier() {
        return game.piers.pending !== null;
      },
      get yard() {
        return game.yard;
      },
      get plansHidden() {
        return game.plansHiddenSeconds > 0;
      },
      get isBoatComing() {
        return game.drawbridge?.isBoatComing ?? false;
      },
      get boatZ() {
        return game.drawbridge?.boatZ ?? 0;
      },
      get isDuelOpen() {
        return game.campLife.isDuelOpen;
      },
      get suspects() {
        return game.suspects;
      },
      claims: this.claims,
      random: this.random,
      buy: (sabotage) => this.buySabotage(person.info.id, sabotage),
      vote: (targetId) => this.vote(person.info.id, targetId),
    };
  }

  private everyone(): Person[] {
    return [...this.players.values(), ...this.npcs.people];
  }

  private *allEntities(): Generator<{ info: EntityInfo; body: RAPIER.RigidBody; yaw?: number }> {
    for (const person of this.everyone()) {
      yield { info: { id: person.info.id, kind: 'person' }, body: person.body, yaw: person.facing.yaw };
    }
    for (const piece of this.bridge.pieces) yield { info: piece.info, body: piece.body };
    for (const { def, body } of this.decor) yield { info: { id: def.id, kind: 'decor' }, body };
    if (this.vehicle) yield { info: this.vehicle.info, body: this.vehicle.body };
    if (this.drawbridge) yield { info: this.drawbridge.info, body: this.drawbridge.boat };
  }

  private publishState(): void {
    this.events.stateChanged(this.state);
  }

  private publishAll(): void {
    this.publishState();
    this.events.entitiesChanged(this.entityInfos);
  }

  private publishPrivate(): void {
    for (const [id, person] of this.players) {
      if (person.info.bot) continue;
      const state = this.privateState(person);
      const serialized = JSON.stringify(state);
      if (this.lastPrivate.get(id) === serialized) continue;
      this.lastPrivate.set(id, serialized);
      this.events.privateChanged(id, state);
    }
  }

  private privateState(person: Person): PrivateState {
    const targets = this.phase === 'build' ? findTargets(person, this.surroundings) : NO_TARGETS;
    const { use } = targets;
    const isRiding = person.seat !== null;
    const canRide = this.phase === 'test' && this.riders?.freeSeatFor(person, this.everyone()) != null;
    const campPrompt = this.phase === 'lobby' ? this.campLife.promptFor(person, [...this.players.values()]) : null;
    const capstan = this.phase === 'test' ? this.capstanFor(person) : null;
    const ridePrompt = isRiding ? 'sauter en marche' : canRide ? 'monter sur le convoi' : capstan ? describeMachine(capstan.kind) : campPrompt;
    const hasRole = this.phase !== 'lobby' && this.players.size >= MATCH.minPlayersForImpostor;
    return {
      role: person.isImpostor ? 'impostor' : hasRole ? 'builder' : null,
      accomplices: person.isImpostor
        ? [...this.players.values()].filter((other) => other !== person && other.isImpostor).map((other) => other.info.name)
        : [],
      money: person.money,
      tool: person.tool,
      inspectionsLeft: person.inspectionsLeft,
      usePrompt: use ? describeUse(use, this.bridge) : ridePrompt,
      hint: targets.hint,
      abilityReadyIn: Math.ceil(person.abilityCooldown),
      isRiding,
      swimSeconds: Math.ceil(person.swimSeconds),
      drinks: person.drinks,
      highSeconds: Math.ceil(person.highSeconds),
      canInspect: targets.inspect !== null,
      canSabotage: targets.sabotage !== null,
      targetId: targetIdOf(use) ?? targets.inspect?.def.id ?? targets.sabotage?.def.id ?? null,
      carrying: person.piece?.item ?? null,
      working: person.work
        ? { label: WORK_LABELS[person.work.kind], seconds: person.work.duration, needsPartner: person.work.needsPartner }
        : null,
    };
  }

  private record(kind: LogEntry['kind'], text: string): void {
    this.log.push({ day: this.day, kind, text });
  }
}
