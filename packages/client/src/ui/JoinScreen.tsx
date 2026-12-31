import { useState } from 'react';
import type { FormEvent } from 'react';
import { sounds } from '../audio/sounds';
import { connect } from '../game/connection';
import { useGameStore } from '../game/store';
import { MenuButtons } from './Menus';
import { PatchNotes } from './PatchNotes';
import { goFullscreen, useIsTouch } from './useTouchScreen';

/** Captures du jeu dans `public/welcome`, prises pendant que des bots travaillaient. */
const VIEWS = ['prairie', 'nuit', 'cerisiers'] as const;
const pickView = (): string => VIEWS[Math.floor(Math.random() * VIEWS.length)] ?? VIEWS[0];

const NAME_KEY = 'pont-imposteur:nom';

function rememberedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

function rememberName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Navigation privée : tant pis, on retapera.
  }
}

export function JoinScreen() {
  const [name, setName] = useState(rememberedName);
  const [view] = useState(pickView);
  const isTouch = useIsTouch();
  const error = useGameStore((state) => state.error);
  const isConnecting = useGameStore((state) => state.connection === 'connecting');

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    if (!name.trim()) return;
    sounds.start();
    void goFullscreen();
    rememberName(name.trim());
    connect(name.trim());
  };

  return (
    <main className="join" style={{ backgroundImage: `url(/welcome/${view}.jpg)` }}>
      <header className="hero">
        <h1>Pont Imposteur</h1>
        <p>Trois jours, un pont, trois convois à livrer. Et à partir de trois joueurs, un traître parmi vous.</p>
      </header>
      <form onSubmit={handleSubmit}>
        <label htmlFor="name">Ton nom sur le chantier</label>
        <input
          id="name"
          value={name}
          maxLength={16}
          autoFocus={!isTouch}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="primary" disabled={isConnecting || !name.trim()}>
          {isConnecting ? 'Connexion…' : 'Rejoindre le chantier'}
        </button>
        {error && <p role="alert">{error}</p>}
        <MenuButtons />
      </form>
      <PatchNotes />
    </main>
  );
}
