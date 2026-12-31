import {
  CRANE,
  GORGE,
  HIGH_FIVE,
  IDLE_INTENT,
  FIRE_BARREL,
  HUMAN_CANNON,
  ITEMS,
  MATCH,
  PHYSICS,
  PLAYGROUND,
  SABOTAGES,
  SOAP,
  STATION_REACH,
  TAVERN,
  WORK,
  distance2d,
} from '@pont/shared';
import type { ItemId, JointDef, Phase, PlayerIntent, SabotageId, SlotDef, StationDef, StationKind } from '@pont/shared';
import type { Bridge, JointState } from './bridge';
import type { Crane } from './crane';
import { nearest } from './interactions';
import type { Person } from './person';
import type { Piece } from './piece';
import type { Vehicle } from './vehicle';
import type { Yard } from './yard';

/**
 * Ce qu'un bot perçoit et peut faire : rien de plus qu'un joueur. En particulier, il ne lit
 * jamais l'état caché d'un boulon, seulement son apparence.
 */
export interface BotWorld {
  readonly phase: Phase;
  readonly day: number;
  readonly bridge: Bridge;
  readonly yard: Yard;
  readonly plansHidden: boolean;
  readonly people: readonly Person[];
  readonly vehicle: Vehicle | null;
  readonly hasSunkenPier: boolean;
  readonly isBoatComing: boolean;
  readonly boatZ: number;
  readonly isDuelOpen: boolean;
  readonly crane: Crane | null;
  /** Dernières personnes vues à bricoler les attaches qui ont cédé. */
  /** Le convoi de ce soir peut terminer la partie. */
  readonly isDecisive: boolean;
  readonly suspects: readonly string[];
  random(): number;
  buy(sabotage: SabotageId): void;
  vote(targetId: string | null): void;
  /** Tâches déjà prises, partagées entre tous les bots. */
  readonly claims: Set<string>;
}

type Routine = Generator<undefined, void, undefined>;

const DT = 1 / PHYSICS.tickRate;
const BANK_X = -14;
const CAREFUL_SPEED = 0.3;
/** Là où un saboteur lâche son cabestan : trop tard pour réagir. */
const CRAMP_Z = 9;
const TWO_PERSON_PATIENCE = 14;
const GLANCE_RADIUS = 6;
/** En dessous, il sera sorti avant qu'on arrive. */
const RESCUE_WORTH_SECONDS = 4;
/** En dessous de cette vitesse en solo, un coup de main vaut le détour. */
const WORTH_HELPING = 0.5;

/** Cerveau d'un bot : une suite de tâches écrites comme un script, avancée d'un pas à la fois. */
export class BotBrain {
  private routine: Routine | null = null;
  private routineKey = '';
  private readonly held = new Set<string>();

  constructor(
    readonly person: Person,
    private readonly world: BotWorld,
  ) {}

  /** À appeler avant chaque pas de simulation. */
  update(): void {
    const key = `${this.world.phase}:${this.world.day}`;
    if (key !== this.routineKey) {
      this.routineKey = key;
      this.releaseClaims();
      this.routine = this.plan();
    }
    if (this.routine?.next().done) this.routine = null;
    if (!this.routine) this.stop();
    this.glance();
    this.returnHighFive();
  }

  /** Un humain fête à côté ? On ne laisse pas une main en l'air. */
  private returnHighFive(): void {
    if (this.person.isEmoting || this.person.highFiveCooldown > 0) return;
    const isInvited = this.world.people.some(
      (other) => !other.info.bot && !other.info.npc && other.isEmoting && this.distanceTo(other.position) < HIGH_FIVE.reach,
    );
    if (isInvited) this.person.intent = { ...this.person.intent, emote: true };
  }

