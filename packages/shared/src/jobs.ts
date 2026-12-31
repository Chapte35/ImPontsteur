export const CHARACTERS = ['barbarian', 'knight', 'mage', 'rogue', 'rogue_hooded', 'skeleton_minion', 'skeleton_warrior', 'skeleton_rogue'] as const;
export type CharacterId = (typeof CHARACTERS)[number];

export type JobId = 'strongman' | 'foreman' | 'inspector' | 'mechanic' | 'stuntman' | 'bouncer' | 'cook' | 'apprentice';

export interface JobSpec {
  id: JobId;
  name: string;
  character: CharacterId;
  passive: string;
  ability: { name: string; description: string; cooldown: number };
}

/** Métiers du chantier. L'imposteur en a un aussi, et chaque pouvoir lui sert d'alibi. */
export const JOBS: readonly JobSpec[] = [
  {
    id: 'strongman',
    name: 'Costaud',
    character: 'barbarian',
    passive: 'Porte seul les pièces lourdes, presque sans ralentir.',
    ability: { name: 'Coup d’épaule', description: 'Envoie valser tout ce qui l’entoure.', cooldown: 14 },
  },
  {
    id: 'foreman',
    name: 'Chef de chantier',
    character: 'knight',
    passive: 'Connaît les plans par cœur : quand ils disparaissent, on ne pose qu’à côté de lui.',
    ability: { name: 'Au boulot !', description: 'Tout le monde accélère autour de lui, 8 secondes.', cooldown: 30 },
  },
  {
    id: 'inspector',
    name: 'Inspecteur',
    character: 'mage',
    passive: '4 inspections par jour, et repère les pièces trop courtes.',
    ability: { name: 'Contrôle général', description: 'Compte les fixations défectueuses de la travée. En secret.', cooldown: 45 },
  },
  {
    id: 'mechanic',
    name: 'Mécano',
    character: 'rogue',
    passive: 'Fixe, scie et abat 40 % plus vite, et débloque seul une fixation grippée.',
    ability: { name: 'Contre-écrou', description: 'Cette fixation devient insabotable jusqu’à demain.', cooldown: 35 },
  },
  {
    id: 'stuntman',
    name: 'Cascadeur',
    character: 'rogue_hooded',
    passive: 'Court 20 % plus vite et ne glisse jamais.',
    ability: { name: 'Grand saut', description: 'Un bond par-dessus le vide, même chargé.', cooldown: 6 },
  },
  {
    id: 'bouncer',
    name: 'Videur',
    character: 'skeleton_warrior',
    passive: 'À deux avec lui, une pièce lourde va plus vite qu’à vide. Personne ne le bouscule.',
    ability: { name: 'Vol plané', description: 'Lance le collègue le plus proche droit devant, par-dessus le vide s’il le faut.', cooldown: 9 },
  },
  {
    id: 'cook',
    name: 'Cuistot',
    character: 'skeleton_rogue',
    passive: 'Repêche deux fois plus vite, et n’est jamais soûl.',
    ability: { name: 'Galette-saucisse', description: 'Sèche les collègues proches et recharge leurs pouvoirs.', cooldown: 40 },
  },
  {
    id: 'apprentice',
    name: 'Apprenti',
    character: 'skeleton_minion',
    passive: 'En stage depuis 1987. Travaille 40 % plus vite à côté d’un collègue.',
    ability: { name: 'Faire pareil', description: 'Copie le pouvoir du collègue le plus proche.', cooldown: 18 },
  },
];

export const getJob = (id: JobId): JobSpec => {
  const job = JOBS.find((item) => item.id === id);
  if (!job) throw new Error(`Métier inconnu : ${id}`);
  return job;
};

export const JOB_POWERS = {
  strongmanCarry: 0.85,
  /** Même facteur pour boulonner et saboter : la vitesse ne trahit pas. */
  mechanicWork: 0.6,
  inspectorInspections: 4,
  shoveRadius: 3,
  shoveSpeed: 9,
  rallyRadius: 14,
  rallySeconds: 8,
  rallySpeed: 1.35,
  stuntmanSpeed: 1.2,
  foremanRadius: 9,
  leapSpeed: 11.5,
  leapLift: 7,
  throwReach: 2.6,
  bouncerDuo: 1.15,
  mealRadius: 10,
  copyRadius: 9,
  apprenticeRadius: 4,
} as const;
