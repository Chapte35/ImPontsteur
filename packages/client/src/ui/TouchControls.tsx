import { JOBS } from '@pont/shared';
import { useRef } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { useGameStore } from '../game/store';
import { touch } from '../input/touch';
import type { HeldAction } from '../input/touch';
import { TAP_ACTIONS } from './actions';
import { craneVerb } from './Hud';

/** Rayon utile du joystick, en pixels. */
const STICK_RADIUS = 52;

/** Commandes à l'écran : pouce gauche pour marcher, pouce droit pour regarder et agir. */
export function TouchControls() {
  const isSeated = useGameStore(({ game }) => game.phase === 'vote' || game.phase === 'result');
  // Le bilan se lit et se vote : un joystick n'y sert à rien.
  if (isSeated) return null;
  return (
    <div className="touch">
      <Stick />
      <LookZone />
      <Buttons />
    </div>
  );
}

/** Joystick flottant : il apparaît là où le pouce se pose, donc on ne le rate jamais. */
function Stick() {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const origin = useRef<{ id: number; x: number; y: number } | null>(null);

  const handleDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (origin.current || !base.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    origin.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    const { left, top } = event.currentTarget.getBoundingClientRect();
    base.current.style.left = `${event.clientX - left}px`;
    base.current.style.top = `${event.clientY - top}px`;
    base.current.dataset.active = 'true';
  };
  const handleMove = (event: PointerEvent<HTMLDivElement>): void => {
    const start = origin.current;
    if (start?.id !== event.pointerId || !knob.current) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const scale = 1 / Math.max(1, Math.hypot(dx, dy) / STICK_RADIUS);
    knob.current.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    touch.steer((dx * scale) / STICK_RADIUS, (dy * scale) / STICK_RADIUS);
  };
  const handleUp = (event: PointerEvent<HTMLDivElement>): void => {
    if (origin.current?.id !== event.pointerId || !base.current || !knob.current) return;
    origin.current = null;
    base.current.removeAttribute('style');
    base.current.dataset.active = 'false';
    knob.current.style.transform = '';
    touch.steer(0, 0);
  };
  return (
    <div className="stick-zone" onPointerDown={handleDown} onPointerMove={handleMove} onPointerUp={handleUp} onPointerCancel={handleUp}>
      <div ref={base} className="stick" data-active="false">
        <div ref={knob} />
      </div>
    </div>
  );
}

/** Suit un doigt posé et fait tourner la caméra. Sert à la moitié droite de l'écran et à chaque bouton. */
function useLookDrag() {
  const last = useRef<{ id: number; x: number; y: number } | null>(null);
  return {
    start: (event: PointerEvent<HTMLElement>): boolean => {
      if (last.current) return false;
      event.currentTarget.setPointerCapture(event.pointerId);
      last.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      return true;
    },
    move: (event: PointerEvent<HTMLElement>): void => {
      const from = last.current;
      if (from?.id !== event.pointerId) return;
      touch.turn(event.clientX - from.x, event.clientY - from.y);
      last.current = { id: from.id, x: event.clientX, y: event.clientY };
    },
    stop: (event: PointerEvent<HTMLElement>): boolean => {
      if (last.current?.id !== event.pointerId) return false;
      last.current = null;
      return true;
    },
  };
}

function LookZone() {
  const drag = useLookDrag();
  return <div className="look-zone" onPointerDown={drag.start} onPointerMove={drag.move} onPointerUp={drag.stop} onPointerCancel={drag.stop} />;
}

interface HoldButtonProps {
  action: HeldAction;
  className?: string;
  isReady?: boolean;
  children: ReactNode;
}

/** Bouton à maintenir. Le doigt peut glisser sans lâcher : on fixe un boulon en surveillant ses arrières. */
function HoldButton({ action, className, isReady, children }: HoldButtonProps) {
  const drag = useLookDrag();
  const handleUp = (event: PointerEvent<HTMLElement>): void => {
    if (drag.stop(event)) touch.release(action);
  };
  return (
    <button
      type="button"
      className={className}
      data-action={action}
      data-ready={isReady}
      onPointerDown={(event) => drag.start(event) && touch.press(action)}
      onPointerMove={drag.move}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={handleUp}
    >
      {children}
    </button>
  );
}

function Buttons() {
  const phase = useGameStore((state) => state.game.phase);
  const me = useGameStore((state) => state.me);
  const isCinematic = useGameStore((state) => state.isCinematic);
  const self = useGameStore((state) => state.game.people.find((person) => person.id === state.playerId));
  if (!self || me.swimSeconds > 0) return null;
  if (me.crane) {
    return (
      <>
        <div className="touch-main">
          <HoldButton action="use" className="use">
            {craneVerb(me.crane)}
          </HoldButton>
          <HoldButton action="jump">Monter</HoldButton>
          <HoldButton action="inspect" className="lower">
            Descendre
          </HoldButton>
        </div>
        <div className="touch-extra">
          <HoldButton action="drop">Quitter la grue</HoldButton>
        </div>
      </>
    );
  }
  const isBuilding = phase === 'build' && !self.suspended;
  const job = JOBS.find((item) => item.id === self.job);
  // Le geste en cours garde son bouton : s'il disparaissait sous le doigt, on lâcherait la clé.
  const usePrompt = me.usePrompt ?? (me.working && !me.canSabotage ? me.working.label : null);
  return (
    <>
      <div className="touch-main">
        {usePrompt && (
          <HoldButton action="use" className="use">
            {usePrompt}
          </HoldButton>
        )}
        <HoldButton action="jump">Sauter</HoldButton>
        {!self.suspended && (
          <HoldButton action="ability" isReady={me.abilityReadyIn === 0}>
            {me.abilityReadyIn === 0 ? job?.ability.name : me.abilityReadyIn}
          </HoldButton>
        )}
      </div>
      <div className="touch-extra">
        {isBuilding && me.carrying && <HoldButton action="drop">Lâcher</HoldButton>}
        {isBuilding && me.canInspect && <HoldButton action="inspect">Inspecter ({me.inspectionsLeft})</HoldButton>}
        {isBuilding && me.canSabotage && <HoldButton action="sabotage">Saboter</HoldButton>}
        {me.canPhotograph && !me.carrying && (
          <button type="button" onClick={() => TAP_ACTIONS.photo?.()}>
            Photo
          </button>
        )}
        {phase === 'lobby' && <HoldButton action="emote">Fêter</HoldButton>}
        {isBuilding && !me.carrying && !me.canInspect && !me.canSabotage && <HoldButton action="emote">Fêter</HoldButton>}
        {phase === 'test' && !me.isRiding && (
          <button type="button" onClick={() => TAP_ACTIONS.view?.()}>
            {isCinematic ? 'Ma vue' : 'Vue de côté'}
          </button>
        )}
      </div>
    </>
  );
}
