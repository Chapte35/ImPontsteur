import { qualityFor, useAutoRung } from './quality';
import type { Quality } from './quality';
import { useSettings } from './settings';

/** Réglage graphique en vigueur, choisi par le joueur ou trouvé tout seul. */
export function useQuality(): Quality {
  const choice = useSettings((state) => state.quality);
  const rung = useAutoRung((state) => state.rung);
  return qualityFor(choice, rung);
}
