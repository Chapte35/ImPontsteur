import { OBJECTIVES, PERKS, PERK_CHOICES, PHYSICS, SECRETS, distance2d, getObjective } from '@pont/shared';
import type { MatchResult, ObjectiveId, PerkId, PrivateState } from '@pont/shared';
import type { Bridge } from './bridge';
import type { Person } from './person';

const DT = 1 / PHYSICS.tickRate;

interface Mission {
  id: ObjectiveId;
  progress: number;
  status: 'active' | 'done' | 'failed';
  /** Celui à qui on colle, pour « reste collé ». */
  buddy: string | null;
}

/** Objectifs secrets : distribue, surveille, et propose une prime à ceux qui réussissent. */
export class SecretObjectives {
  readonly achieved: MatchResult['secrets'] = [];
  private readonly missions = new Map<string, Mission>();
  private readonly choices = new Map<string, PerkId[]>();
  private readonly previous = new Map<string, ObjectiveId>();
  private day = 1;
  private lastFixer: string | null = null;

  constructor(
    private readonly random: () => number,
    private readonly onDone: (person: Person) => void,
  ) {}

  viewOf(person: Person): Pick<PrivateState, 'objective' | 'perkChoices'> {
    const mission = this.missions.get(person.info.id);
    return {
      objective: mission ? { id: mission.id, progress: Math.floor(mission.progress), status: mission.status } : null,
      perkChoices: this.choices.get(person.info.id) ?? [],
    };
  }

  startDay(day: number, people: readonly Person[], hasVoteTonight: boolean): void {
    this.day = day;
    this.lastFixer = null;
    this.missions.clear();
    for (const person of people) {
      const { id, bot, job, suspended } = person.info;
      if (bot || suspended) continue;
      const pool = OBJECTIVES.filter(
        (spec) =>
          people.length >= spec.minPlayers &&
          (!spec.needsVote || hasVoteTonight) &&
          (!spec.jobs || spec.jobs.includes(job)) &&
          this.previous.get(id) !== spec.id,
      );
      const spec = pool[Math.floor(this.random() * pool.length)];
      if (!spec) continue;
      this.previous.set(id, spec.id);
      this.missions.set(id, { id: spec.id, progress: 0, status: 'active', buddy: null });
    }
  }

  /** À appeler à chaque pas du chantier, avant `endStep`. */
  update(people: readonly Person[], bridge: Bridge): void {
    for (const person of people) {
      const mission = this.activeMission(person);
      if (!mission) continue;
      switch (mission.id) {
        case 'lazy':
          if (person.piece) mission.status = 'failed';
          break;
        case 'clingy': {
          const near = people.filter((other) => other !== person && distance2d(other.position, person.position) < SECRETS.clingyReach);
          const buddy = near.find((other) => other.info.id === mission.buddy) ?? near[0];
          if (buddy?.info.id !== mission.buddy) mission.progress = 0;
          mission.buddy = buddy?.info.id ?? null;
          if (buddy) this.advance(person, DT);
          break;
        }
        case 'jumper':
          if (person.justPressed('jump') && person.isGrounded && person.position.x > bridge.level.gorge.left && person.position.x < bridge.level.gorge.right) {
            this.advance(person, 1);
          }
          break;
        case 'loiter': {
          const isIdle = !person.work && !person.piece && Math.hypot(person.intent.moveX, person.intent.moveZ) < 0.1;
          const isClose = [...bridge.joints.values()].some(
            ({ look, def }) => look === 'bolted' && distance2d(def.position, person.position) < SECRETS.loiterReach,
          );
          if (isIdle && isClose) this.advance(person, DT);
          else mission.progress = 0;
          break;
        }
      }
    }
  }

  emoted(person: Person, people: readonly Person[], edgeX: number): void {
    const isSomeoneSwimming = people.some((other) => other !== person && other.swimSeconds > 0);
    if (isSomeoneSwimming && Math.abs(person.position.x - edgeX) < SECRETS.tauntReach) this.advance(person, 1, 'taunt');
  }

  dunked(culprit: Person): void {
    this.advance(culprit, 1, 'dunk');
  }

  fixed(person: Person): void {
    this.lastFixer = person.info.id;
  }

  /** Le convoi arrive : on relève les copies. */
  endWork(people: readonly Person[]): void {
    for (const person of people) {
      this.advance(person, 1, 'lazy');
      if (person.info.id === this.lastFixer) this.advance(person, 1, 'lastTouch');
    }
  }

  crossed(riders: readonly Person[]): void {
    for (const rider of riders) this.advance(rider, 1, 'rider');
  }

  accused(person: Person): void {
    this.advance(person, 1, 'voted');
  }

  /** Prend une prime parmi celles proposées. Retourne false si elle ne l'était pas. */
  takePerk(person: Person, perk: PerkId): boolean {
    if (!this.choices.get(person.info.id)?.includes(perk)) return false;
    this.choices.delete(person.info.id);
    return true;
  }

  private activeMission(person: Person): Mission | null {
    const mission = this.missions.get(person.info.id);
    return mission?.status === 'active' ? mission : null;
  }

  private advance(person: Person, amount: number, only?: ObjectiveId): void {
    const mission = this.activeMission(person);
    if (!mission || (only && mission.id !== only)) return;
    const { goal, text } = getObjective(mission.id);
    mission.progress = Math.min(goal, mission.progress + amount);
    if (mission.progress < goal) return;
    mission.status = 'done';
    person.stats.secrets++;
    this.achieved.push({ name: person.info.name, day: this.day, text });
    const pool = PERKS.map(({ id }) => id);
    this.choices.set(
      person.info.id,
      Array.from({ length: PERK_CHOICES }, () => pool.splice(Math.floor(this.random() * pool.length), 1)).flat(),
    );
    this.onDone(person);
  }
}
