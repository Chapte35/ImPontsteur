/** Tous les réglages d'équilibrage sont ici : c'est le seul fichier à toucher pour changer le feeling. */

export const NETWORK = {
  port: 3001,
  path: '/ws',
  maxPlayers: 8,
  snapshotRate: 30,
  inputRate: 30,
  /** Retard d'affichage volontaire, pour toujours interpoler entre deux instantanés. */
  interpolationDelayMs: 70,
} as const;

export const PHYSICS = {
  tickRate: 60,
  gravity: -9.81,
} as const;

export const MATCH = {
  days: 3,
  /** Durée d'une journée selon le nombre de joueurs (seul, on porte tout soi-même) et de travées. */
  buildSeconds: (players: number, day: number, spans: number): number =>
    (((players <= 1 ? 300 : players <= 2 ? 220 : players <= 5 ? 165 : 175) * spans) / 3) * (day === 1 ? 1 : 0.75),
  /** Prime de temps le lendemain d'un passage réussi. */
  successBonusSeconds: 20,
  /** Règle « chaque convoi compte » : autant de convois à l'eau et le chantier ferme. */
  sunkLimit: 2,
  /** Ce que touche l'imposteur à chaque convoi coulé. */
  sunkPrize: 3,
  /** Deux convois passés sur deux : la mairie rallonge la dernière journée et paie un gardien de nuit. */
  flawlessBonusSeconds: 25,
  guardedNight: { planks: 0, bolts: 2, girders: 0, seized: 0 },
  voteSeconds: 40,
  debriefSeconds: 9,
  minPlayersForImpostor: 3,
  impostors: (players: number): number => (players >= 7 ? 2 : players >= 3 ? 1 : 0),
  /**
   * Dégâts de chaque nuit, par jour (`seized` : desserrés ET grippés, à débloquer à deux).
   * C'est ce qui remplit les jours 2 et 3, et ce qui donne à tout le monde, traître compris,
   * une bonne raison de traîner près des fixations.
   */
  nightDamage: [
    { planks: 0, bolts: 0, girders: 0, seized: 0 },
    { planks: 3, bolts: 3, girders: 0, seized: 1 },
    { planks: 1, bolts: 3, girders: 1, seized: 2 },
  ],
  /** Les renforts ne sont livrés qu'à partir de ce jour. */
  trussDay: 2,
  /** Boulons rouillés naturellement chaque matin à partir du jour 2 : un défaut ne prouve jamais rien. */
  naturalDefects: 1,
} as const;

export const PLAYER = {
  halfHeight: 0.45,
  radius: 0.35,
  mass: 80,
  speed: 5.8,
  acceleration: 45,
  jumpSpeed: 5.5,
  /** Avec une pièce sur l'épaule, on décolle quand même. */
  loadedJumpSpeed: 4.6,
  /** Sous cette hauteur, plouf : retour sur la berge. */
  respawnBelowY: -8.6,
} as const;

export const CARRY = {
  duoSpeed: 0.95,
  duoDistance: 5,
  pickupReach: 2.4,
  placeReach: 3.2,
} as const;

/** Ce qui traîne par terre finit par disparaître, pour ne pas transformer le chantier en décharge. */
export const LITTER = { pieceSeconds: 45, fragmentSeconds: 12, sunkSeconds: 6, warningSeconds: 6, sunkBelowY: -3 } as const;

/** Un arbre abattu repousse : la forêt ne peut pas se retrouver vide. */
export const TREE_REGROW_SECONDS = 50;

export const WORK = {
  /** Durée identique pour boulonner, saboter ou changer un boulon : le geste ne trahit personne. */
  seconds: 1.5,
  strikes: 3,
  inspectSeconds: 1.2,
  inspectionsPerDay: 2,
  reach: 1.7,
} as const;

/** Portée des machines et des arbres, depuis leur bord. */
export const STATION_REACH = 1.5;

/** Treuils des piles englouties. */
export const WINCH = { seconds: 5, decay: 0.35, crew: 2 } as const;

export const CHOP = { seconds: 2.2, strikes: 5 } as const;
export const SAW_SECONDS = 3;
export const CANNON_FLIGHT_SECONDS = 0.7;