  /** À l'arrêt, un bot regarde le collègue le plus proche. Ça ne veut pas dire qu'il le soupçonne. */
  private glance(): void {
    const { person } = this;
    if (Math.hypot(person.intent.moveX, person.intent.moveZ) > 0.1 || person.work) return;
    const friend = nearest(
      this.world.people.filter((other) => other !== person),
      (other) => this.distanceTo(other.position),
      GLANCE_RADIUS,
    );
    if (!friend) return;
    const { x, z } = friend.position;
    person.intent = { ...person.intent, look: { yaw: Math.atan2(x - person.position.x, z - person.position.z), pitch: 0 } };
  }

  releaseClaims(): void {
    for (const id of this.held) this.world.claims.delete(id);
    this.held.clear();
  }

  private *plan(): Routine {
    switch (this.world.phase) {
      case 'build':
        while (true) {
          yield* this.pause(0.3 + this.world.random() * 0.9);
          if (!this.person.info.suspended) yield* this.doOneJob();
        }
      case 'test':
        yield* this.watchTest();
        return;
      case 'vote':
        yield* this.pause(2 + this.world.random() * 5);
        this.world.vote(this.chooseSuspect());
        return;
      case 'lobby':
        while (true) yield* this.goofAround();
      default:
        this.stop();
    }
  }

  // --- Chantier ------------------------------------------------------------------

  private *doOneJob(): Routine {
    const { person, world } = this;
    if (person.piece) {
      yield* this.press('drop');
      return;
    }
    if (yield* this.saveSwimmer()) return;
    if (person.isImpostor && (yield* this.betray())) return;
    if (yield* this.helpCarrier()) return;
    if (world.hasSunkenPier && (yield* this.holdMachine(['winch'], () => world.hasSunkenPier, 30))) return;
    if (world.crane?.nextSlot && !world.crane.operator && (yield* this.operateCrane(world.crane))) return;
    if (yield* this.fixSomething()) return;
    if (yield* this.placeSomething()) return;
    if (yield* this.inspectSomething()) return;
    // Plus rien à faire : on traîne d'un air occupé.
    yield* this.walkTo(-16 - world.random() * 6, (world.random() - 0.5) * 5, 0.8);
  }

  /** Au camp, on fait connaissance : taverne, foot, trampoline, baril, canon. */
  private *goofAround(): Routine {
    const { random, people, isDuelOpen } = this.world;
    const { trampoline, campfire } = PLAYGROUND;
    const { counter, duelTable } = TAVERN;
    const mood = random();
    // Quelqu'un attend au bras de fer : un bot fier ne résiste pas longtemps.
    if (isDuelOpen && random() < 0.7) yield* this.armWrestle(duelTable.x + 1.6, duelTable.z + 0.9);
    else if (mood < 0.2) {
      yield* this.walkTo(counter.x + (random() - 0.5) * 3, counter.z + 1.3, 0.5);
      yield* this.press('use');
      yield* this.walkTo(counter.x + (random() - 0.5) * 6, counter.z + 2.6, 0.6);
      yield* this.pause(1 + random() * 2);
      yield* this.press('use');
    } else if (mood < 0.35) {
      const angle = random() * Math.PI * 2;
      yield* this.walkTo(FIRE_BARREL.x + Math.cos(angle) * 1.6, FIRE_BARREL.z + 0.8 + Math.sin(angle), 0.5);
      yield* this.press('use');
      yield* this.pause(3 + random() * 4);
    } else if (mood < 0.5) {
      yield* this.walkTo(trampoline.x, trampoline.z, 0.7);
      yield* this.pause(2 + random() * 3);
    } else if (mood < 0.7) {
      // Une course autour du terrain ; si le ballon est sur le chemin, tant pis pour lui.
      yield* this.walkTo(-52 - random() * 4, 5 + random() * 4, 0.8);
      yield* this.walkTo(-61, 6.8, 0.8);
    } else if (mood < 0.8) {
      yield* this.walkTo(HUMAN_CANNON.x - 0.6, HUMAN_CANNON.z + 1.6, 0.5);
      yield* this.press('use');
      yield* this.pause(2 + random() * 2);
      if (this.person.stance === 'cannon') yield* this.press('use');
      yield* this.pause(3);
    } else if (mood < 0.9) {
      const angle = random() * Math.PI * 2;
      yield* this.walkTo(campfire.x + Math.cos(angle) * 1.6, campfire.z + Math.sin(angle) * 1.4, 0.5);
      yield* this.pause(1.5 + random() * 3);
    } else {
      const friend = people[Math.floor(random() * people.length)];
      if (friend && friend !== this.person) yield* this.walkTo(friend.position.x - 1.3, friend.position.z, 0.7);
    }
    if (random() < 0.5) {
      this.act({ emote: true });
      yield;
      yield* this.pause(1.6);
    }
    yield* this.pause(0.4 + random());
  }

