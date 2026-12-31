import { create } from 'zustand';
import { PAD_BINDINGS, useDevice } from '../input/gamepad';
import { TOUCH_LABELS } from '../input/touch';
import type { QualityChoice } from './quality';

/** Tout ce qui se reconfigure. L'ordre est celui de l'écran de réglages. */
export const ACTIONS = [
  { id: 'forward', label: 'Avancer', code: 'KeyW' },
  { id: 'back', label: 'Reculer', code: 'KeyS' },
  { id: 'left', label: 'Aller à gauche', code: 'KeyA' },
  { id: 'right', label: 'Aller à droite', code: 'KeyD' },
  { id: 'jump', label: 'Sauter', code: 'Space' },
  { id: 'use', label: 'Prendre, poser, fixer', code: 'KeyE' },
  { id: 'drop', label: 'Lâcher', code: 'KeyG' },
  { id: 'inspect', label: 'Inspecter', code: 'KeyF' },
  { id: 'ability', label: 'Pouvoir du métier', code: 'KeyR' },
  { id: 'emote', label: 'Fêter', code: 'KeyV' },
  { id: 'photo', label: 'Prendre la photo du jour', code: 'KeyX' },
  { id: 'sabotage', label: 'Saboter', code: 'KeyQ' },
  { id: 'ready', label: 'Je suis prêt', code: 'KeyT' },
  { id: 'view', label: 'Changer de vue (test)', code: 'KeyC' },
  { id: 'mute', label: 'Couper le son', code: 'Semicolon' },
  { id: 'match', label: 'Menu de partie (au camp)', code: 'KeyP' },
  { id: 'career', label: 'Mon CV et mes chapeaux', code: 'KeyI' },
  { id: 'help', label: 'Guide', code: 'KeyH' },
  { id: 'settings', label: 'Réglages', code: 'KeyO' },
] as const;

export type Action = (typeof ACTIONS)[number]['id'];
export type Bindings = Record<Action, string>;

export interface Settings {
  /** De 0 à 1. */
  volume: number;
  ambience: number;
  /** Multiplicateur, 1 par défaut. */
  sensitivity: number;
  isLookInverted: boolean;
  quality: QualityChoice;
  /** Codes physiques (event.code) : la disposition du clavier ne change rien. */
  bindings: Bindings;
}

export const QUALITIES: ReadonlyArray<{ id: QualityChoice; label: string }> = [
  { id: 'auto', label: 'Automatique' },
  { id: 'high', label: 'Belle' },
  { id: 'medium', label: 'Moyenne' },
  { id: 'low', label: 'Légère' },
];

export const SENSITIVITY = { min: 0.2, max: 3 } as const;

export const DEFAULT_SETTINGS: Settings = {
  volume: 0.5,
  ambience: 0.5,
  sensitivity: 1,
  isLookInverted: false,
  quality: 'auto',
  bindings: Object.fromEntries(ACTIONS.map(({ id, code }) => [id, code])) as Bindings,
};

const STORAGE_KEY = 'pont-imposteur:reglages';

const within = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/** Relit les réglages enregistrés, champ par champ : une vieille sauvegarde ne doit rien casser. */
function load(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Settings>;
    const bindings = { ...DEFAULT_SETTINGS.bindings };
    for (const { id } of ACTIONS) {
      const code = saved.bindings?.[id];
      if (typeof code === 'string') bindings[id] = code;
    }
    return {
      volume: within(saved.volume, 0, 1, DEFAULT_SETTINGS.volume),
      ambience: within(saved.ambience, 0, 1, DEFAULT_SETTINGS.ambience),
      sensitivity: within(saved.sensitivity, SENSITIVITY.min, SENSITIVITY.max, DEFAULT_SETTINGS.sensitivity),
      isLookInverted: saved.isLookInverted === true,
      quality: QUALITIES.find(({ id }) => id === saved.quality)?.id ?? DEFAULT_SETTINGS.quality,
      bindings,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export const useSettings = create<Settings>(load);

useSettings.subscribe((settings) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Navigation privée ou stockage plein : les réglages dureront le temps de la partie.
  }
});

/** Touches déjà prises par le salon, la boutique et le vote. */
const isReserved = (code: string): boolean =>
  /^(Digit|Numpad|F\d)/.test(code) || ['Escape', 'Tab', 'KeyB', 'KeyN', 'MetaLeft', 'MetaRight'].includes(code);

/** Attribue une touche. Si une autre action l'avait, elles échangent. Retourne false si la touche est réservée. */
export function bind(action: Action, code: string): boolean {
  if (isReserved(code)) return false;
  const { bindings } = useSettings.getState();
  const previousOwner = ACTIONS.find(({ id }) => bindings[id] === code)?.id;
  const next = { ...bindings, [action]: code };
  if (previousOwner && previousOwner !== action) next[previousOwner] = bindings[action];
  useSettings.setState({ bindings: next });
  return true;
}

// --- Libellés ------------------------------------------------------------------------

const NAMED_KEYS: Record<string, string> = {
  Space: 'Espace',
  ShiftLeft: 'Maj',
  ShiftRight: 'Maj droite',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl droite',
  AltLeft: 'Alt',
  AltRight: 'Alt Gr',
  Enter: 'Entrée',
  Backspace: 'Retour',
  CapsLock: 'Verr. maj',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

/** Repli AZERTY, pour les navigateurs qui ne savent pas dire quel clavier est branché. */
const AZERTY: Record<string, string> = { KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyZ: 'W', Semicolon: 'M', KeyM: ',' };

const useLayout = create<{ labels: ReadonlyMap<string, string> | null }>(() => ({ labels: null }));

interface KeyboardWithLayout {
  getLayoutMap?: () => Promise<ReadonlyMap<string, string>>;
}

const { keyboard } = navigator as Navigator & { keyboard?: KeyboardWithLayout };
void keyboard
  ?.getLayoutMap?.()
  .then((labels) => useLayout.setState({ labels }))
  .catch(() => undefined);

export function labelOf(code: string, layout: ReadonlyMap<string, string> | null): string {
  const label = NAMED_KEYS[code] ?? layout?.get(code) ?? AZERTY[code] ?? code.replace(/^Key/, '');
  return label.length === 1 ? label.toUpperCase() : label;
}

/** Ce qui est écrit sur la touche d'une action, sur le clavier, la manette ou l'écran de ce joueur. */
export function useKeyLabels(): Record<Action, string> {
  const bindings = useSettings((state) => state.bindings);
  const layout = useLayout((state) => state.labels);
  const device = useDevice((state) => state.device);
  const label = (id: Action): string => {
    const special = device === 'gamepad' ? PAD_BINDINGS[id]?.label : device === 'touch' ? TOUCH_LABELS[id] : undefined;
    return special ?? labelOf(bindings[id], layout);
  };
  return Object.fromEntries(ACTIONS.map(({ id }) => [id, label(id)])) as Record<Action, string>;
}
