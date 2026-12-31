import RAPIER from '@dimforge/rapier3d-compat';
import {
  BIOMES,
  BLUEPRINTS,
  BRIDGE_SIZES,
  CAREER_STAT_IDS,
  CHOP,
  DAY_LENGTH,
  HEADWEAR,
  MONDAY,
  PHONE,
  SEAGULL,
  SECRETS,
  THERMOS_SECONDS,
  DEFAULT_MATCH_SETTINGS,
  DRAWBRIDGE,
  DROWNING,
  EVENTS,
  HIGH_FIVE,
  IDLE_INTENT,
  JOBS,
  JOB_POWERS,
  MATCH,
  NETWORK,
  PHYSICS,
  SABOTAGES,
  SLOW_MOTION,
  SOAP,
  START_MONEY,
  VEHICLES,
  WALLET,
  WINCH,
  WORK,
  bridgeSizeFor,
  describeJoint,
  drawMondayRules,
  emptyCareerStats,
  distance2d,
  getJob,
  getLevel,
  getMondayRule,
  getPerk,
  getVehicle,
  impostorCount,
  isUnlocked,
  titleOf,
  withOption,
} from '@pont/shared';
import type {
  BiomeId,
  BlueprintId,
  BridgeSize,
  Career,
  CraneFrame,
  EntityInfo,
  EntityTransform,
  FxKind,
  GameState,
  HeadwearId,
  JobId,
  JobStats,
  Level,
  LogEntry,
  MatchResult,
  MatchSettings,
  MondayRuleId,
  PerkId,
  Photo,
  SetupSetting,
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
import { Crane } from './crane';
import { Drawbridge } from './drawbridge';
import { emptyJobStats } from './job-stats';
import { sweepRoad } from './convoy-path';
import { NO_TARGETS, describeMachine, describeUse, findTargets, nearest, nearestBolted, stationNear, targetIdOf } from './interactions';
import type { Surroundings, UseTarget } from './interactions';
import type { DayRecord, MatchRecord } from './match-log';
import { createReport } from './match-report';
import { NpcCrew } from './npc';
import { SecretObjectives } from './objectives';
import { NORMAL_FOOTING, Person, emptyStats } from './person';
import type { Footing, WorkKind } from './person';
import { Phone } from './phone';
import type { Piece } from './piece';
import { Riders } from './riders';
import { Playground } from './playground';
import { setBounciness } from './piece';
import { Piers, buildDecor, buildTerrain } from './scenery';
import type { DecorBody } from './scenery';
import { Seagull } from './seagull';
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
  matchEnded?(record: MatchRecord): void;
  /** Album du jour, vide tant que la journée n'est pas finie. */
  photosChanged?(photos: Photo[]): void;
  careerChanged?(playerId: string, career: Career): void;
}

const BOT_NAMES = ['Gwenaël', 'Maëlle', 'Yann', 'Soizic', 'Erwan', 'Nolwenn', 'Loïc'];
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

const GUARDED_NEWS = 'Deux convois sur deux : la mairie a payé un gardien cette nuit, et rallonge la journée.';

type ChanceEvent = 'wind' | 'activists' | 'cancelled';

