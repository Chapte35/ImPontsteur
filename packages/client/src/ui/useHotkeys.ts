import { JOBS, SABOTAGES } from '@pont/shared';
import type { ClientMessage } from '@pont/shared';
import { useEffect } from 'react';
import { send } from '../game/connection';
import { useSettings } from '../game/settings';
import { useGameStore } from '../game/store';
import { TAP_ACTIONS } from './actions';

const LOBBY_KEYS: Record<string, ClientMessage> = {
  KeyB: { type: 'addBot' },
  KeyN: { type: 'removeBot' },
  KeyP: { type: 'nextBlueprint' },
  KeyJ: { type: 'nextBiome' },
  KeyL: { type: 'nextSize' },
  KeyI: { type: 'nextPracticeRole' },
};

/** Touches hors déplacement : prêt, caméra, son, et la rangée de chiffres (achats ou vote). */
export function useHotkeys(): void {
  const phase = useGameStore((state) => state.game.phase);

  // Vote et bilan se jouent aussi à la souris : on la rend.
  useEffect(() => {
    if ((phase === 'vote' || phase === 'result') && document.pointerLockElement) document.exitPointerLock();
  }, [phase]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.repeat) return;
      const { game, me, menu } = useGameStore.getState();
      if (menu) return;
      const { bindings } = useSettings.getState();
      const digit = /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1];
      const lobbyMessage = game.phase === 'lobby' ? LOBBY_KEYS[event.code] : undefined;
      if (lobbyMessage) send(lobbyMessage);
      else if (digit !== undefined && game.phase === 'lobby') {
        const job = JOBS[Number(digit) - 1];
        if (job) send({ type: 'job', job: job.id });
      } else if (event.code === bindings.ready) TAP_ACTIONS.ready?.();
      else if (event.code === bindings.view) TAP_ACTIONS.view?.();
      else if (event.code === bindings.mute) TAP_ACTIONS.mute?.();
      else if (digit !== undefined && game.phase === 'build' && me.role === 'impostor') {
        // La touche 0 suit le 9, comme sur le clavier.
        const spec = SABOTAGES[(Number(digit) + 9) % 10];
        if (spec) send({ type: 'buy', sabotage: spec.id });
      } else if (digit !== undefined && game.phase === 'vote') {
        const suspects = game.people.filter((person) => !person.npc);
        if (digit === '0') send({ type: 'vote', targetId: null });
        else if (suspects[Number(digit) - 1]) send({ type: 'vote', targetId: suspects[Number(digit) - 1]?.id ?? null });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);
}
