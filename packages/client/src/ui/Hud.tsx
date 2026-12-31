import { FIXINGS, JOBS, MATCH, getVehicle } from '@pont/shared';
import type { PieceKind } from '@pont/shared';
import { useKeyLabels } from '../game/settings';
import { useGameStore } from '../game/store';
import { useDevice } from '../input/gamepad';
import { useLevel } from '../game/useLevel';
import { Key, useMoveLabel } from './Key';
import { LobbyPanel } from './LobbyPanel';
import { MenuButtons } from './Menus';
import { ResultPanel } from './ResultPanel';
import { SabotageShop } from './SabotageShop';
import { useHotkeys } from './useHotkeys';
import { VotePanel } from './VotePanel';

export function Hud() {
  useHotkeys();
  const phase = useGameStore((state) => state.game.phase);
  return (
    <div className="hud" data-phase={phase}>
      <TopBar />
      <Crew />
      {phase === 'lobby' && <LobbyPanel />}
      {phase === 'build' && <Checklist />}
      {(phase === 'build' || phase === 'test') && <AbilityCard />}
      {phase === 'build' && <SabotageShop />}
      <Messages />
      <SwimPanel />
      <ActionBar />
      {phase === 'vote' && <VotePanel />}
      {phase === 'result' && <ResultPanel />}
    </div>
  );
}

const formatTime = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function TopBar() {
  const { phase, day, crossings, convoys, isBoatComing } = useGameStore((state) => state.game);
  const timeLeft = useGameStore((state) => state.timeLeft);
  const convoy = convoys[day - 1];
  const vehicle = convoy && getVehicle(convoy);
  if (phase === 'lobby' || phase === 'result') return null;
  return (
    <header className="top-bar">
      <ol aria-label="Convois">
        {convoys.map((id, i) => {
          const crossed = crossings[i];
          const status = crossed === undefined ? (i === day - 1 ? 'current' : 'next') : crossed ? 'crossed' : 'sunk';
          return (
            <li key={id} data-status={status}>
              {crossed === undefined ? i + 1 : crossed ? '✓' : '✗'}
            </li>
          );
        })}
      </ol>
      <div>
        <strong>{vehicle?.name}</strong>
        <span>{vehicle?.tons} tonnes</span>
      </div>
      {timeLeft !== null && <time data-urgent={timeLeft <= 20}>{formatTime(timeLeft)}</time>}
      {phase === 'test' && <time>{isBoatComing ? 'BATEAU' : 'TEST'}</time>}
    </header>
  );
}

function Crew() {
  const people = useGameStore((state) => state.game.people);
  const phase = useGameStore((state) => state.game.phase);
  const showsReady = phase === 'lobby' || phase === 'build';
  return (
    <div className="crew">
      <ul>
        {people
          .filter((person) => !person.npc)
          .map((person) => (
            <li key={person.id} data-suspended={person.suspended}>
              <span className="helmet" style={{ background: person.color }} />
              {person.name}
              {person.bot && <em>bot</em>}
              {person.suspended && <em>mis à pied</em>}
              {showsReady && !person.bot && person.ready && <em className="ready">prêt</em>}
            </li>
          ))}
      </ul>
      <MenuButtons />
    </div>
  );
}

const CHECKLIST: Array<{ kind: PieceKind; label: string }> = [
  { kind: 'pylon', label: 'Pylônes' },
  { kind: 'girder', label: 'Structure' },
  { kind: 'plank', label: 'Plancher' },
  { kind: 'truss', label: 'Renforts' },
];

function Checklist() {
  const { filledSlots, joints, day, readyPiers } = useGameStore((state) => state.game);
  const { slots: allSlots, joints: allJoints, blueprint, pierXs } = useLevel();
  const rows = CHECKLIST.filter(({ kind }) => kind !== 'truss' || day >= MATCH.trussDay).map(({ kind, label }) => {
    const slots = allSlots.filter((slot) => slot.kind === kind);
    return { label, done: slots.filter((slot) => filledSlots.includes(slot.id)).length, total: slots.length, kind };
  }).filter((row) => row.total > 0);
  const bolted = allJoints.filter((joint) => joints[joint.id] === 'bolted').length;
  return (
    <section className="checklist">
      <h2>{blueprint.name}</h2>
      <ul>
        {blueprint.isSunken && <Task label="Piles" done={readyPiers.length} total={pierXs.length} hint="aux treuils" />}
        {rows.map(({ kind, label, done, total }) => (
          <Task key={kind} label={label} done={done} total={total} hint={kind === 'truss' ? TRUSS_HINTS[day] : undefined} />
        ))}
        <Task label={FIXINGS[blueprint.fixing].plural} done={bolted} total={allJoints.length} />
      </ul>
    </section>
  );
}

