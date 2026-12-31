import { create } from 'zustand';
import { isPhone } from '../game/quality';
import type { Action } from '../game/settings';

/** Disposition standard des navigateurs : Xbox, PlayStation et Switch Pro y sont ramenées. */
export const PAD = {
  a: 0,
  b: 1,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

/** Bouton et étiquette de chaque action. Ce qui n'y est pas se fait au clavier ou dans les menus. */
export const PAD_BINDINGS: Partial<Record<Action, { button: number; label: string }>> = {
  jump: { button: 0, label: 'A' },
  drop: { button: 1, label: 'B' },
  use: { button: 2, label: 'X' },
  ability: { button: 3, label: 'Y' },
  sabotage: { button: 4, label: 'LB' },
  inspect: { button: 5, label: 'RB' },
  view: { button: 6, label: 'LT' },
  photo: { button: 7, label: 'RT' },
  help: { button: 8, label: 'Select' },
  ready: { button: 9, label: 'Start' },
  emote: { button: 10, label: 'L3' },
  settings: { button: 11, label: 'R3' },
};

const STICK_DEAD_ZONE = 0.18;

export type Device = 'keyboard' | 'gamepad' | 'touch';

/** Dernier périphérique touché : c'est lui qui décide des touches affichées. */
export const useDevice = create<{ device: Device }>(() => ({ device: isPhone() ? 'touch' : 'keyboard' }));

export function setDevice(device: Device): void {
  if (useDevice.getState().device === device) return;
  useDevice.setState({ device });
  document.body.dataset.device = device;
}

export const activePad = (): Gamepad | null => navigator.getGamepads().find((pad) => pad?.connected) ?? null;

export const isPressed = (pad: Gamepad, button: number): boolean => pad.buttons[button]?.pressed ?? false;

/** Position d'un stick, zone morte retirée et réponse adoucie près du centre. */
export function readStick(pad: Gamepad, axis: 0 | 2): { x: number; y: number } {
  const [x = 0, y = 0] = pad.axes.slice(axis, axis + 2);
  const tilt = Math.hypot(x, y);
  if (tilt < STICK_DEAD_ZONE) return { x: 0, y: 0 };
  const strength = Math.min(1, (tilt - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE));
  return { x: (x / tilt) * strength, y: (y / tilt) * strength };
}

/** Un menu a le focus de la manette : A valide au lieu de sauter. */
export const isPadInMenu = (): boolean =>
  useDevice.getState().device === 'gamepad' && document.activeElement instanceof HTMLElement && document.activeElement !== document.body;

export function rumble(strength: number): void {
  const { device } = useDevice.getState();
  const magnitude = Math.min(1, strength);
  if (device === 'touch') navigator.vibrate?.(Math.round(magnitude * 90));
  if (device !== 'gamepad') return;
  void activePad()
    ?.vibrationActuator?.playEffect('dual-rumble', { duration: 120 + magnitude * 320, strongMagnitude: magnitude, weakMagnitude: magnitude * 0.6 })
    .catch(() => undefined);
}
