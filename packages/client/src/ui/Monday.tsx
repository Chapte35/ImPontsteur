import { MONDAY_RULES, getMondayRule } from '@pont/shared';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { useGameStore } from '../game/store';

const SPIN_MS = 4_200;
/** Tours complets avant de s'arrêter : le suspense a un coût, on le garde bas. */
const LAPS = 3;

/** Règles du jour, rappelées sous le chrono pendant toute la journée. */
export function MondayRules() {
  const rules = useGameStore((state) => state.game.mondayRules);
  if (rules.length === 0) return null;
  return (
    <ul className="monday-rules" aria-label="Règles du lundi matin">
      {rules.map((id) => (
        <li key={id} title={getMondayRule(id).description}>
          {getMondayRule(id).name}
        </li>
      ))}
    </ul>
  );
}

/** Le tirage, au début de chaque journée. */
export function MondayWheel() {
  const day = useGameStore((state) => state.game.day);
  const rules = useGameStore((state) => state.game.mondayRules);
  const isBuilding = useGameStore((state) => state.game.phase === 'build');
  const [spunDay, setSpunDay] = useState(0);
  const isSpinning = isBuilding && rules.length > 0 && spunDay !== day;
  useEffect(() => {
    if (!isSpinning) return;
    const timer = setTimeout(() => setSpunDay(day), SPIN_MS);
    return () => clearTimeout(timer);
  }, [isSpinning, day]);
  if (!isSpinning) return null;
  return (
    <div className="wheel" aria-hidden>
      <h2>Lundi matin</h2>
      <div>
        {rules.map((id) => {
          const stop = LAPS * MONDAY_RULES.length + MONDAY_RULES.findIndex((rule) => rule.id === id);
          return (
            <div key={id} className="reel">
              <ol style={{ '--stop': stop } as CSSProperties}>
                {Array.from({ length: stop + 1 }, (_, i) => (
                  <li key={i}>{MONDAY_RULES[i % MONDAY_RULES.length]?.name}</li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </div>
  );
}