/** Pièces livrées trop courtes : le hasard en fournit aussi, donc ça ne prouve rien. */
export const SHORT_PIECES = { naturalChance: 0.04, badBatch: 3 } as const;

/** Flaques de savon. */
export const SOAP = { radius: 1.2, seconds: 20, minSpeed: 2.2 } as const;

/** Résistances en newtons, par bout de poutre. */
export const STRENGTH = {
  bolted: 42_000,
  /** Poutre posée mais pas boulonnée : porte des ouvriers, pas une voiture. */
  loose: 5_000,
  /** Bonus d'un renfort latéral, ajouté aux deux bouts de sa poutre. */
  truss: 18_000,
  shoddy: 0.5,
  /** Par matin écoulé : bénin le premier, mortel le deuxième si personne n'a inspecté. */
  rust: [1, 0.92, 0.6, 0.4],
  loadSmoothing: 0.3,
} as const;

/** Une travée longue concentre davantage le convoi sur ses bouts : on compense pour garder le même équilibre partout. */
export const spanStrength = (length: number): number => (1 - 1.55 / length) / (1 - 1.55 / 7.4);

export type VehicleId = 'taxi' | 'granny' | 'icecream' | 'moving' | 'cider' | 'sheep' | 'castle' | 'menhir' | 'yacht';

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  /** Ce qui le distingue des autres convois du même jour. */
  quirk: string;
  /** Jour où il peut se présenter. Le tonnage en dépend, donc l'équilibre aussi. */
  day: number;
  tons: number;
  speed: number;
  /** Boîte de collision, en mètres. */
  size: { x: number; y: number; z: number };
  wheelRadius: number;
  /** Perd son chargement liquide : ça glisse derrière lui. */
  isLeaking: boolean;
  /** Places de passager, pieds posés, par rapport au centre du véhicule. */
  seats: ReadonlyArray<{ x: number; y: number; z: number }>;
}

/** Capot, coffre et toit : communs à toutes les voitures, à l'échelle près. */
const carSeats = (scale: number): Array<{ x: number; y: number; z: number }> => [
  { x: 1.5 * scale, y: 0.18 * scale, z: 0.45 * scale },
  { x: 1.5 * scale, y: 0.18 * scale, z: -0.45 * scale },
  { x: -1.75 * scale, y: 0.2 * scale, z: 0.45 * scale },
  { x: -1.75 * scale, y: 0.2 * scale, z: -0.45 * scale },
];

type VehicleClass = Pick<VehicleSpec, 'day' | 'tons' | 'size' | 'wheelRadius' | 'seats'>;

const LIGHT: VehicleClass = {
  day: 1,
  tons: 4,
  size: { x: 4.4, y: 1.7, z: 2 },
  wheelRadius: 0.36,
  seats: [{ x: 0.35, y: 0.9, z: 0.4 }, { x: 0.35, y: 0.9, z: -0.4 }, { x: -0.7, y: 1.6, z: 0.3 }, { x: -0.7, y: 1.6, z: -0.3 }, ...carSeats(1)],
};
const LOADED: VehicleClass = {
  day: 2,
  tons: 8,
  size: { x: 4.6, y: 1.7, z: 2 },
  wheelRadius: 0.36,
  seats: [{ x: -0.3, y: 1.4, z: 0.5 }, { x: -0.3, y: 1.4, z: -0.5 }, { x: 0.6, y: 0.95, z: 0 }, { x: -1.1, y: 2.3, z: 0 }, ...carSeats(1.04)],
};
const ABSURD: VehicleClass = {
  day: 3,
  tons: 14,
  size: { x: 5.2, y: 1.9, z: 2.3 },
  wheelRadius: 0.42,
  seats: [{ x: 0, y: 6, z: 0 }, { x: 1.2, y: 1.6, z: 0.8 }, { x: 1.2, y: 1.6, z: -0.8 }, { x: -1.2, y: 1.6, z: 0 }, ...carSeats(1.18)],
};

