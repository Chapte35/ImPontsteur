import type { Action } from '../game/settings';

/** Ce qu'on tient enfoncé avec un doigt. Le reste (prêt, menus…) passe par de vrais boutons. */
export type HeldAction = Extract<Action, 'jump' | 'use' | 'inspect' | 'sabotage' | 'drop' | 'ability' | 'emote'>;

/** Nom des boutons à l'écran, repris par le guide et les invites. */
export const TOUCH_LABELS: Partial<Record<Action, string>> = {
  jump: 'Sauter',
  use: 'bouton jaune',
  drop: 'Lâcher',
  inspect: 'Inspecter',
  ability: 'Pouvoir',
  emote: 'Fêter',
  sabotage: 'Saboter',
  ready: 'Prêt',
  view: 'Vue',
  photo: 'Photo',
  match: 'Partie',
  career: 'Mon CV',
  help: 'Guide',
  settings: 'Réglages',
};

/** Un appui très bref doit survivre jusqu'au prochain envoi au serveur. */
const MIN_PRESS_MS = 90;
/** Sous ce déplacement du pouce (part du rayon), le personnage ne bouge pas. */
const DEAD_ZONE = 0.16;
/** Au-delà, il court à fond : inutile de viser le bord du cercle. */
const FULL_SPEED = 0.8;

/** Position du pouce dans le cercle, de -1 à 1, ramenée à une direction et une vitesse. */
export function stickToMove(x: number, y: number): { strafe: number; forward: number } {
  const tilt = Math.hypot(x, y);
  if (tilt < DEAD_ZONE) return { strafe: 0, forward: 0 };
  const speed = Math.min(1, (tilt - DEAD_ZONE) / (FULL_SPEED - DEAD_ZONE));
  return { strafe: (x / tilt) * speed, forward: (-y / tilt) * speed };
}

/** Trait d'union entre les boutons affichés et la boucle de jeu. */
class TouchState {
  private readonly held = new Map<HeldAction, number>();
  private move = { strafe: 0, forward: 0 };
  private look = { x: 0, y: 0 };

  press(action: HeldAction): void {
    this.held.set(action, performance.now());
  }

  release(action: HeldAction): void {
    const pressedAt = this.held.get(action);
    if (pressedAt === undefined) return;
    const forget = (): void => {
      // Un nouvel appui entre-temps : il a sa propre vie.
      if (this.held.get(action) === pressedAt) this.held.delete(action);
    };
    const remaining = MIN_PRESS_MS - (performance.now() - pressedAt);
    if (remaining > 0) setTimeout(forget, remaining);
    else forget();
  }

  isHeld(action: HeldAction): boolean {
    return this.held.has(action);
  }

  steer(x: number, y: number): void {
    this.move = stickToMove(x, y);
  }

  turn(dx: number, dy: number): void {
    this.look.x += dx;
    this.look.y += dy;
  }

  get direction(): { strafe: number; forward: number } {
    return this.move;
  }

  /** Pixels parcourus depuis la dernière lecture. */
  takeLook(): { x: number; y: number } {
    const { look } = this;
    this.look = { x: 0, y: 0 };
    return look;
  }

  /** Appel entrant, notification, écran verrouillé : on lâche tout. */
  reset(): void {
    this.held.clear();
    this.move = { strafe: 0, forward: 0 };
    this.look = { x: 0, y: 0 };
  }
}

export const touch = new TouchState();
