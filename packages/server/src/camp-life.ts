import { CAMP_REACH, FIRE_BARREL, HUMAN_CANNON, JOB_STANDS, PHYSICS, TAVERN, TAVERN_RULES, distance2d, getJob } from '@pont/shared';
import type { FxKind, GameState, Vec3 } from '@pont/shared';
import { nearest } from './interactions';
import type { Person } from './person';

const DT = 1 / PHYSICS.tickRate;
const STANDING_Y = 0.81;
const TOAST_REACH = 2.2;
const CANNON_REACH = 2.6;
const POWER_PACE = 2.4;
const DUEL_WAIT_NOTICE = 'Assis. Il manque un adversaire, ou un bot un peu fier.';

interface Action {
  prompt: string;
  run(): void;
}

export interface CampEvents {
  fx(kind: FxKind, position: Vec3): void;
  notice(person: Person, text: string): void;
  announce(title: string, text: string): void;
  chooseJob(person: Person, job: (typeof JOB_STANDS)[number]['job']): void;
  changed(): void;
}

type Side = 'left' | 'right';

/** Tout ce qu'on peut faire au camp au lieu de travailler. */
export class CampLife {
  track = 0;
  record: GameState['cannonRecord'] = null;
  private readonly fighters: Record<Side, Person | null> = { left: null, right: null };
  private balance = 0;
  private gunner: Person | null = null;
  private readonly flying = new Map<Person, number>();
  private lastSmoker: Person | null = null;
  private seconds = 0;

  constructor(private readonly events: CampEvents) {}

  /** De -1 à 1 pendant un bras de fer, null sinon. */
  get duel(): number | null {
    return this.fighters.left && this.fighters.right ? this.balance : null;
  }

  get isDuelOpen(): boolean {
    return (this.fighters.left === null) !== (this.fighters.right === null);
  }

  /** Puissance si on allume maintenant, null si le canon est vide. */
  get cannonPower(): number | null {
    return this.gunner ? 0.5 + 0.5 * Math.sin(this.seconds * POWER_PACE) : null;
  }

  promptFor(person: Person, people: readonly Person[]): string | null {
    if (person.stance === 'duel') return this.duel === null ? 'attendre un adversaire' : 'POUSSE ! (martèle)';
    if (person.stance === 'cannon') return 'allumer la mèche soi-même';
    return this.actionFor(person, people)?.prompt ?? null;
  }

  /** Lit les touches d'une personne. À appeler à chaque pas, avant `endStep`. */
  act(person: Person, people: readonly Person[]): void {
    if (person.stance && person.justPressed('jump')) {
      this.release(person);
      return;
    }
    if (!person.justPressed('use')) return;
    if (person.stance === 'duel') this.push(person);
    else if (person.stance === 'cannon') this.fire();
    else this.actionFor(person, people)?.run();
  }

  /** À appeler après chaque pas de simulation. */
  update(people: readonly Person[]): void {
    this.seconds += DT;
    for (const fighter of [this.fighters.left, this.fighters.right]) if (fighter) fighter.faceTowards({ ...TAVERN.duelTable, y: 0 });
    for (const person of people) this.soberUp(person);
    for (const [person, seconds] of [...this.flying]) {
      this.flying.set(person, seconds + DT);
      const hasLanded = seconds > 0.4 && person.isGrounded;
      if (hasLanded || person.position.y < -1.5 || !people.includes(person)) this.land(person);
    }
  }

  /** Quelqu'un s'en va, ou la partie commence. */
  release(person: Person): void {
    if (this.gunner === person) this.gunner = null;
    for (const side of ['left', 'right'] as const) if (this.fighters[side] === person) this.fighters[side] = null;
    this.balance = 0;
    if (this.lastSmoker === person) this.lastSmoker = null;
    this.flying.delete(person);
    person.stance = null;
    person.anchorPoint = null;
  }

  // --- Choix de l'action ---------------------------------------------------------------

