import { DEFAULT_MATCH_SETTINGS, JOBS } from '@pont/shared';
import type { Career, EntityInfo, GameState, JobStats, Photo, PrivateState } from '@pont/shared';
import { create } from 'zustand';

/** Fenêtre ouverte par-dessus le jeu. */
export type Menu = 'help' | 'settings' | 'match' | 'career';

/** `resuming` : coupure en pleine partie, on tente de reprendre sa place. */
export type Connection = 'idle' | 'connecting' | 'playing' | 'resuming';

export interface Message {
  id: number;
  title?: string;
  text: string;
}

interface GameStore {
  connection: Connection;
  error: string | null;
  playerId: string | null;
  game: GameState;
  me: PrivateState;
  career: Career | null;
  /** Album du jour, reçu au moment du vote. */
  photos: Photo[];
  entities: EntityInfo[];
  timeLeft: number | null;
  notices: Message[];
  announcement: Message | null;
  /** Vue latérale pendant le test de charge. */
  isCinematic: boolean;
  isMuted: boolean;
  menu: Menu | null;
}

const INITIAL: GameStore = {
  connection: 'idle',
  error: null,
  playerId: null,
  game: {
    phase: 'lobby',
    blueprint: 'steel',
    biome: 'meadow',
    size: 'medium',
    sizeChoice: 'auto',
    practiceRole: 'random',
    settings: DEFAULT_MATCH_SETTINGS,
    blueprintChoice: 'random',
    biomeChoice: 'random',
    mondayRules: [],
    isPhoneRinging: false,
    day: 1,
    convoys: [],
    jobStats: Object.fromEntries(JOBS.map(({ id }) => [id, { picks: 0, wins: 0 }])) as JobStats,
    track: 0,
    cannonRecord: null,
    isBoatComing: false,
    people: [],
    filledSlots: [],
    joints: {},
    readyPiers: [],
    stock: {},
    cutTrees: [],
    puddles: [],
    goals: 0,
    lockedJoints: [],
    crossings: [],
    plansHidden: false,
    voted: [],
    debrief: null,
    clue: null,
    result: null,
  },
  me: {
    role: null,
    accomplices: [],
    money: 0,
    tool: null,
    inspectionsLeft: 0,
    usePrompt: null,
    hint: null,
    canInspect: false,
    canSabotage: false,
    targetId: null,
    carrying: null,
    working: null,
    abilityReadyIn: 0,
    isRiding: false,
    swimSeconds: 0,
    drinks: 0,
    highSeconds: 0,
    objective: null,
    perkChoices: [],
    perks: [],
    call: null,
    gift: null,
    canPhotograph: false,
    crane: null,
  },
  career: null,
  photos: [],
  entities: [],
  timeLeft: null,
  notices: [],
  announcement: null,
  isCinematic: true,
  isMuted: false,
  menu: null,
};

const NOTICE_MS = 5_000;
const ANNOUNCEMENT_MS = 5_500;
let nextMessageId = 1;

/** État affiché par l'interface. Ce qui change à chaque image passe par snapshots.ts. */
export const useGameStore = create<GameStore>(() => INITIAL);

export function resetStore(error: string | null): void {
  useGameStore.setState((state) => ({ ...INITIAL, isMuted: state.isMuted, error }));
}

export function pushNotice(text: string): void {
  const id = nextMessageId++;
  useGameStore.setState((state) => ({ notices: [...state.notices, { id, text }].slice(-3) }));
  setTimeout(() => {
    useGameStore.setState((state) => ({ notices: state.notices.filter((notice) => notice.id !== id) }));
  }, NOTICE_MS);
}

export function announce(title: string, text: string): void {
  const id = nextMessageId++;
  useGameStore.setState({ announcement: { id, title, text } });
  setTimeout(() => {
    useGameStore.setState((state) => (state.announcement?.id === id ? { announcement: null } : {}));
  }, ANNOUNCEMENT_MS);
}
