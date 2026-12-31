import { send } from '../game/connection';
import { useGameStore } from '../game/store';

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
      <h3>Tout ce qu’on vous a caché</h3>
      <ol className="log">
        {result.log.map((entry, i) => (
          <li key={i} data-kind={entry.kind}>
            <b>J{entry.day}</b>
            {entry.text}
          </li>
        ))}
      </ol>
      <button type="button" className="primary" onClick={() => send({ type: 'ready' })}>
        Rejouer
      </button>
    </section>
  );
}