  private actionFor(person: Person, people: readonly Person[]): Action | null {
    const { position } = person;
    const isNear = (point: { x: number; z: number }, reach: number): boolean => distance2d(position, point) < reach;

    const stand = nearest(JOB_STANDS, (item) => distance2d(item, position), CAMP_REACH);
    if (stand && stand.job !== person.info.job) {
      return { prompt: `devenir ${getJob(stand.job).name}`, run: () => this.events.chooseJob(person, stand.job) };
    }
    const { counter, jukebox, duelTable } = TAVERN;
    const isAtCounter = Math.abs(position.x - counter.x) < counter.size.x / 2 + 0.6 && Math.abs(position.z - counter.z) < 2;
    if (isAtCounter && person.info.held !== 'mug') return { prompt: 'commander une cervoise', run: () => this.order(person) };
    if (isNear(jukebox, 1.8)) return { prompt: 'changer le disque', run: () => this.changeTrack() };
    if (isNear(duelTable, 2.4) && !(this.fighters.left && this.fighters.right)) {
      return { prompt: this.isDuelOpen ? 'relever le défi au bras de fer' : 'bras de fer : s’installer', run: () => this.sit(person) };
    }
    if (isNear(HUMAN_CANNON, CANNON_REACH)) {
      const { gunner } = this;
      return gunner
        ? { prompt: `allumer la mèche sous ${gunner.info.name}`, run: () => this.fire() }
        : { prompt: 'entrer dans le canon', run: () => this.load(person) };
    }
    if (isNear(FIRE_BARREL, FIRE_BARREL.reach)) return this.smokeAction(person, people);
    if (person.info.held !== 'mug') return null;
    const friend = nearest(
      people.filter((other) => other !== person && other.info.held === 'mug'),
      (other) => distance2d(other.position, position),
      TOAST_REACH,
    );
    return friend
      ? { prompt: `trinquer avec ${friend.info.name}`, run: () => this.toast(person, friend) }
      : { prompt: 'boire cul sec', run: () => this.drink(person) };
  }

  // --- Taverne ---------------------------------------------------------------------------

  private order(person: Person): void {
    person.info.held = 'mug';
    this.events.fx('order', person.position);
    this.events.changed();
  }

  private toast(person: Person, friend: Person): void {
    this.events.fx('toast', person.position);
    for (const drinker of [person, friend]) {
      drinker.emote();
      this.drink(drinker);
    }
  }

  private drink(person: Person): void {
    person.info.held = null;
    person.sipSeconds = 1;
    this.events.fx('drink', person.position);
    this.events.changed();
    if (person.info.job === 'cook') {
      this.events.notice(person, 'Rien senti. Un cuistot, ça s’entraîne.');
      return;
    }
    person.drinks++;
    person.soberIn = TAVERN_RULES.soberSeconds;
    if (person.drinks < TAVERN_RULES.maxDrinks) return;
    person.drinks = 2;
    person.launch({ x: 0, y: 2.5, z: 0 }, TAVERN_RULES.passedOutSeconds);
    this.events.fx('slam', person.position);
    this.events.notice(person, 'Celle de trop. Le patron te laisse finir ta sieste.');
  }

  private changeTrack(): void {
    this.track = (this.track + 1) % (TAVERN_RULES.tracks + 1);
    this.events.fx('jukebox', { ...TAVERN.jukebox, y: 1 });
    this.events.changed();
  }

  private soberUp(person: Person): void {
    person.sipSeconds = Math.max(0, person.sipSeconds - DT);
    person.highSeconds = Math.max(0, person.highSeconds - DT);
    if (person.info.held === 'pipe' && person.highSeconds < TAVERN_RULES.highSeconds - 1.5) {
      person.info.held = null;
      this.events.changed();
    }
    if (person.drinks === 0) return;
    person.soberIn -= DT;
    if (person.soberIn > 0) return;
    person.drinks--;
    person.soberIn = TAVERN_RULES.soberSeconds;
  }

  // --- Tonneau en feu ---------------------------------------------------------------------

