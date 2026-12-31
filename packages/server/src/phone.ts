import { PHYSICS, PHONE } from '@pont/shared';
import type { FxKind, PrivateState, Vec3 } from '@pont/shared';
import type { Bridge } from './bridge';
import type { Person } from './person';

const DT = 1 / PHYSICS.tickRate;
const RING_EVERY = 1.6;

export interface PhoneWorld {
  bridge: Bridge;
  people: readonly Person[];
  /** Coups bas payés aujourd'hui, dans l'ordre, avec leur auteur. */
  payments: readonly string[];
  random(): number;
}

type Call = NonNullable<PrivateState['call']>;

/** Il sonne une fois par jour. Celui qui décroche est le seul à savoir ce qu'on lui a dit. */
export class Phone {
  private ringsIn = Infinity;
  private ringingFor = 0;
  private readonly calls = new Map<string, Call>();

  constructor(
    private readonly position: Vec3,
    private readonly events: { fx(kind: FxKind, position: Vec3): void; changed(): void },
  ) {}

  get isRinging(): boolean {
    return this.ringingFor > 0;
  }

  callOf(person: Person): Call | null {
    return this.calls.get(person.info.id) ?? null;
  }

  schedule(seconds: number | null): void {
    this.ringsIn = seconds ?? Infinity;
    this.ringingFor = 0;
    this.calls.clear();
  }

  hangUp(): void {
    this.ringsIn = Infinity;
    this.ringingFor = 0;
  }

  update(): void {
    if (this.isRinging) {
      const before = this.ringingFor;
      this.ringingFor = Math.max(0, before - DT);
      if (Math.floor(before / RING_EVERY) !== Math.floor(this.ringingFor / RING_EVERY)) this.events.fx('ring', this.position);
      if (!this.isRinging) this.events.changed();
      return;
    }
    this.ringsIn -= DT;
    if (this.ringsIn > 0) return;
    this.ringsIn = Infinity;
    this.ringingFor = PHONE.ringSeconds;
    this.events.fx('ring', this.position);
    this.events.changed();
  }

  answer(person: Person, world: PhoneWorld): void {
    this.hangUp();
    this.calls.set(person.info.id, { truth: truthFor(person, world), lie: person.isImpostor ? lieFor(person, world) : null });
    this.events.changed();
  }
}

const pick = <T>(items: readonly T[], random: () => number): T | undefined => items[Math.floor(random() * items.length)];

/** Deux noms dans un ordre qui ne trahit rien. */
const pair = (a: Person, b: Person): string => [a.info.name, b.info.name].sort((x, y) => x.localeCompare(y)).join(' ou ');

/** Toujours vrai au moment de l'appel, jamais complet. */
function truthFor(caller: Person, { bridge, people, payments, random }: PhoneWorld): string {
  const buyer = people.find((person) => person.info.id === pick(payments, random));
  const others = people.filter((person) => person !== buyer && person !== caller);
  const bystander = pick(others, random);
  if (buyer && buyer !== caller && bystander && random() < 0.5) {
    return `Un coup bas a été payé aujourd’hui. C’est ${pair(buyer, bystander)}, la ligne grésille.`;
  }
  const defects = [...bridge.joints.values()].filter((joint) => joint.look === 'bolted' && bridge.isDefective(joint));
  const defect = pick(defects, random);
  if (defect) return `Il y a une fixation pourrie sur la travée ${defect.def.span + 1}. On n’a pas dit laquelle.`;
  if (payments.length === 0) return 'Personne n’a rien payé de louche aujourd’hui. Pour l’instant.';
  return `${payments.length} coup${payments.length > 1 ? 's' : ''} bas payé${payments.length > 1 ? 's' : ''} aujourd’hui. Et aucune fixation pourrie sur le pont.`;
}

/** Un mensonge prêt à servir, qui accuse toujours un innocent. */
function lieFor(caller: Person, { bridge, people, random }: PhoneWorld): string {
  const innocents = people.filter((person) => person !== caller && !person.isImpostor);
  const first = pick(innocents, random);
  const second = pick(innocents.filter((person) => person !== first), random);
  if (first && second) return `Dis que c’est ${pair(first, second)} qui a payé un coup bas. Aie l’air désolé.`;
  return `Dis que tout est pourri sur la travée ${Math.floor(random() * bridge.level.spanLengths.length) + 1}. Ça occupe.`;
}
