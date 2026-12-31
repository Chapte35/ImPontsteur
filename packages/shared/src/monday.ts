export type MondayRuleId = 'moon' | 'ice' | 'giant' | 'bouncy' | 'noPlans' | 'meeting' | 'suspects';

export interface MondayRule {
  id: MondayRuleId;
  name: string;
  description: string;
}

/** Une règle absurde par jour, tirée au sort devant tout le monde. Deux le dernier jour. */
export const MONDAY_RULES: readonly MondayRule[] = [
  { id: 'moon', name: 'Gravité lunaire', description: 'On saute à 4 mètres. Redescendre est une autre affaire.' },
  { id: 'ice', name: 'Verglas', description: 'Tout le monde glisse. Sauf le cascadeur, qui s’en vante.' },
  { id: 'giant', name: 'Livraison XXL', description: 'Vous avez rétréci. Les pièces, non.' },
  { id: 'bouncy', name: 'Sol en mousse', description: 'Tout rebondit, vous compris.' },
  { id: 'noPlans', name: 'Grève des plans', description: 'Plus d’hologrammes. On pose de mémoire, ou au talent.' },
  { id: 'meeting', name: 'Réunion surprise', description: 'Toutes les 40 secondes, tout le monde au même endroit. Sans ordre du jour.' },
  { id: 'suspects', name: 'Tous suspects', description: 'Chacun reçoit un coup bas gratuit. Même les honnêtes.' },
];

export const MONDAY = {
  gravity: 0.34,
  /** Part de l'adhérence qui reste sur le verglas. */
  grip: 0.09,
  giantCarry: 0.75,
  /** Taille affichée des ouvriers pendant une livraison XXL. */
  smallScale: 0.55,
  bounce: 0.92,
  minBounceSpeed: 2.5,
  meetingSeconds: 40,
} as const;

export const getMondayRule = (id: MondayRuleId): MondayRule => {
  const rule = MONDAY_RULES.find((item) => item.id === id);
  if (!rule) throw new Error(`Règle inconnue : ${id}`);
  return rule;
};

/** Tire les règles du jour sans jamais resservir celles de la veille. */
export function drawMondayRules(count: number, used: readonly MondayRuleId[], random: () => number): MondayRuleId[] {
  const pool = MONDAY_RULES.map(({ id }) => id).filter((id) => !used.includes(id));
  return Array.from({ length: Math.min(count, pool.length) }, () => pool.splice(Math.floor(random() * pool.length), 1)).flat();
}