  private *armWrestle(x: number, z: number): Routine {
    yield* this.walkTo(x, z, 0.5);
    yield* this.press('use');
    const strength = 0.12 + this.world.random() * 0.1;
    for (let t = 0; t < 14 && this.person.stance === 'duel'; t += DT) {
      // Un appui de temps en temps, jamais deux pas de suite.
      this.act({ use: !this.person.intent.use && this.world.random() < strength });
      yield;
    }
    if (this.person.stance) {
      this.act({ jump: true });
      yield;
    }
  }

  /** Quelqu'un peine seul sous une poutre : l'aider passe avant tout, surtout si c'est un humain. */
  private *helpCarrier(): Generator<undefined, boolean, undefined> {
    const carrier = this.world.people.find(
      ({ info, piece, partner, position }) =>
        piece &&
        ITEMS[piece.item].canShare &&
        ITEMS[piece.item].soloSpeed < WORTH_HELPING &&
        !partner &&
        info.job !== 'strongman' &&
        position.x < GORGE.leftX + 1 &&
        !this.world.claims.has(`help:${info.id}`),
    );
    if (!carrier || carrier === this.person) return false;
    const id = `help:${carrier.info.id}`;
    yield* this.claim(id, function* (this: BotBrain): Routine {
      for (let t = 0; t < 8 && carrier.piece && !carrier.partner; t += DT) {
        const { x, z } = carrier.position;
        // On prend la poutre par l'arrière, côté terre ferme.
        if (distance2d(this.person.position, { x: x - 2, z }) < 1) yield* this.press('use');
        else this.steer(x - 2, z);
        yield;
      }
      while (this.person.partner === carrier) {
        const { moveX, moveZ } = carrier.intent;
        const isAtEdge = this.person.position.x > this.reachableX() - 1.2;
        this.act({ moveX: isAtEdge ? Math.min(-0.6, moveX) : moveX, moveZ });
        yield;
      }
    });
    return true;
  }

  /** Prend un poste libre sur une machine à deux, et tient tant que ça sert à quelque chose. */
  private *holdMachine(kinds: StationKind[], isUseful: () => boolean, patience: number): Generator<undefined, boolean, undefined> {
    const post = this.world.bridge.level.stations.find((item) => kinds.includes(item.kind) && !this.isBusy(item.id));
    if (!post) return false;
    yield* this.returnToBank();
    yield* this.claim(post.id, function* (this: BotBrain): Routine {
      yield* this.goToStation(post);
      for (let t = 0; t < patience && isUseful(); t += DT) {
        // Un bloc posé demande de relâcher avant de recommencer.
        this.act({ use: !this.person.mustRelease });
        yield;
      }
    });
    return true;
  }

