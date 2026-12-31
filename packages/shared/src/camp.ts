import { JOBS } from './jobs';
import type { JobId } from './jobs';
import type { StaticBox, Vec3 } from './level';

/** Attractions du camp de base. Le serveur s'en sert pour les règles, le client pour les dessiner au même endroit. */
export const PLAYGROUND = {
  goal: { x: -64, z: 6.8, width: 4.4, height: 2.3, depth: 1.3 },
  trampoline: { x: -39.5, z: 6.6, radius: 1.5, lift: 10.5 },
  campfire: { x: -36.4, z: -6.1 },
} as const;

export const TAVERN = {
  /** Comptoir : on commande côté route. */
  counter: { x: -60.5, z: -7.4, size: { x: 4.6, y: 1.05, z: 0.9 } },
  jukebox: { x: -64.7, z: -5.6, size: { x: 1, y: 1.7, z: 0.7 } },
  /** Table de bras de fer : un joueur de chaque côté, le long de x. */
  duelTable: { x: -55.4, z: -7.6, size: { x: 1, y: 1, z: 1 }, seat: 0.95 },
  kegs: { x: -64.2, z: -10.4, size: { x: 3.2, y: 2, z: 1.8 } },
  bench: { x: -56.4, z: -11, size: { x: 4, y: 1, z: 2 } },
} as const;

/** Tonneau en feu, derrière le vestiaire, là où personne ne demande rien à personne. */
export const FIRE_BARREL = { x: -49.8, z: -9.4, radius: 0.5, reach: 2.4 } as const;

/** Canon humain, pointé vers le pont. */
export const HUMAN_CANNON = {
  x: -45,
  z: 6.2,
  size: { x: 2.4, y: 1.3, z: 1.4 },
  muzzle: { x: -43.7, y: 2.3, z: 6.2 },
  angle: 0.8,
  minSpeed: 11,
  maxSpeed: 23,
} as const;

/** Mannequins du vestiaire : on en touche un, on prend son métier. */
export const JOB_STANDS: ReadonlyArray<{ job: JobId; x: number; z: number }> = JOBS.map((job, i) => ({
  job: job.id,
  x: -53.4 + i * 2.05,
  z: -4.7,
}));

/** Portée des interactions du camp. */
export const CAMP_REACH = 1.5;

const onGround = ({ x, z, size }: { x: number; z: number; size: Vec3 }): StaticBox => ({
  center: { x, y: size.y / 2, z },
  size,
});

/** Ce qui arrête les joueurs au camp, au plus près de ce qui est dessiné. */
export function getCampBoxes(): StaticBox[] {
  const { goal } = PLAYGROUND;
  const post = 0.14;
  const side = (sign: number): StaticBox[] => [
    { center: { x: goal.x, y: goal.height / 2, z: goal.z + (sign * goal.width) / 2 }, size: { x: post, y: goal.height, z: post } },
    // Filet latéral.
    { center: { x: goal.x - goal.depth / 2, y: goal.height / 2, z: goal.z + (sign * goal.width) / 2 }, size: { x: goal.depth, y: goal.height, z: 0.06 } },
  ];
  return [
    ...side(-1),
    ...side(1),
    { center: { x: goal.x, y: goal.height, z: goal.z }, size: { x: post, y: post, z: goal.width } },
    { center: { x: goal.x - goal.depth, y: goal.height / 2, z: goal.z }, size: { x: 0.06, y: goal.height, z: goal.width } },
    onGround(TAVERN.counter),
    onGround(TAVERN.jukebox),
    onGround(TAVERN.duelTable),
    onGround(TAVERN.kegs),
    onGround(TAVERN.bench),
    onGround({ x: FIRE_BARREL.x, z: FIRE_BARREL.z, size: { x: 0.8, y: 1.1, z: 0.8 } }),
    onGround(HUMAN_CANNON),
  ];
}
