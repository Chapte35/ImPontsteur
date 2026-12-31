import { MATCH } from '@pont/shared';
import { useState } from 'react';
import { send } from '../game/connection';
import { useGameStore } from '../game/store';

export function VotePanel() {
  const { people, voted, debrief, crossings } = useGameStore((state) => state.game);
  const playerId = useGameStore((state) => state.playerId);
  const [choice, setChoice] = useState<string | null | undefined>(undefined);
  const suspects = people.filter((person) => !person.npc);
  const success = crossings.at(-1) === true;

  const handleVote = (targetId: string | null): void => {
    setChoice(targetId);
    send({ type: 'vote', targetId });
  };

  return (
    <section className="panel">
      <h2 data-success={success}>{success ? 'Ça passe !' : 'Plouf.'}</h2>
      <p>{debrief}</p>
      {suspects.length < MATCH.minPlayersForImpostor ? (
        <p>Pas de vote à moins de {MATCH.minPlayersForImpostor} joueurs. La journée suivante arrive.</p>
      ) : (
        <>
          <h3>Qui met-on à pied demain ?</h3>
          <ul className="ballot">
            {suspects.map((person, i) => (
              <li key={person.id}>
                <button type="button" aria-pressed={choice === person.id} onClick={() => handleVote(person.id)}>
                  <kbd>{i + 1}</kbd>
                  <span className="helmet" style={{ background: person.color }} />
                  {person.name}
                  {person.id === playerId && ' (toi, courageux)'}
                  {person.bot && ' 🤖'}
                  {voted.includes(person.id) && <em>a voté</em>}
                </button>
              </li>
            ))}
            <li>
              <button type="button" aria-pressed={choice === null} onClick={() => handleVote(null)}>
                <kbd>0</kbd>
                Personne, on s’adore
              </button>
            </li>
          </ul>
        </>
      )}
    </section>
  );
}
