import { useSettings } from '../game/settings';
import type { Controls, InputSource } from './InputSource';
import { touch } from './touch';

/** Radians par pixel. Un demi-écran de téléphone fait presque un demi-tour. */
const LOOK_SENSITIVITY = 0.0062;

/** Écran tactile : lit ce que les boutons de `TouchControls` ont noté. */
export class TouchSource implements InputSource {
  attach(): () => void {
    const reset = (): void => touch.reset();
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', reset);
      reset();
    };
  }

  read(): Controls {
    const { sensitivity, isLookInverted } = useSettings.getState();
    const look = touch.takeLook();
    return {
      ...touch.direction,
      jump: touch.isHeld('jump'),
      use: touch.isHeld('use'),
      inspect: touch.isHeld('inspect'),
      sabotage: touch.isHeld('sabotage'),
      drop: touch.isHeld('drop'),
      ability: touch.isHeld('ability'),
      emote: touch.isHeld('emote'),
      lookYaw: -look.x * LOOK_SENSITIVITY * sensitivity,
      lookPitch: look.y * LOOK_SENSITIVITY * sensitivity * (isLookInverted ? -1 : 1),
    };
  }
}
