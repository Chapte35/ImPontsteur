import { useEffect } from 'react';
import { useGameStore } from '../game/store';
import { setDevice, useDevice } from '../input/gamepad';

const SWITCH_DELAY_MS = 60;

export const useIsTouch = (): boolean => useDevice((state) => state.device === 'touch');

/** Passe en commandes tactiles dès qu'un doigt touche l'écran, et empêche le téléphone de s'endormir en jeu. */
export function useTouchScreen(): void {
  const isPlaying = useGameStore((state) => state.connection === 'playing');

  useEffect(() => {
    document.body.dataset.device = useDevice.getState().device;
    // On attend que le clic soit passé : changer d'interface entre l'appui et le relâchement déplacerait le bouton visé.
    const handlePointer = ({ pointerType }: PointerEvent): void => {
      const device = pointerType === 'touch' ? 'touch' : pointerType === 'mouse' ? 'keyboard' : null;
      if (device) setTimeout(() => setDevice(device), SWITCH_DELAY_MS);
    };
    // Un appui long ouvre sinon le menu « enregistrer l'image » en plein boulonnage.
    const blockMenu = (event: Event): void => {
      if (useDevice.getState().device === 'touch') event.preventDefault();
    };
    window.addEventListener('pointerup', handlePointer, { capture: true });
    window.addEventListener('contextmenu', blockMenu);
    return () => {
      window.removeEventListener('pointerup', handlePointer, { capture: true });
      window.removeEventListener('contextmenu', blockMenu);
    };
  }, []);

  useEffect(() => {
    if (!isPlaying || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let isOver = false;
    const request = async (): Promise<void> => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (isOver) await lock.release();
      } catch {
        // Batterie faible ou connexion non sécurisée : l'écran s'éteindra, on s'en remettra.
      }
    };
    const handleVisibility = (): void => void request();
    void request();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      isOver = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      void lock?.release();
    };
  }, [isPlaying]);
}

interface LockableOrientation {
  lock?: (orientation: 'landscape') => Promise<void>;
}

/** Plein écran et paysage. Doit partir d'un appui ; les iPhone refusent, et le jeu s'en passe. */
export async function goFullscreen(): Promise<void> {
  if (useDevice.getState().device !== 'touch' || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as LockableOrientation).lock?.('landscape');
  } catch {
    // Pas pris en charge : on joue dans le navigateur, avec un message si l'écran est en portrait.
  }
}