  /** Pilote la grue jusqu'au dernier bloc. Un bot est prudent ; ça ne protège pas ceux qui passent dessous. */
  private *operateCrane(crane: Crane): Generator<undefined, boolean, undefined> {
    const post = this.station('crane');
    const yard = this.station('hook');
    if (!post || !yard || this.isBusy(post.id)) return false;
    yield* this.returnToBank();
    yield* this.claim(post.id, function* (this: BotBrain): Routine {
      yield* this.goToStation(post);
      const isDriving = (): boolean => crane.operator === this.person;
      if (crane.operator !== null) return;
      yield* this.press('use');
      for (let t = 0; t < 120 && isDriving() && crane.nextSlot; t += DT) {
        const goal = crane.hasBlock ? crane.nextSlot.center : yard.position;
        const { x, y, z } = crane.position;
        // Viser avec le crochet, qui a toujours un temps de retard, ferait tourner le bloc en rond.
        const [dx, dz] = [goal.x - crane.trolleyPosition.x, goal.z - crane.trolleyPosition.z];
        const distance = Math.hypot(dx, dz);
        // On arrive en douceur : c'est le seul moyen de ne pas jouer au pendule.
        const pace = Math.min(1, distance / 4);
        const isAbove = Math.hypot(goal.x - x, goal.z - z) < (crane.hasBlock ? CRANE.placeReach * 0.8 : 1);
        const cruise = crane.hasBlock ? 4.2 : 3;
        const isReady = crane.hasBlock ? crane.view.canPlace && isAbove : crane.view.canGrab && isAbove;
        this.act({
          moveX: distance > 0.15 ? (dx / distance) * pace : 0,
          moveZ: distance > 0.15 ? (dz / distance) * pace : 0,
          jump: !isAbove && y < cruise,
          inspect: isAbove || y > cruise + 0.6,
          use: isReady && !this.person.intent.use,
        });
        yield;
      }
      if (isDriving()) yield* this.press('drop');
    });
    return true;
  }

  /** Un collègue barbote : on lance la bouée. Sauf si on préfère le regarder barboter. */
  private *saveSwimmer(): Generator<undefined, boolean, undefined> {
    const swimmer = this.world.people.find((other) => other.swimSeconds > RESCUE_WORTH_SECONDS);
    const buoy = this.station('buoy');
    if (!swimmer || !buoy || this.isBusy(buoy.id) || (this.person.isImpostor && this.world.random() < 0.6)) return false;
    yield* this.returnToBank();
    yield* this.claim(buoy.id, function* (this: BotBrain): Routine {
      yield* this.goToStation(buoy);
      for (let t = 0; t < 4 && swimmer.swimSeconds > 0; t += DT) {
        this.act({ use: true });
        yield;
      }
    });
    return true;
  }

  private *fixSomething(): Generator<undefined, boolean, undefined> {
    const joints = [...this.world.bridge.joints.values()].filter(({ def }) => this.canReach(def));
    const seized = joints.find(({ look, def }) => look === 'seized' && this.countOn(def.id) < 2);
    // Une fixation grippée se débloque à deux : on y va aussi quand quelqu'un y est déjà.
    if (seized) {
      const slot = this.countOn(seized.def.id) === 0 ? 'a' : 'b';
      yield* this.claim(`${seized.def.id}:${slot}`, function* (this: BotBrain): Routine {
        yield* this.fetchMortar();
        yield* this.workOn(seized.def, 'use', TWO_PERSON_PATIENCE, 'seized');
      });
      yield* this.emptyHands();
      return true;
    }
    const nextLoose = (): JointState | undefined =>
      [...this.world.bridge.joints.values()].find(
        ({ look, def }) => look === 'loose' && this.canReach(def) && !this.isBusy(def.id),
      );
    let loose = nextLoose();
    if (!loose) return false;
    if (!this.needsMortar) {
      const { def } = loose;
      yield* this.claim(def.id, () => this.workOn(def, 'use', WORK.seconds + 1, 'loose'));
      return true;
    }
    // Un seau sert plusieurs fois : on enchaîne les joints jusqu'à la dernière goutte.
    yield* this.claim(loose.def.id, () => this.fetchMortar());
    for (let i = 0; i < 6 && this.person.piece && loose; i++) {
      const { def } = loose;
      yield* this.claim(def.id, () => this.workOn(def, 'use', WORK.seconds + 1, 'loose'));
      loose = nextLoose();
    }
    yield* this.emptyHands();
    return true;
  }

