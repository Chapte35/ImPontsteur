import { SABOTAGES } from './config';
import type { SabotageId, VehicleId } from './config';
import { JOBS } from './jobs';
import type { JobId } from './jobs';
import type { ItemId } from './items';
import type { BiomeId } from './biomes';
import type { BlueprintId, BridgeSize, Vec3 } from './level';

export type Phase = 'lobby' | 'build' | 'test' | 'vote' | 'result';

/**
 * Intention du joueur, jamais une touche. Un joystick tactile produira
 * exactement le même objet : le serveur ne verra pas la différence.
 */
export interface PlayerIntent {
  /** Direction voulue dans le repère du monde, norme <= 1. */
  moveX: number;
  moveZ: number;
  /** Où regarde le joueur, dans le repère du monde (tangage positif vers le bas). Null : droit devant. */
  look: { yaw: number; pitch: number } | null;
  jump: boolean;
  /** Ramasser, poser, aider à porter, boulonner : le serveur choisit selon le contexte. */
  use: boolean;
  inspect: boolean;
  sabotage: boolean;
  drop: boolean;
  /** Pouvoir actif du métier. */
  ability: boolean;
  /** Fêter, narguer, faire diversion. */
  emote: boolean;
}

export const IDLE_INTENT: PlayerIntent = {
  moveX: 0,
  moveZ: 0,
  look: null,
  jump: false,
  use: false,
  inspect: false,
  sabotage: false,
  drop: false,
  ability: false,
  emote: false,
};

export interface PersonInfo {
  id: string;
  name: string;
  color: string;
  job: JobId;
  /** Petit-fils du maire, zadistes : affichés comme les autres, mais sans vote ni rôle. */
  npc: boolean;
  /** Collègue artificiel : joue, vote et peut trahir comme un humain. */
  bot: boolean;
  ready: boolean;
  /** Mis à pied par le vote : ne peut rien toucher jusqu'au lendemain. */
  suspended: boolean;
  /** Ce qu'il a en main au camp. */
  held: 'mug' | 'pipe' | null;
}

export type Pose = 'idle' | 'run' | 'air' | 'carry' | 'carryRun' | 'hammer' | 'inspect' | 'cheer' | 'sit' | 'flail' | 'chop' | 'swim' | 'drink' | 'duel';

export type EntityInfo =
  | { id: string; kind: 'person' }
  | { id: string; kind: 'decor' }
  | { id: string; kind: 'vehicle'; vehicle: VehicleId }
  | { id: string; kind: 'boat' }
  /** `isExpiring` : oubliée par terre depuis trop longtemps, elle va disparaître. */
  | { id: string; kind: 'piece'; item: ItemId; size: Vec3; isExpiring: boolean };

/** [id, x, y, z, qx, qy, qz, qw] : un tableau pour ne pas répéter les clés 30 fois par seconde. */
export type EntityTransform = [string, number, number, number, number, number, number, number];

/** `seized` : desserré et grippé, il faut être deux dessus. */
export type JointLook = 'empty' | 'loose' | 'seized' | 'bolted' | 'broken';

/** Longueur du pont : `auto` suit le nombre de joueurs. */
export type SizeChoice = 'auto' | BridgeSize;

/** Camp imposé au seul humain d'une partie avec bots, pour s'entraîner. */
export type PracticeRole = 'random' | 'builder' | 'impostor';

export interface LogEntry {
  day: number;
  text: string;
  kind: 'info' | 'sabotage' | 'nature' | 'break';
}

export interface MatchResult {
  /** `builders` : le dernier convoi est passé. */
  winner: 'builders' | 'impostors';
  headline: string;
  impostors: string[];
  awards: Array<{ title: string; name: string; detail: string }>;
  log: LogEntry[];
}

/** Combien de fois chaque métier a été choisi par un humain, et combien de fois il a gagné. */
export type JobStats = Record<JobId, { picks: number; wins: number }>;

export interface GameState {
  phase: Phase;
  blueprint: BlueprintId;
  biome: BiomeId;
  size: BridgeSize;
  sizeChoice: SizeChoice;
  practiceRole: PracticeRole;
  day: number;
  /** Convois tirés au sort pour les trois jours. */
  convoys: VehicleId[];
  jobStats: JobStats;
  /** Disque du jukebox, 0 = éteint. */
  track: number;
  cannonRecord: { name: string; meters: number } | null;
  /** Le bateau arrive ou passe. */
  isBoatComing: boolean;
  people: PersonInfo[];
  filledSlots: string[];
  joints: Record<string, JointLook>;
  /** Piles en place, sur lesquelles on peut s'appuyer. */
  readyPiers: number[];
  /** Stocks limités, par objet. */
  stock: Partial<Record<ItemId, number>>;
  cutTrees: number[];
  puddles: Array<{ x: number; z: number }>;
  /** Buts marqués au camp de base. Statistique vitale. */
  goals: number;
  /** Contre-écrous posés aujourd'hui. */
  lockedJoints: string[];
  /** Passages précédents : true = le convoi est arrivé entier. */
  crossings: boolean[];
  /** Le chef est cancel : plus de plans à l'écran. */
  plansHidden: boolean;
  /** Qui a déjà voté, sans dire pour qui. */
  voted: string[];
  debrief: string | null;
  result: MatchResult | null;
}