  private smokeAction(person: Person, people: readonly Person[]): Action | null {
    if (person.info.held === 'pipe') return null;
    const circle = people.filter((other) => distance2d(other.position, FIRE_BARREL) < FIRE_BARREL.reach);
    const mustShare = this.lastSmoker === person && circle.length > 1;
    if (mustShare) return { prompt: 'fais tourner, un peu !', run: () => this.events.notice(person, 'On est plusieurs. Fais tourner.') };
    return { prompt: 'tirer sur la pipe à gravats', run: () => this.smoke(person, circle) };
  }

  private smoke(person: Person, circle: readonly Person[]): void {
    this.lastSmoker = person;
    for (const other of circle) if (other.info.held === 'pipe') other.info.held = null;
    person.info.held = 'pipe';
    person.highSeconds = TAVERN_RULES.highSeconds;
    this.events.fx('puff', { ...person.position, y: 1.6 });
    this.events.changed();
    const high = circle.filter((other) => other.highSeconds > 0);
    if (high.length >= 3) this.events.fx('party', { ...FIRE_BARREL, y: 1.4 });
  }

  // --- Bras de fer ------------------------------------------------------------------------

  private sit(person: Person): void {
    const { x, z, seat } = TAVERN.duelTable;
    const side: Side = this.fighters.left ? 'right' : this.fighters.right ? 'left' : person.position.x < x ? 'left' : 'right';
    this.fighters[side] = person;
    person.stance = 'duel';
    person.anchorPoint = { x: x + (side === 'left' ? -seat : seat), y: STANDING_Y, z };
    this.balance = 0;
    if (this.duel === null) this.events.notice(person, DUEL_WAIT_NOTICE);
  }

  /** `balance` part du côté de celui qui pousse : -1, la gauche a gagné. */
  private push(person: Person): void {
    const { left, right } = this.fighters;
    if (!left || !right) return;
    this.balance += person === left ? -TAVERN_RULES.duelPush : TAVERN_RULES.duelPush;
    if (Math.abs(this.balance) < 1) return;
    const [winner, loser] = this.balance < 0 ? [left, right] : [right, left];
    const direction = Math.sign(loser.position.x - winner.position.x);
    this.release(left);
    this.release(right);
    loser.launch({ x: direction * 6, y: 5, z: 1.5 }, 0.9);
    winner.emote();
    this.events.fx('slam', { ...TAVERN.duelTable, y: 1.1 });
    this.events.fx('party', winner.position);
    for (const person of [winner, loser]) this.events.notice(person, `Bras de fer : ${winner.info.name} plie ${loser.info.name}.`);
  }

  // --- Canon humain --------------------------------------------------------------------------

  private load(person: Person): void {
    this.gunner = person;
    person.stance = 'cannon';
    person.anchorPoint = { ...HUMAN_CANNON.muzzle };
    this.events.notice(person, 'Tu es dans le canon. Le plus dur est fait. Attends qu’on allume, ou fais-le toi-même.');
  }

  private fire(): void {
    const { gunner, cannonPower } = this;
    if (!gunner || cannonPower === null) return;
    const { angle, minSpeed, maxSpeed, muzzle } = HUMAN_CANNON;
    const speed = minSpeed + (maxSpeed - minSpeed) * cannonPower;
    this.release(gunner);
    gunner.launch({ x: Math.cos(angle) * speed, y: Math.sin(angle) * speed, z: 0 }, 12);
    this.flying.set(gunner, 0);
    this.events.fx('cannon', { ...muzzle });
  }

  private land(person: Person): void {
    this.flying.delete(person);
    person.stunSeconds = 0;
    const meters = Math.round(distance2d(person.position, HUMAN_CANNON.muzzle) * 10) / 10;
    this.events.fx('slam', person.position);
    if (meters > (this.record?.meters ?? 0)) {
      this.record = { name: person.info.name, meters };
      this.events.announce(`${String(meters).replace('.', ',')} mètres !`, `${person.info.name} détient le record du canon humain.`);
      this.events.changed();
    } else this.events.notice(person, `${String(meters).replace('.', ',')} mètres. Le record est à ${String(this.record?.meters).replace('.', ',')}.`);
  }
}
