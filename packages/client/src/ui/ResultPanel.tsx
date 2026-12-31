import { send } from '../game/connection';
import { useGameStore } from '../game/store';
import { openMenu } from './actions';

export function ResultPanel() {
  const result = useGameStore((state) => state.game.result);
  if (!result) return null;
  const success = result.winner === 'builders';
  return (
    <section className="panel result">
      <h2 data-success={success}>{success ? 'Les ouvriers gagnent' : result.impostors.length > 0 ? 'L’imposteur gagne' : 'Raté'}</h2>
      <p>{result.headline}</p>
      {result.impostors.length > 0 && (
        <p className="unmasked">
          C’était <strong>{result.impostors.join(' et ')}</strong>.
        </p>
      )}
      <ul className="awards">
        {result.awards.map((award) => (
          <li key={award.title}>
            <span>{award.title}</span>
            <strong>{award.name}</strong>
            <em>{award.detail}</em>
          </li>
        ))}
      </ul>
      {result.secrets.length > 0 && (
        <>
          <h3>Objectifs secrets</h3>
          <ul className="confessions">
            {result.secrets.map(({ name, day, text }) => (
              <li key={`${name}:${day}`}>
                <b>J{day}</b> <strong>{name}</strong> : {text.charAt(0).toLowerCase() + text.slice(1)}
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>Tout ce qu’on vous a caché</h3>
      <ol className="log">
        {result.log.map((entry, i) => (
          <li key={i} data-kind={entry.kind}>
            <b>J{entry.day}</b>
            {entry.text}
          </li>
        ))}
      </ol>
      <div className="lobby-buttons">
        <button type="button" className="primary" onClick={() => send({ type: 'ready' })}>
          Rejouer
        </button>
        <button type="button" onClick={() => openMenu('career')}>
          Voir mon CV
        </button>
      </div>
    </section>
  );
}
