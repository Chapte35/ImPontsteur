import { useGameStore } from '../game/store';
import { useIsTouch } from './useTouchScreen';

/** Ce qui empêche de jouer : une coupure, ou un téléphone tenu dans le mauvais sens. */
export function Interruptions() {
  const isResuming = useGameStore((state) => state.connection === 'resuming');
  const isTouch = useIsTouch();
  if (isResuming) {
    return (
      <div className="interruption" role="alert">
        <h2>Connexion perdue</h2>
        <p>On te garde ta place une minute. Ça réessaie tout seul.</p>
      </div>
    );
  }
  return isTouch ? (
    <div className="interruption portrait-only">
      <h2>Tourne ton téléphone</h2>
      <p>Un pont, c’est plus large que haut.</p>
    </div>
  ) : null;
}