  private get needsMortar(): boolean {
    return this.world.bridge.level.blueprint.fixing === 'mortar';
  }

  private *fetchMortar(): Routine {
    const mixer = this.station('mixer');
    if (!this.needsMortar || !mixer) return;
    yield* this.returnToBank();
    yield* this.goToStation(mixer);
    yield* this.press('use');
  }

  private *placeSomething(): Generator<undefined, boolean, undefined> {
    const { bridge, day, plansHidden } = this.world;
    // Sans plans, inutile de se charger : autant attendre ou bricoler ailleurs.
    if (plansHidden && this.person.info.job !== 'foreman') return false;
    const order = { pylon: 0, girder: 1, plank: 2, truss: 3, reel: 4, bucket: 4 };
    const slot = bridge.level.slots
      .filter((item) => (item.kind !== 'truss' || day >= MATCH.trussDay) && bridge.isAvailable(item) && !this.isBusy(item.id))
      .filter((item) => item.span <= bridge.walkableSpans && item.item !== 'container')
      .sort((a, b) => Number(a.kind === 'truss') - Number(b.kind === 'truss') || a.span - b.span || order[a.kind] - order[b.kind])[0];
    if (!slot) return false;
    yield* this.claim(slot.id, () => this.supplySlot(slot));
    return true;
  }

  private *supplySlot(slot: SlotDef): Routine {
    yield* this.returnToBank();
    if (slot.item === 'cable') {
      yield* this.takeFromPile('cableReel');
      yield* this.deliverTo('cannon');
      return;
    }
    if (slot.item === 'sawnDeck' && !this.world.yard.isInStock('sawnDeck')) {
      if (this.world.yard.isSawing || this.world.claims.has('saw-run')) {
        yield* this.pause(1);
        return;
      }
      yield* this.claim('saw-run', function* (this: BotBrain): Routine {
        yield* this.getLog();
        yield* this.deliverTo('saw');
      });
      return;
    }
    if (slot.item === 'log') yield* this.getLog();
    else if (this.world.bridge.level.piles.some((pile) => pile.item === slot.item)) yield* this.takeFromPile(slot.item);
    else yield* this.takeLoose(slot.item);
    if (this.person.piece?.item === slot.item) yield* this.carryTo(slot);
  }

  private *carryTo(slot: SlotDef): Routine {
    // Une pièce lourde attend un second porteur, mais pas éternellement.
    if (this.isStruggling) yield* this.pause(2.5, () => this.person.partner !== null);
    yield* this.walkTo(BANK_X, 0, 0.7);
    const nearX = Math.min(...slot.reachPoints.map((point) => point.x)) - 1.6;
    if (nearX > BANK_X) yield* this.walkTo(nearX, 0, 0.6);
    yield* this.walkTo(Math.max(nearX, BANK_X), Math.max(-1, Math.min(1, slot.side)) * 1.2, 0.5);
    yield* this.press('use');
    yield* this.emptyHands();
  }

  private get isStruggling(): boolean {
    const { piece, info } = this.person;
    return piece !== null && info.job !== 'strongman' && ITEMS[piece.item].soloSpeed < WORTH_HELPING;
  }

  private *takeFromPile(item: ItemId): Routine {
    const pile = this.world.bridge.level.piles.find((candidate) => candidate.item === item);
    if (!pile) return;
    const { position, size } = pile;
    yield* this.walkTo(position.x, position.z - Math.sign(position.z) * (size.z / 2 + 0.8));
    yield* this.press('use');
  }

  private *takeLoose(item: ItemId): Routine {
    const piece = this.findLoose(item);
    if (!piece) return;
    yield* this.claim(piece.id, function* (this: BotBrain): Routine {
      const { x, z } = piece.body.translation();
      yield* this.walkTo(x, z, 1.9);
      yield* this.press('use');
    });
  }

