import { useSettings } from '../game/settings';
import type { Action } from '../game/settings';
import { useDevice } from './gamepad';
import type { Controls, InputSource } from './InputSource';

const MOUSE_SENSITIVITY = 0.0025;
/** Un appui très bref doit survivre jusqu'au prochain envoi au serveur. */
const MIN_PRESS_MS = 90;

/** Clavier et souris, selon les touches choisies dans les réglages. Les flèches marchent toujours. */
export class KeyboardMouseSource implements InputSource {
  private readonly pressed = new Set<string>();
  private readonly pressedAt = new Map<string, number>();
  private lookYaw = 0;
  private lookPitch = 0;

  attach(element: HTMLElement): () => void {
    const controller = new AbortController();
    const { signal } = controller;
    window.addEventListener(
      'keydown',
      (event) => {
        if (!event.repeat) this.pressedAt.set(event.code, performance.now());
        this.pressed.add(event.code);
        if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement)) event.preventDefault();
      },
      { signal },
    );
    window.addEventListener(
      'keyup',
      ({ code }) => {
        const heldFor = performance.now() - (this.pressedAt.get(code) ?? 0);
        setTimeout(() => this.pressed.delete(code), Math.max(0, MIN_PRESS_MS - heldFor));
      },
      { signal },
    );
    // Sans ça, un Alt+Tab laisse le personnage courir tout seul vers le ravin.
    window.addEventListener('blur', () => this.pressed.clear(), { signal });
    element.addEventListener(
      'click',
      () => {
        if (useDevice.getState().device === 'touch') return;
        // Le navigateur refuse la capture juste après Échap : le clic suivant passera.
        void Promise.resolve(element.requestPointerLock()).catch(() => undefined);
      },
      { signal },
    );
    document.addEventListener(
      'mousemove',
      (event) => {
        if (document.pointerLockElement !== element) return;
        const { sensitivity, isLookInverted } = useSettings.getState();
        this.lookYaw -= event.movementX * MOUSE_SENSITIVITY * sensitivity;
        this.lookPitch += event.movementY * MOUSE_SENSITIVITY * sensitivity * (isLookInverted ? -1 : 1);
      },
      { signal },
    );
    return () => {
      controller.abort();
      this.pressed.clear();
    };
  }

  read(): Controls {
    const { bindings } = useSettings.getState();
    const isDown = (action: Action): boolean => this.pressed.has(bindings[action]);
    const axis = (positive: Action, negative: Action, positiveArrow: string, negativeArrow: string): number =>
      Number(isDown(positive) || this.pressed.has(positiveArrow)) - Number(isDown(negative) || this.pressed.has(negativeArrow));
    const controls: Controls = {
      strafe: axis('right', 'left', 'ArrowRight', 'ArrowLeft'),
      forward: axis('forward', 'back', 'ArrowUp', 'ArrowDown'),
      jump: isDown('jump'),
      use: isDown('use'),
      inspect: isDown('inspect'),
      sabotage: isDown('sabotage'),
      drop: isDown('drop'),
      ability: isDown('ability'),
      emote: isDown('emote'),
      lookYaw: this.lookYaw,
      lookPitch: this.lookPitch,
    };
    this.lookYaw = 0;
    this.lookPitch = 0;
    return controls;
  }
}
