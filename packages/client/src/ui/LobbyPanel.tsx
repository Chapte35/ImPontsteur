import { BLUEPRINTS, BRIDGE_SIZES, JOBS, MATCH, MATCH_OPTIONS, getBiome } from '@pont/shared';
import { useState } from 'react';
import { openMenu } from './actions';
import { PickRate } from './PickRate';
import { send } from '../game/connection';
import { useKeyLabels } from '../game/settings';
import { useGameStore } from '../game/store';
import { useIsTouch } from './useTouchScreen';

/** Au camp : résumé de la partie et choix du métier. Le reste est dans le menu de partie. */
export function LobbyPanel() {
  const { people, jobStats, blueprint: blueprintId, biome: biomeId, size, settings } = useGameStore((state) => state.game);
  const { ability, match: matchKey, career: careerKey } = useKeyLabels();
  const mode = MATCH_OPTIONS.mode.choices.find(({ id }) => id === settings.mode);
  const playerId = useGameStore((state) => state.playerId);
  const me = people.find((person) => person.id === playerId);
  const blueprint = BLUEPRINTS.find((item) => item.id === blueprintId);
  const bots = people.filter((person) => person.bot).length;
  const humans = people.filter((person) => !person.npc && !person.bot).length;
  const total = bots + humans;
  // Sur un petit écran, le panneau cacherait le camp : il s'ouvre à la demande.
  const isTouch = useIsTouch();
  const [isOpen, setIsOpen] = useState(false);
  if (isTouch && !isOpen) {
    return (
      <button type="button" className="drawer-button" onClick={() => setIsOpen(true)}>
        Métier et partie
      </button>
    );
  }
  return (
    <aside className="lobby">
      {isTouch && (
        <button type="button" className="drawer-close" onClick={() => setIsOpen(false)}>
          Fermer
        </button>
      )}
      <h2>La partie</h2>
      <p className="summary">
        <strong>{mode?.name}</strong>
        {blueprint?.name}, {getBiome(biomeId).name.toLowerCase()}, {BRIDGE_SIZES[size].spans} travées, {bots} bot{bots > 1 ? 's' : ''}
      </p>
      <div className="lobby-buttons">
        <button type="button" className="primary" onClick={() => openMenu('match')}>
          Régler la partie {!isTouch && <kbd>{matchKey}</kbd>}
        </button>
        <button type="button" onClick={() => openMenu('career')}>
          Mon CV {!isTouch && <kbd>{careerKey}</kbd>}
        </button>
      </div>
      {total < MATCH.minPlayersForImpostor && (
        <p>
          Encore {MATCH.minPlayersForImpostor - total} pour avoir un imposteur. {!isTouch && 'B ajoute un bot, N en retire un.'}
        </p>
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
                      Pouvoir{!isTouch && ` (${ability})`}, {job.ability.name} : {job.ability.description}
                    </em>
                  </>
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </aside>
  );
}
