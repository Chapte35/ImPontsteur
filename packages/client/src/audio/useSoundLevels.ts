import { useEffect } from 'react';
import { useSettings } from '../game/settings';
import { useGameStore } from '../game/store';
import { sounds } from './sounds';

/** Applique les réglages de son, sourdine comprise, dès qu'ils changent. */
export function useSoundLevels(): void {
  const volume = useSettings((state) => state.volume);
  const ambience = useSettings((state) => state.ambience);
  const isMuted = useGameStore((state) => state.isMuted);
  useEffect(() => sounds.setLevels({ volume: isMuted ? 0 : volume, ambience }), [volume, ambience, isMuted]);
}
