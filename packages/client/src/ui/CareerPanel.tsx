import { CAREER_STATS, CAREER_STAT_IDS, HEADWEAR, isUnlocked, titleOf } from '@pont/shared';
import { send } from '../game/connection';
import { useGameStore } from '../game/store';

/** CV de l'ouvrier : ses exploits, ses hontes, et les chapeaux qui vont avec. */
export function CareerPanel() {
  const career = useGameStore((state) => state.career);
  if (!career) return null;
  const { stats, hat } = career;
  const lines = CAREER_STAT_IDS.filter((id) => stats[id] > 0);
  return (
    <div className="dialog-body career">
      <p className="lead">
        Poste actuel : <strong>{titleOf(stats)}</strong>
      </p>
      <h3>Chapeaux</h3>
      <ul className="hats">
        {HEADWEAR.map((spec) => {
          const isOwned = isUnlocked(spec, stats);
          const { unlock } = spec;
          return (
            <li key={spec.id}>
              <button type="button" aria-pressed={hat === spec.id} disabled={!isOwned} onClick={() => send({ type: 'hat', hat: spec.id })}>
                <img src={`/hats/${spec.id}.png`} alt="" width={160} height={160} loading="lazy" />
                <strong>{spec.name}</strong>
                {unlock && !isOwned && (
                  <small>
                    {unlock.text} ({stats[unlock.stat]}/{unlock.goal})
                  </small>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <h3>Expérience professionnelle</h3>
      {lines.length === 0 ? (
        <p>Aucune. C’est embêtant, il en faut pour en avoir. Finis une partie et on en reparle.</p>
      ) : (
        <dl className="career-stats">
          {lines.map((id) => (
            <div key={id}>
              <dt>{CAREER_STATS[id]}</dt>
              <dd>{stats[id]}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="footnote">Ce CV est lié à ce navigateur. Sur ton téléphone, tu en auras un autre, et le droit de mentir dessus aussi.</p>
    </div>
  );
}
