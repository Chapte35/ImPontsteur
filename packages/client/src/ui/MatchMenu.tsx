import { BIOMES, BLUEPRINTS, BRIDGE_SIZES, MATCH, MATCH_OPTIONS, NETWORK } from '@pont/shared';
import type { MatchOption, SetupSetting } from '@pont/shared';
import type { ReactNode } from 'react';
import { send } from '../game/connection';
import { useGameStore } from '../game/store';
import { THEMES } from '../scene/theme';

const choose = (setting: SetupSetting, choice: string): void => send({ type: 'setup', setting, choice });

const SIZES = [
  { id: 'auto', name: 'Automatique' },
  ...Object.entries(BRIDGE_SIZES).map(([id, { name, spans }]) => ({ id, name: `${name[0]?.toUpperCase()}${name.slice(1)}, ${spans} travées` })),
];
const PRACTICE = [
  { id: 'random', name: 'Au hasard' },
  { id: 'impostor', name: 'Imposteur' },
  { id: 'builder', name: 'Honnête' },
];
const RULES: readonly MatchOption[] = ['rule', 'dayLength', 'impostors', 'wallet'];

/** Tout ce qui se règle avant une partie, sur un seul écran. Ce qui est choisi reste choisi d'une partie à l'autre. */
export function MatchMenu() {
  const { phase, people, settings, blueprint, biome, blueprintChoice, biomeChoice, size, sizeChoice, practiceRole } = useGameStore((state) => state.game);
  const bots = people.filter((person) => person.bot).length;
  const humans = people.filter((person) => !person.npc && !person.bot).length;
  if (phase !== 'lobby') {
    return (
      <div className="dialog-body">
        <p className="lead">La partie est lancée. On rediscutera du planning au retour au camp.</p>
      </div>
    );
  }
  return (
    <div className="dialog-body match-menu">
      <section>
        <h3>Mode de jeu</h3>
        <div className="mode-cards" role="group" aria-label="Mode de jeu">
          {MATCH_OPTIONS.mode.choices.map(({ id, name, detail }) => (
            <button key={id} type="button" data-mode={id} aria-pressed={settings.mode === id} onClick={() => choose('mode', id)}>
              <strong>{name}</strong>
              {detail}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3>Équipe</h3>
        <div className="crew-row">
          <button type="button" aria-label="Retirer un bot" disabled={bots === 0} onClick={() => send({ type: 'removeBot' })}>
            −
          </button>
          <span>
            <strong>
              {bots} bot{bots > 1 ? 's' : ''}
            </strong>
            {humans} humain{humans > 1 ? 's' : ''}
            {bots + humans < MATCH.minPlayersForImpostor && `, encore ${MATCH.minPlayersForImpostor - bots - humans} pour avoir un imposteur`}
          </span>
          <button type="button" aria-label="Ajouter un bot" disabled={bots + humans >= NETWORK.maxPlayers} onClick={() => send({ type: 'addBot' })}>
            +
          </button>
        </div>
        {humans === 1 && bots > 0 && <Segments label="Ton camp, seul avec des bots" setting="practiceRole" value={practiceRole} choices={PRACTICE} />}
      </section>

      <section>
        <h3>Pont</h3>
        <div className="picture-grid" role="group" aria-label="Pont">
          <RandomCard setting="blueprint" isChosen={blueprintChoice === 'random'} current={BLUEPRINTS.find(({ id }) => id === blueprint)?.name} />
          {BLUEPRINTS.map(({ id, name, tagline }) => (
            <button key={id} type="button" aria-pressed={blueprintChoice === id} onClick={() => choose('blueprint', id)}>
              <img src={`/help/${id}.jpg`} alt="" width={480} height={270} loading="lazy" />
              <strong>{name}</strong>
              <small>{tagline}</small>
            </button>
          ))}
        </div>
        <Segments
          label={sizeChoice === 'auto' ? `Longueur : ${BRIDGE_SIZES[size].spans} travées pour ${bots + humans}` : 'Longueur'}
          setting="size"
          value={sizeChoice}
          choices={SIZES}
        />
      </section>

      <section>
        <h3>Paysage</h3>
        <div className="biome-grid" role="group" aria-label="Paysage">
          <RandomCard setting="biome" isChosen={biomeChoice === 'random'} current={BIOMES.find(({ id }) => id === biome)?.name} />
          {BIOMES.map(({ id, name }) => (
            <button key={id} type="button" aria-pressed={biomeChoice === id} onClick={() => choose('biome', id)}>
              <i style={{ background: `linear-gradient(${THEMES[id].zenith}, ${THEMES[id].horizon} 55%, ${THEMES[id].ground.grass} 55%)` }} />
              <strong>{name}</strong>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3>Règles</h3>
        {RULES.map((option) => {
          const { label, choices } = MATCH_OPTIONS[option];
          return <Segments key={option} label={label} setting={option} value={settings[option]} choices={choices} />;
        })}
      </section>
    </div>
  );
}

function RandomCard({ setting, isChosen, current }: { setting: 'blueprint' | 'biome'; isChosen: boolean; current: string | undefined }) {
  return (
    <button type="button" className="random" aria-pressed={isChosen} onClick={() => choose(setting, 'random')}>
      <i aria-hidden>?</i>
      <strong>Au hasard</strong>
      {isChosen && <small>Tiré : {current}</small>}
    </button>
  );
}

interface SegmentsProps {
  label: ReactNode;
  setting: SetupSetting;
  value: string;
  choices: ReadonlyArray<{ id: string; name: string; detail?: string }>;
}

/** Un réglage, tous ses choix visibles d'un coup. */
function Segments({ label, setting, value, choices }: SegmentsProps) {
  const detail = choices.find(({ id }) => id === value)?.detail;
  return (
    <div className="segments">
      <span>
        <strong>{label}</strong>
        {detail && <small>{detail}</small>}
      </span>
      <div className="choices" role="group">
        {choices.map(({ id, name }) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => choose(setting, id)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
