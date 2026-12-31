import { PLAYER } from '@pont/shared';
import type { VehicleSpec } from '@pont/shared';
import type { Person } from './person';
import type { Vehicle } from './vehicle';

const MOUNT_REACH = 3;
const FEET = PLAYER.halfHeight + PLAYER.radius;

/** Les inconscients qui montent sur le convoi pendant le test. */
export class Riders {
  constructor(
    private readonly vehicle: Vehicle,
    private readonly spec: VehicleSpec,
  ) {}

  /** Première place libre si la personne est à portée, null sinon. */
  freeSeatFor(person: Person, people: readonly Person[]): number | null {
    if (person.seat !== null || person.isAnchored) return null;
    const body = this.vehicle.body.translation();
    // Distance à la carrosserie, pas au centre : on attrape aussi bien le capot que le coffre.
    const dx = Math.max(0, Math.abs(person.position.x - body.x) - this.spec.size.x / 2);
    const dz = Math.max(0, Math.abs(person.position.z - body.z) - this.spec.size.z / 2);
    if (Math.hypot(dx, dz) > MOUNT_REACH || Math.abs(person.position.y - body.y) > 2) return null;
    const taken = new Set(people.map((other) => other.seat));
    const seat = this.spec.seats.findIndex((_, i) => !taken.has(i));
    return seat === -1 ? null : seat;
  }

  mount(person: Person, seat: number): void {
    person.seat = seat;
    person.stats.rides++;
    person.collider.setEnabled(false);
  }

  /** Descend, ou se fait éjecter : même mouvement, avec plus ou moins d'élan. */
  dismount(person: Person, lift: number, spread = 0): void {
    if (person.seat === null) return;
    person.seat = null;
    person.collider.setEnabled(true);
    const { x, y, z } = this.vehicle.body.linvel();
    person.launch({ x: x + (Math.random() - 0.5) * spread, y: y + lift, z: z + (Math.random() - 0.5) * spread + 1.5 }, 0.5);
  }

  /** Colle chaque passager à sa place. À appeler après le pas de simulation. */
  update(people: readonly Person[]): void {
    const { body } = this.vehicle;
    const origin = body.translation();
    const q = body.rotation();
    for (const person of people) {
      const seat = person.seat === null ? undefined : this.spec.seats[person.seat];
      if (!seat) continue;
      const v = { x: seat.x, y: seat.y + FEET, z: seat.z };
      const tx = 2 * (q.y * v.z - q.z * v.y);
      const ty = 2 * (q.z * v.x - q.x * v.z);
      const tz = 2 * (q.x * v.y - q.y * v.x);
      person.body.setTranslation(
        {
          x: origin.x + v.x + q.w * tx + q.y * tz - q.z * ty,
          y: origin.y + v.y + q.w * ty + q.z * tx - q.x * tz,
          z: origin.z + v.z + q.w * tz + q.x * ty - q.y * tx,
        },
        true,
      );
      person.body.setLinvel(body.linvel(), true);
    }
  }
}
