import type { CraneFrame, FxKind, Pose, Vec3 } from '@pont/shared';

/** Valeurs lues à chaque image par la scène 3D, sans jamais déclencher de rendu React. */
export const live = {
  poses: {} as Record<string, Pose>,
  /** Tête par rapport au corps : [lacet, tangage]. */
  looks: {} as Record<string, [number, number]>,
  stress: [0, 0, 0] as number[],
  wind: 0,
  /** Hauteur des piles, de 0 (sous l'eau) à 1 (en place). */
  piers: [] as number[],
  /** Ouverture du pont-levis, de 0 à 1. */
  lift: 0,
  crane: null as CraneFrame | null,
  /** Bras de fer, de -1 (gauche) à 1 (droite), null hors combat. */
  duel: null as number | null,
  cannonPower: null as number | null,
  /** Secousse de caméra, qui retombe toute seule. */
  shake: 0,
};

type FxListener = (kind: FxKind, position: Vec3) => void;
const listeners = new Set<FxListener>();

export function onFx(listener: FxListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitFx(kind: FxKind, position: Vec3): void {
  for (const listener of listeners) listener(kind, position);
}