/** Ce qu'un seul joueur a le droit de savoir. */
export interface PrivateState {
  role: 'builder' | 'impostor' | null;
  accomplices: string[];
  money: number;
  tool: SabotageId | null;
  inspectionsLeft: number;
  /** Ce que fera la touche « utiliser » ici et maintenant. */
  usePrompt: string | null;
  canInspect: boolean;
  canSabotage: boolean;
  /** Emplacement ou attache visé, pour le surligner. */
  targetId: string | null;
  /** Pourquoi rien n'est possible ici, quand ça mérite une explication. */
  hint: string | null;
  carrying: ItemId | null;
  /** Durée du geste en cours, pour la jauge. */
  working: { label: string; seconds: number; needsPartner: boolean } | null;
  /** Secondes avant de pouvoir réutiliser son pouvoir. */
  abilityReadyIn: number;
  isRiding: boolean;
  /** Secondes avant de ressortir de l'eau, 0 au sec. */
  swimSeconds: number;
  /** Verres dans le nez, et secondes de fumette. Uniquement au camp. */
  drinks: number;
  highSeconds: number;
}

export type FxKind = 'pickup' | 'place' | 'hammer' | 'bolted' | 'unbolted' | 'snap' | 'crash' | 'explosion' | 'splash' | 'cheer' | 'crank' | 'shove' | 'rally' | 'leap' | 'lock' | 'chop' | 'timber' | 'saw' | 'cannon' | 'fill' | 'boing' | 'goal' | 'slip' | 'poof' | 'party' | 'highfive' | 'rescue' | 'throw' | 'meal' | 'order' | 'drink' | 'toast' | 'puff' | 'slam' | 'horn' | 'weld' | 'jukebox';

export type ClientMessage =
  | { type: 'join'; name: string }
  | { type: 'intent'; intent: PlayerIntent }
  | { type: 'ready' }
  | { type: 'job'; job: JobId }
  | { type: 'addBot' }
  | { type: 'removeBot' }
  | { type: 'nextBlueprint' }
  | { type: 'nextBiome' }
  | { type: 'nextSize' }
  | { type: 'nextPracticeRole' }
  | { type: 'buy'; sabotage: SabotageId }
  | { type: 'vote'; targetId: string | null };

export type ServerMessage =
  | { type: 'welcome'; playerId: string }
  | { type: 'refused'; reason: string }
  | { type: 'state'; state: GameState }
  | { type: 'private'; state: PrivateState }
  | { type: 'entities'; entities: EntityInfo[] }
  | {
      type: 'snapshot';
      time: number;
      transforms: EntityTransform[];
      poses: Record<string, Pose>;
      /** Tête de chaque personne par rapport à son corps : [lacet, tangage]. */
      looks: Record<string, [number, number]>;
      /** Secondes restantes dans la phase, null s'il n'y a pas de limite. */
      timeLeft: number | null;
      /** Effort de chaque travée pendant le test, 1 = rupture. */
      stress: number[];
      wind: number;
      /** Hauteur de chaque pile, de 0 (engloutie) à 1 (en place). */
      piers: number[];
      /** Ouverture du pont-levis, de 0 à 1. */
      lift: number;
      /** Avancée du bloc suspendu à la grue, de 0 à 1. */
      crane: number;
      /** Bras de fer en cours : -1, le joueur de gauche gagne ; 1, celui de droite. */
      duel: number | null;
      /** Puissance du canon humain, null s'il est vide. */
      cannonPower: number | null;
    }
  | { type: 'fx'; kind: FxKind; position: Vec3 }
  | { type: 'announce'; title: string; text: string }
  /** Message privé : seul le joueur concerné le reçoit. */
  | { type: 'notice'; text: string };

const MAX_NAME_LENGTH = 16;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function finite(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function parseIntent(value: unknown): PlayerIntent | null {
  if (!isRecord(value)) return null;
  const moveX = finite(value.moveX);
  const moveZ = finite(value.moveZ);
  // Norme bornée : un client modifié ne court pas plus vite que les autres.
  const scale = 1 / Math.max(1, Math.hypot(moveX, moveZ));
  return {
    moveX: moveX * scale,
    moveZ: moveZ * scale,
    look: isRecord(value.look) ? { yaw: finite(value.look.yaw), pitch: finite(value.look.pitch) } : null,
    jump: value.jump === true,
    use: value.use === true,
    inspect: value.inspect === true,
    sabotage: value.sabotage === true,
    drop: value.drop === true,
    ability: value.ability === true,
    emote: value.emote === true,
  };
}

/** Tout ce qui vient du réseau passe par ici : null si le message est invalide. */
export function parseClientMessage(raw: string): ClientMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  switch (value.type) {
    case 'join': {
      if (typeof value.name !== 'string') return null;
      const name = value.name.trim().slice(0, MAX_NAME_LENGTH);
      return name ? { type: 'join', name } : null;
    }
    case 'intent': {
      const intent = parseIntent(value.intent);
      return intent ? { type: 'intent', intent } : null;
    }
    case 'ready':
    case 'addBot':
    case 'removeBot':
    case 'nextBlueprint':
    case 'nextBiome':
    case 'nextSize':
    case 'nextPracticeRole':
      return { type: value.type };
    case 'job': {
      const job = JOBS.find((item) => item.id === value.job);
      return job ? { type: 'job', job: job.id } : null;
    }
    case 'buy': {
      const spec = SABOTAGES.find((item) => item.id === value.sabotage);
      return spec ? { type: 'buy', sabotage: spec.id } : null;
    }
    case 'vote':
      return { type: 'vote', targetId: typeof value.targetId === 'string' ? value.targetId : null };
    default:
      return null;
  }
}