  private findLoose(item: ItemId): Piece | null {
    const pieces = [...this.world.bridge.pieces].filter(
      (piece) =>
        piece.item === item &&
        piece.mode === 'loose' &&
        !piece.isFragment &&
        piece.body.translation().y > -0.5 &&
        piece.body.translation().x < GORGE.leftX + 1 &&
        !this.world.claims.has(piece.id),
    );
    return pieces.sort((a, b) => this.distanceTo(a.body.translation()) - this.distanceTo(b.body.translation()))[0] ?? null;
  }

  /** Un tronc déjà à terre s'il y en a un, sinon on sort la hache. */
  private *getLog(): Routine {
    if (!this.findLoose('log')) {
      const { trees } = this.world.yard;
      const index = trees
        .map((tree, i) => ({ i, tree }))
        .filter(({ i, tree }) => tree.body && !this.isBusy(`tree-${i}`))
        .sort((a, b) => this.distanceTo(a.tree.position) - this.distanceTo(b.tree.position))[0]?.i;
      const tree = index === undefined ? undefined : trees[index];
      if (!tree) {
        yield* this.pause(1);
        return;
      }
      yield* this.claim(`tree-${index}`, function* (this: BotBrain): Routine {
        const { x, z } = tree.position;
        yield* this.walkTo(x + 1.2, z - Math.sign(z) * 0.6, 0.45);
        for (let t = 0; t < 6 && tree.body; t += DT) {
          this.act({ use: true });
          yield;
        }
        this.stop();
        yield* this.pause(1.8);
      });
    }
    yield* this.takeLoose('log');
  }

  private *deliverTo(kind: StationKind): Routine {
    const station = this.station(kind);
    if (!station || !this.person.piece) return;
    if (this.isStruggling) yield* this.pause(2.5, () => this.person.partner !== null);
    yield* this.goToStation(station);
    yield* this.pause(6, () => !this.world.yard.isSawing);
    yield* this.press('use');
    yield* this.emptyHands();
  }

  private *emptyHands(): Routine {
    if (this.person.piece) yield* this.press('drop');
  }

  private station(kind: StationKind): StationDef | undefined {
    return this.world.bridge.level.stations.find((item) => item.kind === kind);
  }

  /** Se place du côté de la route, à portée de la machine. */
  private *goToStation({ position, size }: StationDef): Routine {
    yield* this.walkTo(position.x, position.z - Math.sign(position.z) * (size.z / 2 + STATION_REACH * 0.55), 0.45);
  }

  private distanceTo(point: { x: number; z: number }): number {
    return distance2d(this.person.position, point);
  }

  private *inspectSomething(): Generator<undefined, boolean, undefined> {
    if (this.person.inspectionsLeft <= 0) return false;
    const candidates = [...this.world.bridge.joints.values()].filter(
      ({ look, def }) => look === 'bolted' && this.canReach(def) && !this.isBusy(def.id),
    );
    const joint = this.pick(candidates);
    if (!joint) return false;
    yield* this.claim(joint.def.id, function* (this: BotBrain): Routine {
      yield* this.workOn(joint.def, 'inspect', WORK.inspectSeconds + 0.6, 'bolted');
      if (!joint.knownBy.has(this.person.info.id)) return;
      yield* this.fetchMortar();
      yield* this.workOn(joint.def, 'use', WORK.seconds + 0.6, 'bolted');
      yield* this.emptyHands();
    });
    return true;
  }

  /** Va à une attache et maintient une touche tant qu'elle garde la même apparence. */
  private *workOn(def: JointDef, key: 'use' | 'inspect' | 'sabotage', seconds: number, look: JointState['look']): Routine {
    const { position, side } = def;
    // Toujours du côté du chantier : l'autre côté n'a peut-être pas encore de tablier.
    const x = position.x - 0.6;
    if (this.person.position.x > BANK_X) yield* this.walkTo(this.person.position.x, 0, 0.5);
    else yield* this.walkTo(BANK_X, 0, 0.7);
    yield* this.walkTo(x, 0, 0.5);
    yield* this.walkTo(x, side * 0.95, 0.35);
    for (let t = 0; t < seconds && this.world.bridge.joints.get(def.id)?.look === look; t += DT) {
      this.act({ [key]: true });
      yield;
    }
    this.stop();
    yield* this.pause(0.1);
  }

