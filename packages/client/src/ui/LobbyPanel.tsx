import { BLUEPRINTS, BRIDGE_SIZES, JOBS, MATCH, NETWORK, getBiome } from '@pont/shared';
import type { PracticeRole } from '@pont/shared';
import { PickRate } from './PickRate';
import { send } from '../game/connection';
import { useKeyLabels } from '../game/settings';
import { useGameStore } from '../game/store';

const PRACTICE_LABELS: Record<PracticeRole, string> = {
  random: 'au hasard',
  impostor: 'je suis l’imposteur',
  builder: 'je suis honnête',
};

/** Préparation de la partie. Tout se fait aussi au clavier, la souris étant souvent capturée. */
export function LobbyPanel() {
  const { people, jobStats, blueprint: blueprintId, biome: biomeId, size, sizeChoice, practiceRole } = useGameStore((state) => state.game);
  const { ability } = useKeyLabels();
  const biome = getBiome(biomeId);
  const playerId = useGameStore((state) => state.playerId);
  const me = people.find((person) => person.id === playerId);
  const blueprint = BLUEPRINTS.find((item) => item.id === blueprintId);
  const bots = people.filter((person) => person.bot).length;
  const humans = people.filter((person) => !person.npc && !person.bot).length;
  const total = bots + humans;
  return (
    <aside className="lobby">
      <h2>Le chantier</h2>
      <button type="button" className="setting" onClick={() => send({ type: 'nextBlueprint' })}>
        <kbd>P</kbd>
        <span>
          <strong>{blueprint?.name}</strong>
          {blueprint?.tagline}
        </span>
      </button>
      <button type="button" className="setting" onClick={() => send({ type: 'nextBiome' })}>
        <kbd>J</kbd>
        <span>
          <strong>{biome.name}</strong>
          {biome.tagline}
        </span>
      </button>
      <button type="button" className="setting" onClick={() => send({ type: 'nextSize' })}>
        <kbd>L</kbd>
        <span>
          <strong>
            Pont {BRIDGE_SIZES[size].name}, {BRIDGE_SIZES[size].spans} travées
          </strong>
          {sizeChoice === 'auto' ? 'Suit le nombre de joueurs' : 'Longueur imposée'}
        </span>
      </button>
      <div className="setting">
        <button type="button" aria-label="Ajouter un bot" disabled={total >= NETWORK.maxPlayers} onClick={() => send({ type: 'addBot' })}>
          <kbd>B</kbd>
        </button>
        <button type="button" aria-label="Retirer un bot" disabled={bots === 0} onClick={() => send({ type: 'removeBot' })}>
          <kbd>N</kbd>
        </button>
        <span>
          <strong>
            {bots} bot{bots > 1 ? 's' : ''}
          </strong>
          B en ajoute un, N en retire un
        </span>
      </div>
      {humans === 1 && bots > 0 && (
        <button type="button" className="setting" onClick={() => send({ type: 'nextPracticeRole' })}>
          <kbd>I</kbd>
          <span>
            <strong>Mon camp : {PRACTICE_LABELS[practiceRole]}</strong>
            Seulement quand tu joues seul avec des bots
          </span>
        </button>
      )}
      <h2>Ton métier</h2>
      <ol className="jobs">
        {JOBS.map((job, i) => (
          <li key={job.id}>
            <button type="button" aria-pressed={me?.job === job.id} onClick={() => send({ type: 'job', job: job.id })}>
              <kbd>{i + 1}</kbd>
              <span>
                <strong>
                  {job.name}
                  <PickRate stats={jobStats} job={job.id} />
                </strong>
                {me?.job === job.id && (
                  <>
                    {job.passive}
                    <em>
                      Pouvoir ({ability}), {job.ability.name} : {job.ability.description}
                    </em>
                  </>
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {total < MATCH.minPlayersForImpostor && (
        <p>Encore {MATCH.minPlayersForImpostor - total} pour avoir un imposteur.</p>
      )}
    </aside>
  );
}