export class Game {
  private readonly players = new Map<string, Person>();
  private readonly lastPrivate = new Map<string, string>();
  private world!: RAPIER.World;
  private readonly bots = new Map<string, BotBrain>();
  /** Qui a bricolé chaque attache, du premier au dernier : visible de tous, donc utilisable par les bots pour voter. */
  private readonly workers = new Map<string, string[]>();
  /** Première attache serrée par quelqu'un à avoir lâché pendant le test du jour. */
  private firstBreak: string | null = null;
  private clue: string | null = null;
  private settings: MatchSettings = DEFAULT_MATCH_SETTINGS;
  /** Feuille de route du jour, puis des jours passés, pour le journal des parties. */
  private days: DayRecord[] = [];
  private blueprintChoice: BlueprintId | 'random' = 'random';
  private biomeChoice: BiomeId | 'random' = 'random';
  private crane: Crane | null = null;
  private seagull!: Seagull;
  private phone!: Phone;
  private objectives!: SecretObjectives;
  private photos: Photo[] = [];
  /** Qui a payé un coup bas aujourd'hui, dans l'ordre. */
  private payments: string[] = [];
  /** Règles du lundi matin, jour par jour. */
  private mondayRules: MondayRuleId[][] = [];
  private footing: Footing = NORMAL_FOOTING;
  private meetingIn = 0;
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
    if (blueprint) this.blueprintChoice = blueprint;
    this.prepareMatch();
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
      settings: this.settings,
      blueprintChoice: this.blueprintChoice,
      biomeChoice: this.biomeChoice,
      mondayRules: this.rulesToday,
      isPhoneRinging: this.phone.isRinging,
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
      clue: this.clue,
      result: this.result,
    };
  }

  get entityInfos(): EntityInfo[] {
    return [...this.allEntities()].map(({ info }) => info);
  }

  get frame(): { transforms: EntityTransform[]; poses: Record<string, Pose>; looks: Record<string, [number, number]>; timeLeft: number | null; stress: number[]; wind: number; piers: number[]; lift: number; crane: CraneFrame | null; duel: number | null; cannonPower: number | null } {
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
      crane: this.crane?.frame.map(round) as CraneFrame | undefined ?? null,
      duel: this.campLife.duel === null ? null : round(this.campLife.duel),
      cannonPower: this.campLife.cannonPower === null ? null : round(this.campLife.cannonPower),
    };
  }

  // --- Commandes des joueurs ---------------------------------------------------

  /** Retourne false si la partie est pleine. */
  addPlayer(id: string, name: string, isBot = false, career: Career = { stats: emptyCareerStats(), hat: 'job' }): boolean {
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
        away: false,
        ready: false,
        suspended: false,
        held: null,
        hat: career.hat,
        title: isBot ? '' : titleOf(career.stats),
      },
      slot,
    );
    person.career = career;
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
    this.crane?.leave(person);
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
      this.settings = DEFAULT_MATCH_SETTINGS;
      this.blueprintChoice = this.biomeChoice = 'random';
      this.sizeChoice = 'auto';
      this.prepareMatch();
    }
    this.fitBridgeToCrew();
    this.publishAll();
  }

  /** Connexion perdue ou retrouvée. L'absent reste planté là, et personne ne l'attend pour commencer. */
  setAway(id: string, isAway: boolean): void {
    const person = this.players.get(id);
    if (!person) return;
    person.info.away = isAway;
    person.intent = IDLE_INTENT;
    this.lastPrivate.delete(id);
    if (isAway) this.startIfReady();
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
      this.prepareMatch();
      this.publishAll();
      return;
    }
    if (this.phase !== 'lobby' && this.phase !== 'build') return;
    person.info.ready = !person.info.ready;
    this.startIfReady();
    this.publishState();
  }

  private startIfReady(): void {
    const present = this.humans.filter((person) => !person.info.away);
    if (present.length === 0 || !present.every((person) => person.info.ready)) return;
    if (this.phase === 'lobby') this.startMatch();
    else if (this.phase === 'build') this.startTest();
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

  /** Un réglage du menu de partie. Les choix ont déjà été validés par le protocole. */
  setup(setting: SetupSetting, choice: string): void {
    if (this.phase !== 'lobby') return;
    switch (setting) {
      case 'blueprint':
        this.blueprintChoice = choice as typeof this.blueprintChoice;
        this.changeLevel(this.blueprintChoice === 'random' ? this.randomBlueprint() : this.blueprintChoice);
        break;
      case 'biome':
        this.biomeChoice = choice as typeof this.biomeChoice;
        this.biome = this.biomeChoice === 'random' ? this.randomBiome() : this.biomeChoice;
        break;
      case 'size':
        this.sizeChoice = choice as SizeChoice;
        this.fitBridgeToCrew();
        break;
      case 'practiceRole':
        // Choisir son camp gâcherait une vraie partie : réservé à l'humain seul avec des bots.
        if (this.humans.length === 1) this.practiceRole = choice as PracticeRole;
        break;
      default:
        this.settings = withOption(this.settings, setting, choice);
    }
    this.publishAll();
  }

  setHat(id: string, hat: HeadwearId): void {
    const person = this.players.get(id);
    const spec = HEADWEAR.find((item) => item.id === hat);
    if (!person || !spec || !isUnlocked(spec, person.career.stats)) return;
    person.info.hat = hat;
    person.career = { ...person.career, hat };
    this.events.careerChanged?.(id, person.career);
    this.publishState();
  }

  private get wantedSize(): BridgeSize {
    return this.sizeChoice === 'auto' ? bridgeSizeFor(this.players.size) : this.sizeChoice;
  }

  /** Allonge ou raccourcit le pont quand l'équipe change. La berge du camp ne bouge pas : chacun y reste où il est. */
  private fitBridgeToCrew(): void {
    if (this.phase === 'lobby' && this.level.size !== this.wantedSize) this.changeLevel(this.level.blueprint.id);
  }

  /** Reconstruit le chantier sans renvoyer personne à son point de départ. */
  private changeLevel(blueprint: BlueprintId): void {
    const { goals } = this;
    const { track, record } = this.campLife;
    const before = [...this.players.values()].map((person) => ({
      person,
      position: { ...person.position },
      ready: person.info.ready,
    }));
    this.resetMatch(blueprint);
    this.goals = goals;
    this.campLife.track = track;
    this.campLife.record = record;
    for (const { person, position, ready } of before) {
      person.body.setTranslation(position, true);
      person.info.ready = ready;
    }
  }

  // --- Primes, photos, coups bas offerts -------------------------------------------

  choosePerk(id: string, perk: PerkId): void {
    const person = this.players.get(id);
    if (!person || !this.objectives.takePerk(person, perk)) return;
    person.perks.push(perk);
    if (perk === 'insurance') person.hasInsurance = true;
    else if (perk === 'bribe') person.voteWeight = 2;
    else if (perk === 'letter') {
      const { length } = this.payments;
      this.events.notice(id, length === 0 ? 'La lettre dit : « Rien de louche aujourd’hui. » Signé : un ami.' : `La lettre dit : « ${length} coup${length > 1 ? 's' : ''} bas payé${length > 1 ? 's' : ''} aujourd’hui. » Signé : un ami.`);
    } else if (this.phase === 'build') this.applyDailyPerk(person, perk);
    else {
      person.morningPerks.push(perk);
      this.events.notice(id, `${getPerk(perk).name} : ce sera pour demain matin.`);
    }
  }

  /** Primes qui n'ont de sens que sur le chantier. */
  private applyDailyPerk(person: Person, perk: PerkId): void {
    if (perk === 'thermos') person.boostSeconds = Math.max(person.boostSeconds, THERMOS_SECONDS);
    if (perk === 'keys') person.inspectionsLeft += 2;
  }

  /** Une photo par jour et par personne, dévoilée au vote. */
  takePhoto(id: string, image: string): void {
    const person = this.players.get(id);
    if (!person || !this.canPhotograph(person)) return;
    person.hasPhotographed = true;
    const seconds = Math.max(0, Math.ceil(this.timeLeft ?? 0));
    const caption = this.phase === 'test' ? 'pendant le test' : `à ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} de la fin`;
    this.photos.push({ by: person.info.name, caption, image });
    this.events.fx('flash', person.position);
    this.events.notice(id, 'Clic ! Tout le monde verra ta photo ce soir.');
  }

  private canPhotograph(person: Person): boolean {
    return (this.phase === 'build' || this.phase === 'test') && !person.hasPhotographed && !person.info.suspended;
  }

  /** Lundi matin, « tous suspects » : un coup bas gratuit, même pour les saints. */
  private useGift(person: Person): void {
    const { gift, info } = person;
    if (!gift) return;
    const spec = SABOTAGES.find((item) => item.id === gift);
    if (!spec) return;
    person.gift = null;
    this.payments.push(info.id);
    this.record('sabotage', `${info.name} a utilisé son coup bas offert : ${spec.name}.`);
    this.applyInstantSabotage(person, gift);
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
    this.today?.sabotages.push(spec.id);
    this.payments.push(person.info.id);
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
    if (this.phase === 'build') this.updateSite([...this.players.values()]);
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
      person.move(this.world, this.wind, this.footing);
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

  /** Ce qui vit sa vie pendant le chantier : grue, mouette, téléphone, objectifs, réunions. */
  private updateSite(people: Person[]): void {
    if (this.crane) {
      const isGuided = people.some((person) => person.work?.kind === 'crank' && person.work.targetId === 'hook');
      this.crane.update(isGuided, people);
    }
    this.seagull.update(people);
    this.phone.update();
    this.objectives.update(people, this.bridge);
    if (!this.hasRule('meeting')) return;
    this.meetingIn -= DT;
    if (this.meetingIn <= 0) this.gatherEveryone(people);
  }

  /** Réunion surprise : tout le monde au même endroit, tout de suite, sans explication. */
  private gatherEveryone(people: readonly Person[]): void {
    this.meetingIn = MONDAY.meetingSeconds;
    const center = { x: -20 - this.random() * 8, z: (this.random() - 0.5) * 3 };
    people.forEach((person, i) => {
      this.crane?.leave(person);
      person.swimSeconds = 0;
      person.work = null;
      const angle = (i / people.length) * Math.PI * 2;
      person.body.setTranslation({ x: center.x + Math.cos(angle) * 1.5, y: 1.2, z: center.z + Math.sin(angle) * 1.5 }, true);
      person.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    });
    this.events.fx('teleport', { ...center, y: 1 });
    this.events.announce('Réunion !', 'Ça aurait pu être un mail.');
  }

  private act(person: Person): void {
    if (person.stance === 'crane') {
      person.work = null;
      if (person.justPressed('drop')) this.crane?.leave(person);
      else if (person.justPressed('use')) this.crane?.toggleHook([...this.players.values()]);
      return;
    }
    if (person.gift && person.justPressed('sabotage')) this.useGift(person);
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
        person.work = { kind: 'crank', targetId: id, needsPartner: kind === 'winch', elapsed: 0, duration: WINCH.seconds };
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
      case 'crane':
        this.crane?.board(person);
        return true;
      case 'phone':
        this.phone.answer(person, { bridge: this.bridge, people: [...this.players.values()], payments: this.payments, random: this.random });
        this.events.announce('Allô ?', `${person.info.name} a décroché. Demandez-lui ce qu’on lui a dit.`);
        this.record('info', `${person.info.name} a répondu au téléphone.`);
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
    this.objectives.emoted(person, [...this.players.values()], this.level.gorge.left);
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
    this.workers.set(joint.def.id, [...(this.workers.get(joint.def.id) ?? []), person.info.id]);
    const place = describeJoint(joint.def);
    if (!isSabotage) {
      this.useMortar(person);
      this.bridge.bolt(joint);
      this.objectives.fixed(person);
      this.reward(person, 'bolted');
      this.publishState();
      return;
    }
    const spec = SABOTAGES.find((item) => item.id === person.tool);
    if (!spec) return;
    person.money -= spec.cost;
    this.today?.sabotages.push(spec.id);
    this.payments.push(person.info.id);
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
    if (this.today && !person.info.npc && this.phase !== 'lobby') this.today.falls++;
    this.dropPiece(person);
    const { shovedBy } = person;
    if (shovedBy && this.phase !== 'lobby') this.objectives.dunked(shovedBy.person);
    // Au camp et pour les PNJ, une chute n'est qu'une blague.
    if (person.info.npc || this.phase === 'lobby') person.respawn();
    else if (person.hasInsurance) {
      person.hasInsurance = false;
      person.respawn();
      this.events.notice(person.info.id, 'L’assurance a payé. Ta prime, elle, est partie avec.');
    }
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

  /** Deux personnes pour les gros travaux, sauf s'il ne reste qu'un ouvrier valide. Un déconnecté ne tourne rien. */
  private get requiredCrew(): number {
    const able = [...this.players.values()].filter((person) => !person.info.suspended && !person.info.away).length;
    return Math.max(1, Math.min(WINCH.crew, able));
  }

  private crewOn(targetId: string): number {
    return [...this.players.values()].filter((person) => person.work?.targetId === targetId).length;
  }

  /** Treuils et cabestans : même geste, à deux, chacun à son poste ou serrés au même. */
  private runMachines(): void {
    const crew = [...this.players.values()].filter((person) => person.work?.kind === 'crank' && person.work.targetId !== 'hook');
    const hasFullCrew = crew.length >= this.requiredCrew;
    for (const person of crew) if (person.work) person.work.needsPartner = !hasFullCrew;
    if (hasFullCrew && this.tick % CRANK_SOUND_TICKS === 0) {
      for (const person of crew) this.events.fx('crank', person.position);
    }
    if (this.phase === 'test') {
      this.drawbridge?.update(hasFullCrew);
      return;
    }
    if (this.piers.pending !== null) this.raisePier(this.piers.pending, hasFullCrew, crew);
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
        target.shovedBy = { person, seconds: SECRETS.blameSeconds };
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
      other.shovedBy = { person, seconds: SECRETS.blameSeconds };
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
      this.firstBreak ??= joint.def.id;
      this.events.fx('explosion', joint.def.position);
      this.record('break', `BOUM : ${describeJoint(joint.def)}.`);
      this.startSlowMotion();
      this.publishState();
    }
    const { broken, stress } = this.bridge.applyLoad(this.vehicle.body);
    this.stress = stress;
    for (const joint of broken) {
      const cause = joint.shoddy ? 'fixation foireuse' : joint.rustLevel > 0 ? 'rouille' : null;
      if (this.workers.has(joint.def.id)) this.firstBreak ??= joint.def.id;
      if (this.today) this.today.brokenJoints++;
      const worker = this.workers.get(joint.def.id)?.at(-1);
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
    let count = impostorCount(this.settings.impostors, candidates.length);
    const money = START_MONEY[this.settings.wallet];
    for (const person of candidates) person.money = 0;
    const [human] = this.humans;
    if (human && this.humans.length === 1 && this.practiceRole !== 'random') {
      // Entraînement : on place l'humain en tête ou hors de la liste des candidats.
      candidates.splice(candidates.indexOf(human), 1);
      if (this.practiceRole === 'impostor' && count > 0) {
        human.isImpostor = true;
        human.money = money;
        count--;
      }
    }
    for (let i = 0; i < count; i++) {
      const [impostor] = candidates.splice(Math.floor(this.random() * candidates.length), 1);
      if (!impostor) break;
      impostor.isImpostor = true;
      impostor.money = money;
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
    this.payments = [];
    this.photos = [];
    this.events.photosChanged?.([]);
    if (this.settings.mode === 'monday') this.mondayRules.push(drawMondayRules(day === MATCH.days ? 2 : 1, this.mondayRules.flat(), this.random));
    this.applyMondayRules();
    this.verdict = null;
    this.stress = [];
    this.debrief = null;
    this.isClockMoved = false;
    this.suspects = [];
    this.firstBreak = null;
    this.clue = null;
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
      person.hasPhotographed = false;
      for (const perk of person.morningPerks.splice(0)) this.applyDailyPerk(person, perk);
      person.gift = this.hasRule('suspects') ? this.drawGift() : null;
    }
    const { spans } = BRIDGE_SIZES[this.level.size];
    const planBonus = ((this.level.blueprint.extraSeconds * spans) / 3) * (day === 1 ? 1 : 0.5);
    const isFlawless = this.isContested && day === MATCH.days && this.crossings.every(Boolean);
    const bonus = (this.crossings.at(-1) ? MATCH.successBonusSeconds : 0) + (isFlawless ? MATCH.flawlessBonusSeconds : 0) + planBonus;
    const duration = (MATCH.buildSeconds(this.players.size, day, spans) + bonus) * DAY_LENGTH[this.settings.dayLength];
    this.timeLeft = duration;
    const events: ChanceEvent[] = ['wind', 'activists', 'cancelled'];
    const kind = events[Math.floor(this.random() * events.length)];
    // Rien le premier jour : on laisse découvrir le chantier avant de le pourrir.
    const between = (from: number, to: number): number => duration * (from + this.random() * (to - from));
    this.phone.schedule(this.players.size > 1 ? between(PHONE.earliest, PHONE.latest) : null);
    this.seagull.schedule(this.random() < SEAGULL.chancePerDay ? between(SEAGULL.earliest, SEAGULL.latest) : null);
    this.objectives.startDay(day, [...this.players.values()], day < MATCH.days && this.hasVote());
    this.chanceEvent = day > 1 && kind ? { kind, atTimeLeft: duration * (0.4 + this.random() * 0.3) } : null;

    const damage = isFlawless ? MATCH.guardedNight : MATCH.nightDamage[day - 1];
    if (damage) this.bridge.sufferNight(damage, this.random);
    const touched = this.bridge.startDay(day > 1 ? MATCH.naturalDefects : 0, this.random);
    for (const joint of touched) this.record('nature', `La pluie a rouillé : ${describeJoint(joint.def)}.`);
    const { id: convoy, name, tons, quirk } = this.vehicleSpec;
    this.days.push({ day, convoy, hasCrossed: false, secondsLeft: 0, sabotages: [], falls: 0, brokenJoints: 0, votes: null });
    this.yard.startDay();
    const morning = day === 1 ? `${this.level.blueprint.steps.join('. ')}.` : isFlawless ? GUARDED_NEWS : (MORNING_NEWS[day] ?? '');
    const [rule] = this.rulesToday;
    if (rule) this.events.announce(`Jour ${day} : ${this.rulesToday.map((id) => getMondayRule(id).name).join(' + ')}`, `${name}, ${tons} tonnes. ${this.rulesToday.map((id) => getMondayRule(id).description).join(' ')}`);
    else this.events.announce(`Jour ${day} : ${name}`, `${tons} tonnes. ${quirk} ${morning}`);
    this.publishAll();
  }

  private startTest(): void {
    this.phase = 'test';
    if (this.today) this.today.secondsLeft = Math.max(0, Math.round(this.timeLeft ?? 0));
    this.timeLeft = null;
    this.windSeconds = 0;
    this.plansHiddenSeconds = 0;
    this.chanceEvent = null;
    this.npcs.clear();
    this.crane?.shutDown();
    this.seagull.clear();
    this.phone.hangUp();
    this.objectives.endWork([...this.players.values()]);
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
    if (success) this.objectives.crossed([...this.players.values()].filter((person) => person.seat !== null));
    this.events.photosChanged?.(this.photos);
    this.crossings = [...this.crossings, success];
    this.record('info', this.verdictText(success));
    this.slowSeconds = 0;
    if (this.today) this.today.hasCrossed = success;
    const isShutDown = this.isContested && this.day < MATCH.days && this.sunkCount >= MATCH.sunkLimit;
    if (this.day >= MATCH.days || isShutDown) this.endMatch(success, isShutDown);
    else {
      if (!success && this.isContested) this.rewardSinking();
      this.phase = 'vote';
      this.votes.clear();
      this.timeLeft = this.hasVote() ? MATCH.voteSeconds : MATCH.debriefSeconds;
      this.debrief = this.verdictText(success);
    }
    this.publishState();
  }

  private endMatch(success: boolean, isShutDown: boolean): void {
    this.phase = 'result';
    this.timeLeft = null;
    const people = [...this.players.values()];
    this.result = createReport(people, { success, isShutDown, secrets: this.objectives.achieved }, this.log);
    this.updateCareers(success);
    const { humans } = this;
    this.events.jobsWon?.(humans.filter((person) => person.isImpostor !== success).map((person) => person.info.job));
    this.events.matchEnded?.({
      humans: humans.length,
      bots: this.bots.size,
      impostors: people.filter((person) => person.isImpostor).length,
      blueprint: this.level.blueprint.id,
      biome: this.biome,
      size: this.level.size,
      settings: this.settings,
      winner: this.result.winner,
      mondayRules: this.mondayRules,
      days: this.days,
    });
  }

  /** Ajoute la partie au CV de chaque humain, et annonce les chapeaux gagnés. */
  private updateCareers(success: boolean): void {
    const crossed = this.crossings.filter(Boolean).length;
    for (const person of this.humans) {
      const before = person.career.stats;
      const { placed, bolted, falls, rides, rescues, gulls, secrets, votesRight, votesWrong } = person.stats;
      const hasWon = person.isImpostor !== success;
      const hasBetrayed = person.isImpostor && hasWon;
      const gains = {
        ...emptyCareerStats(),
        ...{ placed, bolted, falls, rides, rescues, gulls, secrets, votesRight, votesWrong },
        matches: 1,
        wins: Number(hasWon),
        convoysCrossed: crossed,
        convoysSunk: this.crossings.length - crossed,
        betrayals: Number(person.isImpostor),
        betrayalsWon: Number(hasBetrayed),
        perfectBetrayals: Number(hasBetrayed && !person.wasSuspended),
        mondays: Number(hasWon && this.settings.mode === 'monday'),
      };
      const stats = { ...before };
      for (const id of CAREER_STAT_IDS) stats[id] += gains[id];
      person.career = { ...person.career, stats };
      person.info.title = titleOf(stats);
      this.events.careerChanged?.(person.info.id, person.career);
      for (const spec of HEADWEAR) {
        if (isUnlocked(spec, stats) && !isUnlocked(spec, before)) this.events.notice(person.info.id, `Chapeau débloqué : ${spec.name}. Il t’attend au camp.`);
      }
    }
  }

  private get rulesToday(): MondayRuleId[] {
    return this.mondayRules[this.day - 1] ?? [];
  }

  private hasRule(id: MondayRuleId): boolean {
    return this.phase !== 'lobby' && this.rulesToday.includes(id);
  }

  private applyMondayRules(): void {
    const has = (id: MondayRuleId): boolean => this.rulesToday.includes(id);
    this.footing = { grip: has('ice') ? MONDAY.grip : 1, isBouncy: has('bouncy'), carry: has('giant') ? MONDAY.giantCarry : 1 };
    this.world.gravity = { x: 0, y: PHYSICS.gravity * (has('moon') ? MONDAY.gravity : 1), z: 0 };
    this.meetingIn = MONDAY.meetingSeconds;
    if (this.settings.mode !== 'monday') return;
    this.bridge.isBouncy = has('bouncy');
    for (const { body } of this.decor) setBounciness(body.collider(0), has('bouncy'));
  }

  private drawGift(): SabotageId {
    const instant = SABOTAGES.filter((spec) => spec.mode === 'instant');
    return instant[Math.floor(this.random() * instant.length)]?.id ?? 'soap';
  }

  private get today(): DayRecord | undefined {
    return this.days.at(-1);
  }

  private get sunkCount(): number {
    return this.crossings.filter((hasCrossed) => !hasCrossed).length;
  }

  /** Chaque convoi pèse sur la suite. Sans traître en face, la règle punirait juste des débutants. */
  private get isContested(): boolean {
    return this.settings.rule === 'every' && [...this.players.values()].some((person) => person.isImpostor);
  }

  /** Un convoi à l'eau paie l'imposteur, mais laisse une trace : attaquer tôt doit rester un pari. */
  private rewardSinking(): void {
    for (const person of this.players.values()) {
      if (!person.isImpostor) continue;
      person.money = Math.min(WALLET.max, person.money + MATCH.sunkPrize);
      this.events.notice(person.info.id, `Beau plongeon. Ton commanditaire ajoute ${MATCH.sunkPrize} 💰.`);
    }
    this.clue = this.investigate();
  }

  /** Deux noms pour la première fixation qui a lâché. L'un des deux au moins y a touché. */
  private investigate(): string {
    const workers = [...new Set(this.firstBreak ? (this.workers.get(this.firstBreak) ?? []) : [])].filter((id) => this.players.has(id));
    const last = workers.at(-1);
    if (!last) return 'Le pont est tombé là où personne n’avait rien fixé. Il n’était tout simplement pas fini.';
    const others = workers.length > 1 ? workers.slice(0, -1) : [...this.players.keys()].filter((id) => id !== last);
    const other = others[Math.floor(this.random() * others.length)];
    const names = [last, other].flatMap((id) => (id ? (this.players.get(id)?.info.name ?? []) : []));
    // Toujours dans le même ordre, sinon le premier cité serait le coupable.
    return `La première fixation à lâcher est passée entre les mains de ${names.sort((a, b) => a.localeCompare(b)).join(' ou de ')}.`;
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
      tally.set(choice, (tally.get(choice) ?? 0) + (this.players.get(id)?.voteWeight ?? 1));
    }
    for (const [id, choice] of this.votes) {
      const [voter, accused] = [this.players.get(id), choice === null ? undefined : this.players.get(choice)];
      if (!voter) continue;
      voter.voteWeight = 1;
      if (!accused || accused === voter) continue;
      voter.stats[accused.isImpostor ? 'votesRight' : 'votesWrong']++;
      this.objectives.accused(accused);
    }
    const [first, second] = [...tally].sort((a, b) => b[1] - a[1]);
    if (this.today) {
      const count = (isWanted: (person: Person | null) => boolean): number =>
        [...tally].reduce((sum, [id, votes]) => sum + (isWanted(id === null ? null : (this.players.get(id) ?? null)) ? votes : 0), 0);
      this.today.votes = {
        right: count((person) => person?.isImpostor === true),
        wrong: count((person) => person?.isImpostor === false),
        blank: count((person) => person === null),
      };
    }
    const target = first && first[0] !== null && first[1] > (second?.[1] ?? 0) ? this.players.get(first[0]) : null;
    if (!target) return;
    target.info.suspended = true;
    target.wasSuspended = true;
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
    return success ? `${name} a traversé en un seul morceau.` : `${name} n’a jamais atteint l’autre rive.`;
  }

  /** Partie suivante : ce qui a été laissé au hasard est retiré au sort, le reste ne bouge pas. */
  private prepareMatch(): void {
    this.biome = this.biomeChoice === 'random' ? this.randomBiome() : this.biomeChoice;
    this.resetMatch(this.blueprintChoice === 'random' ? this.randomBlueprint() : this.blueprintChoice);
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
    this.crane = Crane.create(this.level, this.bridge, {
      fx: (kind, position) => this.events.fx(kind, position),
      notice: (person, text) => this.events.notice(person.info.id, text),
      hit: (victim, operator) => {
        this.dropPiece(victim);
        if (operator) victim.shovedBy = { person: operator, seconds: SECRETS.blameSeconds };
      },
      placed: (operator) => {
        if (operator) this.reward(operator, 'placed');
      },
      changed: () => this.publishAll(),
    });
    this.seagull = new Seagull(this.world, this.bridge, this.level.area.halfDepth, this.random, {
      fx: (kind, { x, y, z }) => this.events.fx(kind, { x, y, z }),
      snatch: (victim) => {
        this.releaseHands(victim);
        this.events.notice(victim.info.id, 'Une mouette vient de te braquer.');
      },
      scaredBy: (person) => {
        person.stats.gulls++;
        this.events.notice(person.info.id, 'Mouette chassée. Elle reviendra, avec sa famille.');
      },
      announce: (title, text) => this.events.announce(title, text),
      changed: () => this.publishAll(),
    });
    const booth = this.level.stations.find((station) => station.kind === 'phone');
    this.phone = new Phone(booth?.position ?? { x: 0, y: 0, z: 0 }, {
      fx: (kind, position) => this.events.fx(kind, position),
      changed: () => this.publishState(),
    });
    this.objectives = new SecretObjectives(this.random, (person) => {
      this.events.fx('goal', person.position);
      this.events.notice(person.info.id, 'Objectif secret réussi ! Choisis ta prime.');
    });
    this.mondayRules = [];
    this.footing = NORMAL_FOOTING;
    this.payments = [];
    this.photos = [];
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
    this.workers.clear();
    this.firstBreak = null;
    this.clue = null;
    this.days = [];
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
      person.stats = emptyStats();
      person.wasSuspended = person.hasInsurance = person.hasPhotographed = false;
      person.voteWeight = 1;
      person.perks = [];
      person.morningPerks = [];
      person.gift = null;
      person.shovedBy = null;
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
      isPhoneRinging: this.phone.isRinging,
      crane: this.crane,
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
      get crane() {
        return game.crane;
      },
      get isDuelOpen() {
        return game.campLife.isDuelOpen;
      },
      get isDecisive() {
        return game.day === MATCH.days || (game.isContested && game.sunkCount >= MATCH.sunkLimit - 1);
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
    if (this.seagull.body) yield { info: this.seagull.info, body: this.seagull.body, yaw: this.seagull.yaw };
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
      ...this.objectives.viewOf(person),
      perks: person.perks,
      call: this.phone.callOf(person),
      gift: person.gift,
      canPhotograph: this.canPhotograph(person),
      crane: person.stance === 'crane' && this.crane ? this.crane.view : null,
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
