import { send } from '../game/connection';
import { pressShutter } from '../game/shutter';
import { useGameStore } from '../game/store';
import type { Menu } from '../game/store';
import type { Action } from '../game/settings';

export function openMenu(menu: Menu | null): void {
  if (menu && document.pointerLockElement) document.exitPointerLock();
  useGameStore.setState({ menu });
}

const toggleMenu = (menu: Menu): void => openMenu(useGameStore.getState().menu === menu ? null : menu);

/** Actions à un seul appui, communes au clavier et à la manette. Le reste passe par l'intention du joueur. */
export const TAP_ACTIONS: Partial<Record<Action, () => void>> = {
  ready: () => send({ type: 'ready' }),
  view: () => useGameStore.setState((state) => ({ isCinematic: !state.isCinematic })),
  mute: () => useGameStore.setState((state) => ({ isMuted: !state.isMuted })),
  photo: () => {
    if (useGameStore.getState().me.canPhotograph) pressShutter();
  },
  match: () => {
    if (useGameStore.getState().game.phase === 'lobby') toggleMenu('match');
  },
  career: () => toggleMenu('career'),
  help: () => toggleMenu('help'),
  settings: () => toggleMenu('settings'),
};