  // --- Trahison ------------------------------------------------------------------

  /** Le traître travaille pour de vrai, et glisse un sale coup de temps en temps. Retourne true s'il a agi. */
  private *betray(): Generator<undefined, boolean, undefined> {
    const { world, person } = this;
    if (world.random() > (world.isDecisive ? 0.55 : 0.22)) return false;
    // La rouille n'a d'effet que si elle a deux nuits devant elle.
    const affordable = SABOTAGES.filter(
      ({ id, cost }) => cost <= person.money && (id !== 'rust' || world.day === 1) && (id !== 'shoddy' || world.day > 1),
    );
    const choice = this.pick(affordable);
    if (!choice) return false;
    if (choice.mode === 'instant') {
      // Le savon se pose là où l'on passe, donc à l'entrée du pont.
      if (choice.id === 'soap') yield* this.walkTo(-14, (world.random() - 0.5) * 2, 0.6);
      world.buy(choice.id);
      return false;
    }
    const joint = this.pick(
      [...world.bridge.joints.values()].filter(
        ({ look, def, isLocked }) => look === 'bolted' && !isLocked && this.canReach(def) && !this.isBusy(def.id),
      ),
    );
    if (!joint) return false;
    world.buy(choice.id);
    yield* this.claim(joint.def.id, () => this.workOn(joint.def, 'sabotage', WORK.seconds + 0.4, 'bolted'));
    return true;
  }

  // --- Test et vote ----------------------------------------------------------------

  /** Regarde le convoi depuis la berge, ou monte dessus quand il passe. */
  private *watchTest(): Routine {
    if (this.world.isBoatComing) yield* this.liftBridge();
    const isReckless = this.world.random() < 0.45;
    if (this.person.position.x < 0) yield* this.walkTo(-17 - this.world.random() * 5, 2.2 + this.world.random() * 1.2, 0.6);
    if (!isReckless) return;
    for (let t = 0; t < 14 && this.person.seat === null; t += DT) {
      const convoy = this.world.vehicle?.body.translation();
      if (convoy && this.person.position.x < BANK_X && convoy.x < BANK_X && distance2d(this.person.position, convoy) < 3.2) {
        yield* this.press('use');
      }
      yield;
    }
  }

  /** Tient un cabestan jusqu'au passage du bateau. Un traître a parfois une crampe. */
  private *liftBridge(): Routine {
    const { world, person } = this;
    const hasCramp = person.isImpostor && world.random() < 0.4;
    const isUseful = (): boolean => world.isBoatComing && !(hasCramp && world.boatZ < CRAMP_Z);
    if (!person.info.suspended && (yield* this.holdMachine(['capstan'], isUseful, 40))) return;
    // Les deux postes sont pris : on reste à côté, au cas où.
    yield* this.pause(12, () => !world.isBoatComing);
  }

  /** Vote contre quelqu'un vu sur un boulon qui a lâché ; blanc s'il n'y a rien de concret. */
  private chooseSuspect(): string | null {
    const suspects = this.world.suspects.filter((id) => id !== this.person.info.id);
    return suspects.length > 0 && this.world.random() < 0.8 ? this.pick(suspects) : null;
  }

  // --- Gestes élémentaires -----------------------------------------------------------

  private act(intent: Partial<PlayerIntent>): void {
    this.person.intent = { ...IDLE_INTENT, ...intent };
  }

  private stop(): void {
    this.person.intent = IDLE_INTENT;
  }

