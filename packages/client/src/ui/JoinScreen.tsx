import { useState } from 'react';
import type { FormEvent } from 'react';
import { sounds } from '../audio/sounds';
import { connect } from '../game/connection';
import { useGameStore } from '../game/store';
import { MenuButtons } from './Menus';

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
  const error = useGameStore((state) => state.error);
  const isConnecting = useGameStore((state) => state.connection === 'connecting');

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    if (!name.trim()) return;
    sounds.start();
    rememberName(name.trim());
    connect(name.trim());
  };

  return (
    <main className="join">
      <form onSubmit={handleSubmit}>
        <h1>Pont Imposteur</h1>
        <p>Trois jours, un pont, un château à livrer. Et à partir de trois joueurs, un traître parmi vous.</p>
        <label htmlFor="name">Ton nom sur le chantier</label>
        <input
          id="name"
          value={name}
          maxLength={16}
          autoFocus
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="primary" disabled={isConnecting || !name.trim()}>
          {isConnecting ? 'Connexion…' : 'Rejoindre le chantier'}
        </button>
        {error && <p role="alert">{error}</p>}
        <MenuButtons />
      </form>
    </main>
  );
}
