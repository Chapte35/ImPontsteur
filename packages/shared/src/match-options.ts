import { MATCH } from './config';

/** Réglages d'une partie, changés au camp par n'importe quel joueur. Le premier choix est celui par défaut. */
export const MATCH_OPTIONS = {
  mode: {
    label: 'Mode de jeu',
    choices: [
      { id: 'classic', name: 'Chantier classique', detail: 'Trois jours, un pont, un traître. C’est déjà beaucoup.' },
      { id: 'monday', name: 'Lundi matin', detail: 'Une règle absurde par jour, et deux le dernier' },
    ],
  },
  rule: {
    label: 'Victoire',
    choices: [
      { id: 'every', name: 'Chaque convoi compte', detail: 'Deux convois à l’eau et le chantier ferme' },
      { id: 'last', name: 'Seul le dernier compte', detail: 'Rater les premiers ne coûte que des réparations' },
    ],
  },
  dayLength: {
    label: 'Journées',
    choices: [
      { id: 'normal', name: 'Normales', detail: 'Le temps prévu pour votre équipe' },
      { id: 'long', name: 'Longues', detail: '40 % de temps en plus, pour apprendre' },
      { id: 'short', name: 'Courtes', detail: '25 % de temps en moins, pour souffrir' },
    ],
  },
  impostors: {
    label: 'Imposteurs',
    choices: [
      { id: 'auto', name: 'Automatique', detail: 'Un seul, puis deux à partir de 7 joueurs' },
      { id: 'one', name: 'Un seul', detail: 'Quel que soit le nombre de joueurs' },
      { id: 'two', name: 'Deux', detail: 'À partir de 5 joueurs, sinon un seul' },
    ],
  },
  wallet: {
    label: 'Caisse noire',
    choices: [
      { id: 'normal', name: 'Normale', detail: 'L’imposteur commence avec 2 💰' },
      { id: 'rich', name: 'Pleine', detail: 'L’imposteur commence avec 5 💰' },
      { id: 'broke', name: 'Vide', detail: 'L’imposteur commence sans un sou' },
    ],
  },
} as const;

export type MatchOption = keyof typeof MATCH_OPTIONS;
export type MatchSettings = { [Option in MatchOption]: (typeof MATCH_OPTIONS)[Option]['choices'][number]['id'] };

export const MATCH_OPTION_IDS = Object.keys(MATCH_OPTIONS) as MatchOption[];

export const DEFAULT_MATCH_SETTINGS: MatchSettings = { mode: 'classic', rule: 'every', dayLength: 'normal', impostors: 'auto', wallet: 'normal' };

/** Change un réglage. Un choix inconnu laisse tout en place. */
export function withOption(settings: MatchSettings, option: MatchOption, choice: string): MatchSettings {
  const known = MATCH_OPTIONS[option].choices.find(({ id }) => id === choice);
  return known ? { ...settings, [option]: known.id } : settings;
}

export const DAY_LENGTH: Record<MatchSettings['dayLength'], number> = { short: 0.75, normal: 1, long: 1.4 };
export const START_MONEY: Record<MatchSettings['wallet'], number> = { broke: 0, normal: 2, rich: 5 };

/** Deux traîtres à trois ou quatre, ce ne serait plus une trahison mais une majorité. */
const MIN_PLAYERS_FOR_TWO = 5;

export function impostorCount(choice: MatchSettings['impostors'], players: number): number {
  if (players < MATCH.minPlayersForImpostor) return 0;
  if (choice === 'auto') return MATCH.impostors(players);
  return choice === 'two' && players >= MIN_PLAYERS_FOR_TWO ? 2 : 1;
}
