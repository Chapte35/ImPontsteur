import type RAPIER from '@dimforge/rapier3d-compat';
import type { Vec3, VehicleSpec } from '@pont/shared';
import type { Person } from './person';
import type { Vehicle } from './vehicle';

const FRONT_MARGIN = 1.2;
const OBJECT_MARGIN = 0.9;
const PERSON_MARGIN = 0.3;
const ALREADY_FLYING = 3;

/**
 * Pare-chocs du convoi : ce qui traîne devant lui s'envole sur le côté au lieu de le bloquer.
 * Retourne les points d'impact, pour les effets.
 */
export function sweepRoad(
  vehicle: Vehicle,
  { size, speed }: VehicleSpec,
  objects: readonly RAPIER.RigidBody[],
  people: readonly Person[],
): Vec3[] {
  if (!vehicle.isRolling) return [];
  const { x } = vehicle.body.translation();
  const isInTheWay = (point: Vec3, margin: number): boolean =>
    point.y > 0 &&
    point.y < size.y &&
    point.x > x &&
    point.x < x + size.x / 2 + FRONT_MARGIN &&
    Math.abs(point.z) < size.z / 2 + margin;
  const aside = (z: number): number => (z < 0 ? -1 : 1);
  const impacts: Vec3[] = [];
  for (const body of objects) {
    const position = { ...body.translation() };
    if (!isInTheWay(position, OBJECT_MARGIN) || Math.abs(body.linvel().z) > ALREADY_FLYING) continue;
    body.setLinvel({ x: speed + 1, y: 5, z: aside(position.z) * 7 }, true);
    body.setAngvel({ x: 4, y: 3, z: 2 }, true);
    impacts.push(position);
  }
  for (const person of people) {
    if (person.isAnchored || person.seat !== null || person.stunSeconds > 0 || !isInTheWay(person.position, PERSON_MARGIN)) continue;
    const position = { ...person.position };
    person.launch({ x: speed + 2, y: 6, z: aside(position.z) * 6 }, 0.9);
    impacts.push(position);
  }
  return impacts;
}