const vehicle = (kind: VehicleClass, id: VehicleId, name: string, speed: number, quirk: string, isLeaking = false): VehicleSpec => ({
  ...kind,
  id,
  name,
  speed,
  quirk,
  isLeaking,
});

/** Trois candidats par jour, tirés au sort. Même poids le même jour : la surprise ne change pas la difficulté. */
export const VEHICLES: readonly VehicleSpec[] = [
  vehicle(LIGHT, 'taxi', 'Le taxi', 5, 'Le compteur tourne.'),
  vehicle(LIGHT, 'granny', 'La voiture de Mamie', 3, 'Elle a tout son temps. Vos nerfs, moins.'),
  vehicle(LIGHT, 'icecream', 'Le camion de glaces', 5.6, 'En retard, comme le printemps.'),
  vehicle(LOADED, 'moving', 'Le déménagement', 4.2, 'Rien n’est attaché.'),
  vehicle(LOADED, 'cider', 'Le camion de cidre', 4, 'Il fuit, et ça glisse derrière.', true),
  vehicle(LOADED, 'sheep', 'La bétaillère', 4.6, 'Ils sont sur le toit. Ne cherchez pas.'),
  vehicle(ABSURD, 'castle', 'Le château du maire', 3.4, 'Livré monté.'),
  vehicle(ABSURD, 'menhir', 'Le menhir municipal', 3, 'Commande publique, 14 tonnes.'),
  vehicle(ABSURD, 'yacht', 'Le yacht du maire', 3.7, 'Note de frais.'),
];

export function getVehicle(id: VehicleId): VehicleSpec {
  const spec = VEHICLES.find((item) => item.id === id);
  if (!spec) throw new Error(`Véhicule inconnu : ${id}`);
  return spec;
}

/** Vitesse d'approche sur la route, avant de lever le pied au pied du pont. */
export const APPROACH = { speed: 15, braking: 3.6, slowFromX: -19 } as const;

/** Tomber à l'eau : on barbote, de plus en plus longtemps, sauf si un collègue lance la bouée. */
export const DROWNING = {
  seconds: 9,
  /** Ajouté à chaque nouvelle chute de la journée. */
  repeatSeconds: 5,
  maxSeconds: 24,
  /** Seul sur le chantier, ou pendant le test : personne pour aider, donc on abrège. */
  aloneSeconds: 5,
  testSeconds: 3,
  rescueSeconds: 1.6,
  /** Trempé : on court moins vite. Sauvé par un collègue, on l'est à peine. */
  soakedSeconds: 10,
  soakedSpeed: 0.75,
} as const;

/** Deux personnes qui fêtent en même temps, côte à côte : tope là, et un coup de boost. */
export const HIGH_FIVE = { reach: 2, seconds: 6, cooldown: 25 } as const;

/** Grue du pont préfabriqué, pilotée à la main : un seul suffit, un second à l'élingue calme le balancement. */
export const CRANE = {
  mastHeight: 10,
  /** Vitesse du chariot et du crochet, en mètres par seconde. */
  speed: 6.8,
  acceleration: 9,
  hoistSpeed: 4.5,
  minRadius: 2.5,
  minHeight: 0.9,
  maxHeight: 8.6,
  /** Hauteur du crochet au-dessus du centre d'un bloc. */
  slingLength: 0.85,
  /** Frottement du balancement, seul puis avec quelqu'un à l'élingue. */
  damping: 1.05,
  guidedDamping: 4,
  guidedSpeed: 1.35,
  grabReach: 1.7,
  /** Le bloc se cale tout seul s'il est lâché à cette distance de son emplacement. */
  placeReach: 1.1,
  /** Au-delà de cette vitesse, le bloc ne pousse plus les gens : il les envoie. */
  hitSpeed: 1.6,
} as const;

/** Pont-levis : il faut tenir le tablier levé pendant que le bateau passe. */
export const DRAWBRIDGE = {
  liftSeconds: 3.2,
  lowerSeconds: 4,
  angle: 1.2,
  /** Ouverture minimale pour que le mât passe. */
  clearance: 0.72,
  boatSpeed: 6.5,
  boatStartZ: 74,
} as const;

