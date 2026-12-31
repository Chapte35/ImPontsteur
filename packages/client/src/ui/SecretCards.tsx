import { SABOTAGES, getObjective, getPerk } from '@pont/shared';
import { useEffect } from 'react';
import { send } from '../game/connection';
import { useKeyLabels } from '../game/settings';
import { useGameStore } from '../game/store';
import { touch } from '../input/touch';
import { useIsTouch } from './useTouchScreen';

const STATUS = { active: '', done: 'Réussi', failed: 'Raté' } as const;

/** Ce que ce joueur est seul à savoir : son objectif, son coup de fil, son cadeau empoisonné. */
export function SecretCards() {
  const { objective, call, gift } = useGameStore((state) => state.me);
  const { sabotage } = useKeyLabels();
  const isTouch = useIsTouch();
  const spec = objective && getObjective(objective.id);
  const isBuilding = useGameStore((state) => state.game.phase === 'build');
  const present = isBuilding ? SABOTAGES.find(({ id }) => id === gift) : undefined;
  return (
    <>
      {objective && spec && (
        <section className="secret" data-status={objective.status}>
          <h2>
            Objectif secret {STATUS[objective.status] && <b>{STATUS[objective.status]}</b>}
            {objective.status === 'active' && spec.goal > 1 && (
              <b>
                {objective.progress}/{spec.goal}
              </b>
            )}
          </h2>
          <p>{spec.text}</p>
        </section>
      )}
      {call && (
        <section className="secret call">
          <h2>On t’a dit</h2>
          <p>{call.truth}</p>
          {call.lie && (
            <p>
              <b>Ou bien, mens :</b> {call.lie}
            </p>
          )}
        </section>
      )}
      {present && (
        <section className="secret gift">
          <h2>Coup bas offert</h2>
          <p>
            {present.name}. {!isTouch && <kbd>{sabotage}</kbd>}
          </p>
          {isTouch && (
            <button
              type="button"
              onClick={() => {
                touch.press('sabotage');
                touch.release('sabotage');
              }}
            >
              L’utiliser
            </button>
          )}
        </section>
      )}
    </>
  );
}

/** Une prime parmi trois. La souris étant capturée en jeu, les chiffres marchent aussi. */
export function PerkPicker() {
  const choices = useGameStore((state) => state.me.perkChoices);
  const isTouch = useIsTouch();
  useEffect(() => {
    if (choices.length === 0) return;
    const handleKey = (event: KeyboardEvent): void => {
      const perk = choices[Number(/^(?:Digit|Numpad)([1-3])$/.exec(event.code)?.[1]) - 1];
      if (!perk || useGameStore.getState().menu) return;
      // Avant la boutique et le vote, qui écoutent les mêmes touches.
      event.stopImmediatePropagation();
      send({ type: 'perk', perk });
    };
    window.addEventListener('keydown', handleKey, { capture: true });
    return () => window.removeEventListener('keydown', handleKey, { capture: true });
  }, [choices]);
  if (choices.length === 0) return null;
  return (
    <section className="perks">
      <h2>Objectif réussi : choisis ta prime</h2>
      <ul>
        {choices.map((id, i) => {
          const { name, description } = getPerk(id);
          return (
            <li key={id}>
              <button type="button" onClick={() => send({ type: 'perk', perk: id })}>
                {!isTouch && <kbd>{i + 1}</kbd>}
                <strong>{name}</strong>
                {description}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
