import type { ReactNode } from 'react';
import { useKeyLabels } from '../game/settings';
import type { Action } from '../game/settings';
import { useDevice } from '../input/gamepad';

interface KeyProps {
  /** Action reconfigurable, ou texte fixe pour ce qui ne l'est pas. */
  action?: Action;
  label?: string;
  isMain?: boolean;
  isDanger?: boolean;
  children: ReactNode;
}

/** Une touche et ce qu'elle fait. */
export function Key({ action, label, isMain, isDanger, children }: KeyProps) {
  const labels = useKeyLabels();
  return (
    <span className="key" data-main={isMain} data-danger={isDanger}>
      <kbd>{action ? labels[action] : label}</kbd>
      {children}
    </span>
  );
}

/** Les quatre directions en un seul bloc : ZQSD chez nous, WASD ailleurs, un stick à la manette. */
export function useMoveLabel(): string {
  const { forward, left, back, right } = useKeyLabels();
  const device = useDevice((state) => state.device);
  if (device === 'gamepad') return 'Stick G';
  if (device === 'touch') return 'Pouce gauche';
  return [forward, left, back, right].join(forward.length + left.length + back.length + right.length > 4 ? ' ' : '');
}
