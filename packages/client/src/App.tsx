import { useSoundLevels } from './audio/useSoundLevels';
import { useGameStore } from './game/store';
import { Scene } from './scene/Scene';
import { Hud } from './ui/Hud';
import { JoinScreen } from './ui/JoinScreen';
import { Menus } from './ui/Menus';
import { useGamepadMenus } from './ui/useGamepadMenus';

export function App() {
  useSoundLevels();
  useGamepadMenus();
  const { drinks, highSeconds } = useGameStore((state) => state.me);
  const isPlaying = useGameStore((state) => state.connection === 'playing');
  return (
    <>
      {isPlaying ? (
        <>
          <div className="stage" data-high={highSeconds > 0} data-drunk={drinks > 2}>
            <Scene />
          </div>
          <Hud />
        </>
      ) : (
        <JoinScreen />
      )}
      <Menus />
    </>
  );
}
