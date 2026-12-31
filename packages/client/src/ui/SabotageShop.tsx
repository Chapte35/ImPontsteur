import { SABOTAGES } from '@pont/shared';
import { send } from '../game/connection';
import { useGameStore } from '../game/store';

const GOALS = [
  { goal: 'break', title: 'Faire tomber le pont' },
  { goal: 'stall', title: 'Faire perdre du temps' },
] as const;

/** Carte de rôle. Pour l'imposteur, elle contient aussi la caisse noire. */
export function SabotageShop() {
  const me = useGameStore((state) => state.me);
  if (me.role === null) return null;
  if (me.role === 'builder') {
    return (
      <aside className="role-card">
        <h2>Ouvrier honnête</h2>
        <p>Fais passer le dernier convoi. Quelqu’un ici n’en a pas envie.</p>
      </aside>
    );
  }
  return (
    <aside className="role-card" data-impostor>
      <h2>
        Imposteur <b>{me.money} 💰</b>
      </h2>
      {me.accomplices.length > 0 && <p>Complice : {me.accomplices.join(', ')}</p>}
      <p>Coule le dernier convoi, ou empêche-les de finir à temps. Un vrai travail rapporte 1 💰.</p>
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
                    onClick={() => send({ type: 'buy', sabotage: spec.id })}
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
