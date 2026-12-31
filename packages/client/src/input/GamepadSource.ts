import { useSettings } from '../game/settings';
import type { Action } from '../game/settings';
import { PAD_BINDINGS, activePad, isPadInMenu, isPressed, readStick } from './gamepad';
import type { Controls, InputSource } from './InputSource';

/** Rotation à fond de stick, en radians par seconde. */
const LOOK_SPEED = { yaw: 3.4, pitch: 2.2 };
const MAX_FRAME_SECONDS = 0.1;

/** Manette : stick gauche pour marcher, stick droit pour regarder. */
export class GamepadSource implements InputSource {
  private lastRead = 0;

  attach(): () => void {
    this.lastRead = performance.now();
    return () => undefined;
  }

  read(): Controls {
    const now = performance.now();
    const seconds = Math.min(MAX_FRAME_SECONDS, (now - this.lastRead) / 1000);
    this.lastRead = now;
    const pad = activePad();
    const { sensitivity, isLookInverted } = useSettings.getState();
    const inMenu = isPadInMenu();
    const isDown = (action: Action): boolean => {
      const binding = PAD_BINDINGS[action];
      return pad !== null && binding !== undefined && isPressed(pad, binding.button);
    };
    const move = pad ? readStick(pad, 0) : { x: 0, y: 0 };
    const look = pad ? readStick(pad, 2) : { x: 0, y: 0 };
    return {
      strafe: move.x,
      forward: -move.y,
      jump: isDown('jump') && !inMenu,
      use: isDown('use'),
      inspect: isDown('inspect'),
      sabotage: isDown('sabotage'),
      drop: isDown('drop') && !inMenu,
      ability: isDown('ability'),
      emote: isDown('emote'),
      lookYaw: -look.x * LOOK_SPEED.yaw * sensitivity * seconds,
      lookPitch: look.y * LOOK_SPEED.pitch * sensitivity * seconds * (isLookInverted ? -1 : 1),
    };
  }
}
