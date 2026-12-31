import { SABOTAGES } from '@pont/shared';
import { send } from '../game/connection';
import { useState } from 'react';
import { useGameStore } from '../game/store';
import { useIsTouch } from './useTouchScreen';

const GOALS = [
  { goal: 'break', title: 'Faire tomber le pont' },
  { goal: 'stall', title: 'Faire perdre du temps' },
] as const;

/** Carte de rôle. Pour l'imposteur, elle contient aussi la caisse noire. */
export function SabotageShop() {
  const me = useGameStore((state) => state.me);
  const isStrict = useGameStore((state) => state.game.settings.rule === 'every');
  const isTouch = useIsTouch();
  const [isOpen, setIsOpen] = useState(false);
  if (me.role === null) return null;
  if (isTouch && !isOpen) {
    const isImpostor = me.role === 'impostor';
    return (
      <button type="button" className="drawer-button" data-impostor={isImpostor || undefined} onClick={() => setIsOpen(true)}>
        {isImpostor ? `Coups bas ${me.money} 💰` : 'Ouvrier honnête'}
      </button>
    );
  }
  const close = isTouch && (
    <button type="button" className="drawer-close" onClick={() => setIsOpen(false)}>
      Fermer
    </button>
  );
  if (me.role === 'builder') {
    return (
      <aside className="role-card">
        {close}
        <h2>Ouvrier honnête</h2>
        <p>{isStrict ? 'Deux convois à l’eau et c’est fini. Et le dernier doit passer.' : 'Fais passer le dernier convoi.'} Quelqu’un ici n’en a pas envie.</p>
      </aside>
    );
  }
  return (
    <aside className="role-card" data-impostor>
      {close}
      <h2>
        Imposteur <b>{me.money} 💰</b>
      </h2>
      {me.accomplices.length > 0 && <p>Complice : {me.accomplices.join(', ')}</p>}
      <p>{isStrict ? 'Coule le dernier convoi, ou deux dans la partie.' : 'Coule le dernier convoi.'} Un vrai travail rapporte 1 💰.</p>
      {GOALS.map(({ goal, title }) => (
        <section key={goal}>
          <h3>{title}</h3>
          <ol>
            {SABOTAGES.map((spec, i) =>
              spec.goal === goal ? (
                <li key={spec.id}>
                  <button
                    type="button"
                    data-affordable={me.money >= spec.cost}
                    data-selected={me.tool === spec.id}
                    onClick={() => {
                      send({ type: 'buy', sabotage: spec.id });
                      // On rend l'écran : le coup se pose sur le pont, pas dans le menu.
                      if (me.money >= spec.cost) setIsOpen(false);
                    }}
                  >
                    <kbd>{(i + 1) % 10}</kbd>
                    <span>
                      <strong>{spec.name}</strong>
                      {spec.description}
                    </span>
                    <b>{spec.cost}</b>
                  </button>
                </li>
              ) : null,
            )}
          </ol>
        </section>
      ))}
    </aside>
  );
}
