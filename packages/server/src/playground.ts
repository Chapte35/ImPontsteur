import { PLAYGROUND, distance2d } from '@pont/shared';
import type { Vec3 } from '@pont/shared';
import type { Person } from './person';
import type { DecorBody } from './scenery';

const BALL_RADIUS = 0.35;
const KICK = { reach: 0.95, speed: 9, lift: 3.2 };
const FEET = 0.8;

interface PlaygroundEvents {
  boing(position: Vec3): void;
  goal(position: Vec3): void;
}

/** Les distractions du camp de base. Aucune n'aide à construire un pont, toutes sont indispensables. */
export class Playground {
  private readonly ball: DecorBody | undefined;

  constructor(
    private readonly decor: readonly DecorBody[],
    private readonly events: PlaygroundEvents,
  ) {
    this.ball = decor.find((item) => item.def.model === 'ball');
  }

  /** À appeler après chaque pas de simulation. */
  update(people: readonly Person[]): void {
    const { x, z, radius, lift } = PLAYGROUND.trampoline;
    const isOnTrampoline = (position: Vec3, feet: number): boolean =>
      distance2d(position, { x, z }) < radius && position.y - feet < 0.75;
    for (const person of people) {
      if (person.isAnchored || person.seat !== null || person.stance) continue;
      const velocity = person.body.linvel();
      if (isOnTrampoline(person.position, FEET) && velocity.y <= 0.1) {
        person.body.setLinvel({ x: velocity.x, y: lift, z: velocity.z }, true);
        this.events.boing(person.position);
      }
    }
    for (const { body } of this.decor) {
      const velocity = body.linvel();
      if (velocity.y < -0.5 && isOnTrampoline(body.translation(), BALL_RADIUS)) {
        body.setLinvel({ x: velocity.x, y: lift * 0.8, z: velocity.z }, true);
      }
    }
    if (this.ball) this.updateBall(this.ball, people);
  }

  private updateBall({ body, def }: DecorBody, people: readonly Person[]): void {
    const position = body.translation();
    for (const person of people) {
      const speed = Math.hypot(person.body.linvel().x, person.body.linvel().z);
      const distance = distance2d(person.position, position);
      if (distance > KICK.reach || speed < 1.5 || Math.abs(person.position.y - position.y) > 1.2) continue;
      const scale = KICK.speed / Math.max(0.2, distance);
      body.setLinvel(
        { x: (position.x - person.position.x) * scale, y: KICK.lift, z: (position.z - person.position.z) * scale },
        true,
      );
    }
    const { goal } = PLAYGROUND;
    const isIn =
      position.x < goal.x - 0.2 && position.x > goal.x - goal.depth && Math.abs(position.z - goal.z) < goal.width / 2 && position.y < goal.height;
    if (isIn) this.events.goal({ ...position });
    // But, ballon à l'eau ou coincé dans un coin : remise en jeu.
    if (!isIn && position.y > -5) return;
    body.setTranslation({ ...def.position, y: 1.5 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
}
