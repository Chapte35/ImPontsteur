import type RAPIER from '@dimforge/rapier3d-compat';
import { EVENTS, GORGE, IDLE_INTENT, PHYSICS, distance2d } from '@pont/shared';
import type { JobId, Vec3 } from '@pont/shared';
import type { Bridge, JointState } from './bridge';
import { Person } from './person';

const UNBOLT_SECONDS = 2.2;
const REST_SECONDS = 4;

interface Npc {
  person: Person;
  secondsLeft: number;
  update(bridge: Bridge): void;
}

let nextId = 1;

function createPerson(name: string, job: JobId, color: string): Person {
  const id = `npc-${nextId++}`;
  return new Person({ id, name, job, color, npc: true, bot: false, away: false, ready: false, suspended: false, held: null, hat: 'job', title: '' }, 0);
}

/** Les parasites du chantier : ils arrivent, ils gênent, ils repartent. */
export class NpcCrew {
  private npcs: Npc[] = [];

  constructor(
    private readonly world: RAPIER.World,
    private readonly random: () => number,
    private readonly onUnbolt: (joint: JointState) => void,
  ) {}

  get people(): Person[] {
    return this.npcs.map((npc) => npc.person);
  }

  addActivists(): void {
    for (const z of [-1.65, -0.55, 0.55, 1.65]) {
      const person = createPerson('Zadiste', 'stuntman', '#5f7a4d');
      person.isAnchored = true;
      person.spawn(this.world, { x: GORGE.leftX - 1, y: 0.8, z });
      this.npcs.push({ person, secondsLeft: EVENTS.activistsSeconds, update: () => undefined });
    }
  }

  addGrandson(): void {
    const person = createPerson('Kylian, petit-fils du maire', 'inspector', '#ff7ab8');
    person.spawn(this.world, { x: -20, y: 0.9, z: -2 });
    let target: JointState | null = null;
    let rest = 0.5;
    this.npcs.push({
      person,
      secondsLeft: EVENTS.grandsonSeconds,
      update: (bridge) => {
        person.intent = IDLE_INTENT;
        rest -= 1 / PHYSICS.tickRate;
        if (rest > 0) return;
        // Quelqu'un a pu défaire ou changer ce boulon entre-temps.
        if (target && bridge.joints.get(target.def.id) !== target) target = null;
        if (!target || target.look !== 'bolted') target = this.pickBolt(bridge);
        if (!target) return;
        const { position, end, side } = target.def;
        const goal = { x: position.x + (end === -1 && target.def.span === 0 ? -0.7 : -end * 0.7), y: 0, z: side * 1.3 };
        if (distance2d(person.position, goal) > 0.35) {
          person.work = null;
          person.intent = { ...IDLE_INTENT, ...steer(person.position, goal) };
          return;
        }
        person.faceTowards(position);
        person.work ??= { kind: 'unbolt', targetId: target.def.id, needsPartner: false, elapsed: 0, duration: UNBOLT_SECONDS };
        person.work.elapsed += 1 / PHYSICS.tickRate;
        if (person.work.elapsed < UNBOLT_SECONDS) return;
        person.work = null;
        this.onUnbolt(target);
        target = null;
        rest = REST_SECONDS;
      },
    });
  }

  /** À appeler avant chaque pas. Retourne true si quelqu'un est parti. */
  update(bridge: Bridge): boolean {
    let changed = false;
    for (const npc of [...this.npcs]) {
      npc.secondsLeft -= 1 / PHYSICS.tickRate;
      if (npc.secondsLeft > 0) {
        npc.update(bridge);
        continue;
      }
      this.world.removeRigidBody(npc.person.body);
      this.npcs.splice(this.npcs.indexOf(npc), 1);
      changed = true;
    }
    return changed;
  }

  clear(): void {
    for (const { person } of this.npcs) this.world.removeRigidBody(person.body);
    this.npcs = [];
  }

  /** Un boulon au hasard, parmi ceux qu'il peut atteindre à pied. */
  private pickBolt(bridge: Bridge): JointState | null {
    const reachableSpans = bridge.walkableSpans;
    const candidates = [...bridge.joints.values()].filter(
      ({ look, def }) => look === 'bolted' && (def.span < reachableSpans || (def.span === 0 && def.end === -1)),
    );
    return candidates[Math.floor(this.random() * candidates.length)] ?? null;
  }
}

/** Passe par l'axe du pont pour les longs trajets, puis s'écarte vers le but. */
function steer(from: Vec3, goal: Vec3): { moveX: number; moveZ: number } {
  const isFar = Math.abs(goal.x - from.x) > 1.5;
  const dx = isFar && Math.abs(from.z) > 1.2 && from.x < -14 ? 0.4 : goal.x - from.x;
  const dz = (isFar ? 0 : goal.z) - from.z;
  const length = Math.max(0.01, Math.hypot(dx, dz));
  return { moveX: (dx / length) * 0.75, moveZ: (dz / length) * 0.75 };
}
