import { useSoundLevels } from './audio/useSoundLevels';
import { useGameStore } from './game/store';
import { Scene } from './scene/Scene';
import { Hud } from './ui/Hud';
import { JoinScreen } from './ui/JoinScreen';
import { Menus } from './ui/Menus';
import { Interruptions } from './ui/Interruptions';
import { TouchControls } from './ui/TouchControls';
import { useGamepadMenus } from './ui/useGamepadMenus';
import { useIsTouch, useTouchScreen } from './ui/useTouchScreen';

export function App() {
  useSoundLevels();
  useGamepadMenus();
  useTouchScreen();
  const isTouch = useIsTouch();
  const { drinks, highSeconds } = useGameStore((state) => state.me);
  const isPlaying = useGameStore((state) => state.connection === 'playing' || state.connection === 'resuming');
  return (
    <>
      {isPlaying ? (
        <>
          <div className="stage" data-high={highSeconds > 0} data-drunk={drinks > 2}>
            <Scene />
          </div>
          {isTouch && <TouchControls />}
          <Hud />
          <Interruptions />
        </>
      ) : (
        <JoinScreen />
      )}
      <Menus />
    </>
  );
}