/** Au camp. */
export const TAVERN_RULES = {
  maxDrinks: 5,
  soberSeconds: 22,
  passedOutSeconds: 3,
  highSeconds: 14,
  duelPush: 0.085,
  tracks: 3,
} as const;

export type SabotageId =
  | 'shoddy'
  | 'rust'
  | 'bomb'
  | 'loosen'
  | 'badBatch'
  | 'soap'
  | 'clock'
  | 'grandson'
  | 'activists'
  | 'cancelled';

export interface SabotageSpec {
  id: SabotageId;
  name: string;
  description: string;
  cost: number;
  /** `joint` : à poser sur un boulon avec A. `instant` : effet immédiat à l'achat. */
  mode: 'joint' | 'instant';
  /** Casser le pont, ou simplement empêcher de le finir à temps. */
  goal: 'break' | 'stall';
  /** Comment les autres peuvent s'en sortir. Affiché dans l'aide. */
  counter: string;
}

export const SABOTAGES: readonly SabotageSpec[] = [
  { id: 'shoddy', name: 'Fixation foireuse', description: 'Elle a l’air neuve. Elle ne l’est pas.', cost: 2, mode: 'joint', goal: 'break', counter: 'Inspecter, puis refaire la fixation. Des renforts suffisent au jour 2.' },
  { id: 'rust', name: 'Rouille lente', description: 'Invisible aujourd’hui, pire chaque matin.', cost: 1, mode: 'joint', goal: 'break', counter: 'Inspecter chaque matin. La pluie en ajoute aussi : ça n’accuse personne.' },
  { id: 'bomb', name: 'Bombe', description: 'Explose quand le convoi passe dessus.', cost: 6, mode: 'joint', goal: 'break', counter: 'Inspecter : ça fait tic-tac. Un contre-écrou du mécano l’empêche.' },
  { id: 'loosen', name: 'Tout desserrer', description: 'Une fixation à refaire. Pas très discret.', cost: 1, mode: 'joint', goal: 'stall', counter: 'Refixer. Et se demander qui était à côté.' },
  { id: 'badBatch', name: 'Lot défectueux', description: 'Les 3 prochaines pièces sont trop courtes.', cost: 2, mode: 'instant', goal: 'stall', counter: 'L’inspecteur repère la pièce avant le trajet.' },
  { id: 'soap', name: 'Flaque de savon', description: 'Là où tu te tiens. Pars avant les autres.', cost: 1, mode: 'instant', goal: 'stall', counter: 'Marcher au lieu de courir. Le cascadeur ne glisse jamais.' },
  { id: 'clock', name: 'Avancer la pendule', description: '20 secondes de moins. Une fois par jour.', cost: 4, mode: 'instant', goal: 'stall', counter: 'Aucune. Travailler plus vite.' },
  { id: 'grandson', name: 'Petit-fils du maire', description: 'Il vient « aider » 40 secondes.', cost: 4, mode: 'instant', goal: 'stall', counter: 'Repasser derrière lui, ou un coup d’épaule du costaud.' },
  { id: 'activists', name: 'Appeler les zadistes', description: 'Entrée du pont bloquée 18 secondes.', cost: 3, mode: 'instant', goal: 'stall', counter: 'Préparer les pièces en attendant : ils repartent tout seuls.' },
  { id: 'cancelled', name: 'Cancel le chef', description: 'Plus de plans : on ne pose rien loin d’un chef.', cost: 3, mode: 'instant', goal: 'stall', counter: 'Rester à moins de 9 mètres d’un chef de chantier.' },
];

export const WALLET = {
  /** Gagné à chaque pièce posée et chaque boulon serré : le traître s'enrichit en travaillant bien. */
  perJob: 1,
  max: 12,
} as const;

export const EVENTS = {
  grandsonSeconds: 40,
  activistsSeconds: 18,
  cancelledSeconds: 25,
  clockPenaltySeconds: 20,
  windSeconds: 18,
  windSpeed: 2.6,
} as const;

/** Ralenti au moment où le pont cède : la meilleure seconde de la partie mérite d'en durer trois. */
export const SLOW_MOTION = { scale: 0.3, seconds: 2.6 } as const;
