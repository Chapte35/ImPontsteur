import { THEMES } from '../scene/theme';
import type { Theme } from '../scene/theme';
import { useGameStore } from './store';

/** Palette et décor du paysage en cours. */
export const useTheme = (): Theme => THEMES[useGameStore((state) => state.game.biome)];