  private *pause(seconds: number, isOver: () => boolean = () => false): Routine {
    for (let t = 0; t < seconds && !isOver(); t += DT) {
      this.stop();
      yield;
    }
  }

  private *press(key: 'use' | 'drop'): Routine {
    this.stop();
    yield;
    this.act({ [key]: true });
    yield;
    yield;
    this.stop();
    yield;
  }

  private steer(x: number, z: number): void {
    const dx = x - this.person.position.x;
    const dz = z - this.person.position.z;
    const distance = Math.max(0.01, Math.hypot(dx, dz));
    // Une flaque brille : on la traverse à petits pas, comme le ferait un joueur attentif.
    const isSlippery = this.world.yard.puddles.some((puddle) => this.distanceTo(puddle) < SOAP.radius + 1);
    const speed = Math.min(isSlippery ? CAREFUL_SPEED : 1, distance);
    this.act({ moveX: (dx / distance) * speed, moveZ: (dz / distance) * speed });
  }

  private *walkTo(x: number, z: number, precision = 0.35): Routine {
    let stuckSeconds = 0;
    let best = Infinity;
    for (let t = 0; t < 60; t += DT) {
      const distance = distance2d(this.person.position, { x, z });
      if (distance < precision) break;
      stuckSeconds = distance < best - 0.05 ? 0 : stuckSeconds + DT;
      best = Math.min(best, distance);
      if (stuckSeconds > 1.5) {
        // Coincé contre un collègue ou un tonneau : un pas de côté, puis on reprend.
        const isOnBridge = this.person.position.x > -13;
        const angle = this.world.random() * Math.PI * 2;
        for (let s = 0; s < 0.5; s += DT) {
          // Sur le tablier, on recule vers l'axe : ailleurs, c'est le vide.
          const towardsAxis = Math.max(-1, Math.min(1, -this.person.position.z));
          this.act(isOnBridge ? { moveX: -0.6, moveZ: towardsAxis } : { moveX: Math.cos(angle), moveZ: Math.sin(angle) });
          yield;
        }
        stuckSeconds = 0;
        best = Infinity;
      }
      this.steer(x, z);
      yield;
    }
    this.stop();
  }

  private *returnToBank(): Routine {
    if (this.person.position.x <= -13) return;
    yield* this.walkTo(this.person.position.x, 0, 0.6);
    yield* this.walkTo(BANK_X, 0, 0.6);
  }

  private *claim(id: string, job: (this: BotBrain) => Routine): Routine {
    this.world.claims.add(id);
    this.held.add(id);
    try {
      yield* job.call(this);
    } finally {
      this.world.claims.delete(id);
      this.held.delete(id);
    }
  }

  private isBusy(id: string): boolean {
    return this.world.claims.has(id) || this.world.people.some((other) => other !== this.person && other.work?.targetId === id);
  }

  /** Combien de monde s'occupe déjà de ce boulon, bots en route compris. */
  private countOn(jointId: string): number {
    const claimed = ['a', 'b'].filter((slot) => this.world.claims.has(`${jointId}:${slot}`)).length;
    const humans = this.world.people.filter((other) => !other.info.bot && other.work?.targetId === jointId).length;
    return claimed + humans;
  }

  private canReach({ span, end }: JointDef): boolean {
    const { walkableSpans } = this.world.bridge;
    return span < walkableSpans || (end === -1 && span === walkableSpans);
  }

  /** Abscisse au-delà de laquelle il n'y a plus de tablier. */
  private reachableX(): number {
    const { level, walkableSpans } = this.world.bridge;
    if (walkableSpans === 0) return GORGE.leftX;
    const slot = level.slots.find((item) => item.span === walkableSpans - 1 && item.kind === 'girder');
    return slot ? slot.center.x + slot.size.x / 2 : GORGE.leftX;
  }

  private pick<T>(items: readonly T[]): T | null {
    return items[Math.floor(this.world.random() * items.length)] ?? null;
  }
}
