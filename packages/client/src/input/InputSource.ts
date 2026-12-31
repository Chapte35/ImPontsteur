/** Commandes lues à chaque image, dans le repère de la caméra. */
export interface Controls {
  /** -1 (gauche) à 1 (droite). */
  strafe: number;
  /** -1 (recule) à 1 (avance). */
  forward: number;
  jump: boolean;
  use: boolean;
  inspect: boolean;
  sabotage: boolean;
  drop: boolean;
  ability: boolean;
  emote: boolean;
  /** Rotation de caméra demandée depuis la dernière lecture, en radians. */
  lookYaw: number;
  lookPitch: number;
}

/**
 * Le seul contrat entre un périphérique et le jeu. Pour le mobile : écrire une
 * TouchSource (joystick + boutons) et la fournir à la place de KeyboardMouseSource.
 */
export interface InputSource {
  attach(element: HTMLElement): () => void;
  read(): Controls;
}
