import { useEffect } from 'react';
import { useGameStore } from '../game/store';
import type { Action } from '../game/settings';
import { PAD, PAD_BINDINGS, activePad, isPressed, readStick, setDevice } from '../input/gamepad';
import { TAP_ACTIONS, openMenu } from './actions';

/** Du plus prioritaire au moins : une fenêtre ouverte capte tout. */
const CONTAINERS = ['.dialog', '.panel', '.lobby', '.role-card[data-impostor]', '.join form'];
const FOCUSABLE = 'button:not(:disabled), input:not(:disabled)';
const REPEAT_DELAY_MS = 380;
const REPEAT_EVERY_MS = 110;
const SCROLL_SPEED = 14;

const container = (): HTMLElement | null =>
  CONTAINERS.map((selector) => document.querySelector<HTMLElement>(selector)).find((element) => element !== null) ?? null;

function moveFocus(step: 1 | -1): void {
  const items = [...(container()?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
  if (items.length === 0) return;
  const index = items.indexOf(document.activeElement as HTMLElement);
  const next = index === -1 ? (step === 1 ? 0 : items.length - 1) : (index + step + items.length) % items.length;
  items[next]?.focus();
  items[next]?.scrollIntoView({ block: 'nearest' });
}

/** Un curseur se règle avec gauche et droite ; partout ailleurs, on change d'élément. */
function moveSideways(step: 1 | -1): void {
  const { activeElement } = document;
  if (!(activeElement instanceof HTMLInputElement) || activeElement.type !== 'range') {
    moveFocus(step);
    return;
  }
  if (step === 1) activeElement.stepUp();
  else activeElement.stepDown();
  activeElement.dispatchEvent(new Event('input', { bubbles: true }));
}

function validate(): void {
  const { activeElement } = document;
  if (activeElement instanceof HTMLElement && container()?.contains(activeElement)) activeElement.click();
}

function goBack(): void {
  if (useGameStore.getState().menu) openMenu(null);
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

/** Croix pour naviguer dans les menus, A pour valider, B pour revenir, et les actions à un appui. */
export function useGamepadMenus(): void {
  useEffect(() => {
    const heldSince = new Map<number, number>();
    const repeatedAt = new Map<number, number>();
    let frame = 0;

    /** Vrai à l'appui, puis à intervalles réguliers si `repeats`. */
    const fires = (pad: Gamepad, button: number, now: number, repeats = false): boolean => {
      if (!isPressed(pad, button)) {
        heldSince.delete(button);
        return false;
      }
      const since = heldSince.get(button);
      if (since === undefined) {
        heldSince.set(button, now);
        repeatedAt.set(button, now);
        return true;
      }
      if (!repeats || now - since < REPEAT_DELAY_MS || now - (repeatedAt.get(button) ?? 0) < REPEAT_EVERY_MS) return false;
      repeatedAt.set(button, now);
      return true;
    };

    const update = (now: number): void => {
      frame = requestAnimationFrame(update);
      const pad = activePad();
      if (!pad) return;
      const look = readStick(pad, 2);
      const isUsed = pad.buttons.some((button) => button.pressed) || Math.hypot(look.x, look.y) > 0 || Math.hypot(...Object.values(readStick(pad, 0))) > 0;
      if (isUsed) setDevice('gamepad');
      if (fires(pad, PAD.down, now, true)) moveFocus(1);
      if (fires(pad, PAD.up, now, true)) moveFocus(-1);
      if (fires(pad, PAD.right, now, true)) moveSideways(1);
      if (fires(pad, PAD.left, now, true)) moveSideways(-1);
      if (fires(pad, PAD.a, now)) validate();
      if (fires(pad, PAD.b, now)) goBack();
      const { connection, menu } = useGameStore.getState();
      for (const [action, run] of Object.entries(TAP_ACTIONS) as Array<[Action, () => void]>) {
        const binding = PAD_BINDINGS[action];
        const isMenuKey = action === 'help' || action === 'settings';
        if (!binding || !fires(pad, binding.button, now)) continue;
        if (isMenuKey || (connection === 'playing' && !menu)) run();
      }
      if (menu) document.querySelector('.dialog-body')?.scrollBy(0, look.y * SCROLL_SPEED);
    };
    frame = requestAnimationFrame(update);

    const backToKeyboard = (): void => setDevice('keyboard');
    window.addEventListener('keydown', backToKeyboard);
    window.addEventListener('mousedown', backToKeyboard);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', backToKeyboard);
      window.removeEventListener('mousedown', backToKeyboard);
    };
  }, []);
}
