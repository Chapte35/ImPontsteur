import type { JobId } from './jobs';

export type ObjectiveId = 'dunk' | 'lazy' | 'clingy' | 'taunt' | 'lastTouch' | 'voted' | 'rider' | 'jumper' | 'loiter';

export interface ObjectiveSpec {
  id: ObjectiveId;
  text: string;
  /** Quantité à atteindre, pour la jauge. 1 : c'est fait ou ça ne l'est pas. */
  goal: number;
  /** Joueurs nécessaires pour que ce soit faisable. */
  minPlayers: number;
  /** Seulement s'il y a un vote le soir. */
  needsVote?: boolean;
  /** Seuls ces métiers savent le faire. */
  jobs?: readonly JobId[];
}

/** Tous louches, aucun dangereux pour le pont : sinon, on aurait juste deux imposteurs de plus. */
export const OBJECTIVES: readonly ObjectiveSpec[] = [
  { id: 'dunk', text: 'Fais tomber quelqu’un à l’eau avec ton pouvoir', goal: 1, minPlayers: 2, jobs: ['strongman', 'bouncer'] },
  { id: 'lazy', text: 'Ne porte rien de toute la journée', goal: 1, minPlayers: 2 },
  { id: 'clingy', text: 'Reste collé à la même personne 30 secondes', goal: 30, minPlayers: 2 },
  { id: 'taunt', text: 'Fête au bord du ravin pendant que quelqu’un barbote', goal: 1, minPlayers: 3 },
  { id: 'lastTouch', text: 'Sois le dernier à serrer une fixation avant le convoi', goal: 1, minPlayers: 2 },
  { id: 'voted', text: 'Fais voter au moins une personne contre toi', goal: 1, minPlayers: 3, needsVote: true },
  { id: 'rider', text: 'Traverse le pont sur le convoi', goal: 1, minPlayers: 1 },
  { id: 'jumper', text: 'Saute 15 fois sur le pont, sans raison valable', goal: 15, minPlayers: 1 },
  { id: 'loiter', text: 'Reste planté 12 secondes devant une fixation serrée, sans rien faire', goal: 12, minPlayers: 1 },
];

export const SECRETS = { clingyReach: 2.4, loiterReach: 1.7, tauntReach: 12, blameSeconds: 5 } as const;

export const getObjective = (id: ObjectiveId): ObjectiveSpec => {
  const spec = OBJECTIVES.find((item) => item.id === id);
  if (!spec) throw new Error(`Objectif inconnu : ${id}`);
  return spec;
};

export type PerkId = 'thermos' | 'keys' | 'insurance' | 'bribe' | 'letter';

export interface PerkSpec {
  id: PerkId;
  name: string;
  description: string;
}

/** Primes d'un objectif réussi. L'imposteur a les mêmes : en montrer une ne prouve rien. */
export const PERKS: readonly PerkSpec[] = [
  { id: 'thermos', name: 'Thermos', description: 'Tu cours plus vite pendant 30 secondes de chantier.' },
  { id: 'keys', name: 'Double des clés', description: 'Deux inspections de plus.' },
  { id: 'insurance', name: 'Assurance', description: 'Ta prochaine chute à l’eau ne te coûte rien.' },
  { id: 'bribe', name: 'Pot-de-vin', description: 'Ta voix compte double au prochain vote.' },
  { id: 'letter', name: 'Lettre anonyme', description: 'Combien de coups bas ont été payés aujourd’hui. Pas par qui.' },
];

export const PERK_CHOICES = 3;
export const THERMOS_SECONDS = 30;

export const getPerk = (id: PerkId): PerkSpec => {
  const spec = PERKS.find((item) => item.id === id);
  if (!spec) throw new Error(`Prime inconnue : ${id}`);
  return spec;
};

/** Téléphone de chantier : il sonne une fois par jour, et un seul décroche. */
export const PHONE = { ringSeconds: 18, earliest: 0.3, latest: 0.65 } as const;

/** Mouette : elle passe, elle prend, elle nargue. */
export const SEAGULL = {
  chancePerDay: 0.7,
  earliest: 0.25,
  latest: 0.8,
  approachSpeed: 11,
  /** Un ouvrier court à 5,8 : on la rattrape, mais il faut le vouloir. */
  fleeSpeed: 4.6,
  height: 2.5,
  fleeSeconds: 22,
  /** Avance laissée à la voleuse : sans ça, sa victime la rattraperait avant qu'elle ait décollé. */
  graceSeconds: 1.6,
  scareReach: 2.1,
  /** Fêter fait plus peur que courir. */
  shoutReach: 6,
} as const;

/** Photo : taille d'envoi, et taille maximale acceptée par le serveur. */
export const PHOTO = { width: 400, height: 225, maxLength: 60_000 } as const;
