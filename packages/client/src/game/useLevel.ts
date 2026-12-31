import { getLevel } from '@pont/shared';
import type { Level } from '@pont/shared';
import { useGameStore } from './store';

/** Le plan de pont de la partie en cours. */
export const useLevel = (): Level => {
  const blueprint = useGameStore((state) => state.game.blueprint);
  const size = useGameStore((state) => state.game.size);
  return getLevel(blueprint, size);
};
