/** Ce que le CV d'un ouvrier additionne, partie après partie. */
export const CAREER_STATS = {
  matches: 'Parties jouées',
  wins: 'Parties gagnées',
  convoysCrossed: 'Convois livrés',
  convoysSunk: 'Convois à l’eau',
  placed: 'Pièces posées',
  bolted: 'Fixations serrées',
  falls: 'Chutes à l’eau',
  rescues: 'Collègues repêchés',
  rides: 'Trajets clandestins',
  secrets: 'Objectifs secrets réussis',
  gulls: 'Mouettes chassées',
  votesRight: 'Votes contre un vrai traître',
  votesWrong: 'Innocents accusés',
  betrayals: 'Trahisons',
  betrayalsWon: 'Trahisons réussies',
  perfectBetrayals: 'Trahisons sans jamais être mis à pied',
  mondays: 'Lundis matin gagnés',
} as const;

export type CareerStat = keyof typeof CAREER_STATS;
export type CareerStats = Record<CareerStat, number>;
export const CAREER_STAT_IDS = Object.keys(CAREER_STATS) as CareerStat[];

export const emptyCareerStats = (): CareerStats => Object.fromEntries(CAREER_STAT_IDS.map((id) => [id, 0])) as CareerStats;

/** `job` : la tenue réglementaire, casque ou toque selon le métier. */
export type HeadwearId = 'job' | 'bigouden' | 'cone' | 'gull' | 'crown' | 'sailor' | 'party' | 'bucket' | 'detective' | 'golden';

export interface HeadwearSpec {
  id: HeadwearId;
  name: string;
  /** Exploit à accomplir. Null : tout le monde l'a. */
  unlock: { stat: CareerStat; goal: number; text: string } | null;
}

export const HEADWEAR: readonly HeadwearSpec[] = [
  { id: 'job', name: 'Tenue réglementaire', unlock: null },
  { id: 'cone', name: 'Cône de chantier', unlock: { stat: 'falls', goal: 10, text: 'Tomber 10 fois à l’eau' } },
  { id: 'bucket', name: 'Seau', unlock: { stat: 'bolted', goal: 50, text: 'Serrer 50 fixations' } },
  { id: 'bigouden', name: 'Coiffe bigoudène', unlock: { stat: 'convoysCrossed', goal: 8, text: 'Livrer 8 convois' } },
  { id: 'sailor', name: 'Bonnet de marin', unlock: { stat: 'rescues', goal: 5, text: 'Repêcher 5 collègues' } },
  { id: 'gull', name: 'Mouette empaillée', unlock: { stat: 'gulls', goal: 3, text: 'Chasser 3 mouettes' } },
  { id: 'detective', name: 'Casquette de détective', unlock: { stat: 'votesRight', goal: 5, text: 'Voter 5 fois contre un vrai traître' } },
  { id: 'party', name: 'Chapeau de fête', unlock: { stat: 'mondays', goal: 1, text: 'Gagner un Lundi matin' } },
  { id: 'crown', name: 'Couronne en carton', unlock: { stat: 'perfectBetrayals', goal: 3, text: 'Trahir 3 fois sans être mis à pied' } },
  { id: 'golden', name: 'Casque d’or', unlock: { stat: 'wins', goal: 10, text: 'Gagner 10 parties' } },
];

export const isUnlocked = ({ unlock }: HeadwearSpec, stats: CareerStats): boolean => unlock === null || stats[unlock.stat] >= unlock.goal;

export interface Career {
  stats: CareerStats;
  hat: HeadwearId;
}

/** Du plus précis au plus général : le premier qui convient l'emporte. */
const TITLES: ReadonlyArray<{ title: string; when(stats: CareerStats): boolean }> = [
  { title: 'Traître agréé', when: (s) => s.betrayalsWon >= 5 },
  { title: 'Saboteur du dimanche', when: (s) => s.betrayals >= 3 && s.betrayalsWon === 0 },
  { title: 'Erreur judiciaire ambulante', when: (s) => s.votesWrong >= 8 && s.votesWrong > s.votesRight * 2 },
  { title: 'Fin limier', when: (s) => s.votesRight >= 8 && s.votesRight > s.votesWrong },
  { title: 'Stagiaire aquatique', when: (s) => s.falls >= 15 && s.falls > s.matches * 3 },
  { title: 'Terreur des mouettes', when: (s) => s.gulls >= 8 },
  { title: 'Agent double, voire triple', when: (s) => s.secrets >= 12 },
  { title: 'Maître-nageur assermenté', when: (s) => s.rescues >= 12 },
  { title: 'Passager professionnel', when: (s) => s.rides >= 10 },
  { title: 'Clé à molette humaine', when: (s) => s.bolted >= 120 },
  { title: 'Chef en puissance', when: (s) => s.wins >= 10 },
  { title: 'Ouvrier confirmé', when: (s) => s.matches >= 8 },
  { title: 'Ouvrier à l’essai', when: (s) => s.matches >= 2 },
];

export const titleOf = (stats: CareerStats): string => TITLES.find(({ when }) => when(stats))?.title ?? 'Petit nouveau';