const TRUSS_HINTS: Record<number, string> = { 2: 'conseillés', 3: 'obligatoires' };

function Task({ label, done, total, hint }: { label: string; done: number; total: number; hint?: string }) {
  return (
    <li data-done={done === total}>
      <span>
        {label}
        {hint && done < total && <em>{hint}</em>}
      </span>
      <b>
        {done}/{total}
      </b>
      <i style={{ transform: `scaleX(${done / total})` }} />
    </li>
  );
}

function Messages() {
  const announcement = useGameStore((state) => state.announcement);
  const notices = useGameStore((state) => state.notices);
  return (
    <div className="messages" aria-live="polite">
      {announcement && (
        <div className="announcement" key={announcement.id}>
          <strong>{announcement.title}</strong>
          <p>{announcement.text}</p>
        </div>
      )}
      {notices.map((notice) => (
        <p className="notice" key={notice.id}>
          {notice.text}
        </p>
      ))}
    </div>
  );
}

/** À l'eau : combien de temps, et qui peut y changer quelque chose. */
function SwimPanel() {
  const seconds = useGameStore((state) => state.me.swimSeconds);
  const phase = useGameStore((state) => state.game.phase);
  const colleagues = useGameStore((state) => state.game.people.filter((person) => !person.npc).length - 1);
  if (seconds === 0) return null;
  return (
    <section className="swim" role="status">
      <strong>{seconds}</strong>
      <div>
        <h2>À l’eau !</h2>
        <p>{phase === 'build' && colleagues > 0 ? 'Un collègue peut te lancer la bouée, au bord à droite du pont.' : 'Tu regagnes la berge à la nage.'}</p>
      </div>
    </section>
  );
}

function ActionBar() {
  const phase = useGameStore((state) => state.game.phase);
  const me = useGameStore((state) => state.me);
  const isCinematic = useGameStore((state) => state.isCinematic);
  const move = useMoveLabel();
  const isSuspended = useGameStore(
    (state) => state.game.people.find((person) => person.id === state.playerId)?.suspended ?? false,
  );
  const isPad = useDevice((state) => state.device === 'gamepad');
  if (phase === 'vote' || phase === 'result' || me.swimSeconds > 0) return null;

  if (me.working) {
    return (
      <footer className="action-bar">
        <div className="progress" key={`${me.working.label}:${me.working.needsPartner}`}>
          <span>{me.working.needsPartner ? `${me.working.label} : il faut être deux !` : me.working.label}</span>
          {!me.working.needsPartner && <div style={{ animationDuration: `${me.working.seconds}s` }} />}
        </div>
      </footer>
    );
  }
  return (
    <footer className="action-bar">
      {phase === 'lobby' && (
        <>
          {me.usePrompt ? (
            <Key action="use" isMain>
              {me.usePrompt}
            </Key>
          ) : (
            <>
              {!isPad && <Key label="Clic">souris</Key>}
              <Key label={move}>bouger</Key>
              <Key action="emote">fêter</Key>
            </>
          )}
          <Key action="ready" isMain>
            je suis prêt
          </Key>
        </>
      )}
      {phase === 'test' && me.usePrompt && (
        <Key action="use" isMain>
          {me.usePrompt}
        </Key>
      )}
      {phase === 'test' && !me.isRiding && <Key action="view">{isCinematic ? 'vue du joueur' : 'vue de côté'}</Key>}
      {phase === 'build' && isSuspended && <span>Mis à pied : tu regardes, et tu râles.</span>}
      {phase === 'build' && !isSuspended && (
        <>
          {me.usePrompt && (
            <Key action="use" isMain>
              {me.usePrompt}
            </Key>
          )}
          {me.hint && <span className="hint">{me.hint}</span>}
          {me.carrying && <Key action="drop">lâcher</Key>}
          {me.canInspect && <Key action="inspect">inspecter ({me.inspectionsLeft})</Key>}
          {me.canSabotage && (
            <Key action="sabotage" isDanger>
              saboter
            </Key>
          )}
          {!me.usePrompt && !me.hint && !me.carrying && !me.canInspect && <Key action="ready">prêt pour le test</Key>}
        </>
      )}
    </footer>
  );
}

function AbilityCard() {
  const readyIn = useGameStore((state) => state.me.abilityReadyIn);
  const jobId = useGameStore((state) => state.game.people.find((person) => person.id === state.playerId)?.job);
  const { ability } = useKeyLabels();
  const job = JOBS.find((item) => item.id === jobId);
  if (!job) return null;
  return (
    <section className="ability" data-ready={readyIn === 0}>
      <kbd>{readyIn === 0 ? ability : readyIn}</kbd>
      <div>
        <strong>{job.ability.name}</strong>
        <span>{job.name}</span>
      </div>
    </section>
  );
}
