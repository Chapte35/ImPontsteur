import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useSettings } from '../game/settings';
import { useGameStore } from '../game/store';
import { TAP_ACTIONS, openMenu } from './actions';
import { Guide } from './Guide';
import { SettingsPanel } from './SettingsPanel';

/** Boutons d'accès, toujours visibles : tout le monde ne devine pas une touche. */
export function MenuButtons() {
  return (
    <nav className="menu-buttons">
      <button type="button" onClick={() => openMenu('help')}>
        Guide
      </button>
      <button type="button" onClick={() => openMenu('settings')}>
        Réglages
      </button>
    </nav>
  );
}

/** Fenêtres par-dessus le jeu. La partie continue derrière : le chantier n'attend personne. */
export function Menus() {
  const menu = useGameStore((state) => state.menu);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.repeat || event.target instanceof HTMLInputElement) return;
      const { menu: current, connection } = useGameStore.getState();
      const { bindings } = useSettings.getState();
      if (event.code === 'Escape' && current) openMenu(null);
      else if (connection !== 'playing') return;
      else if (event.code === bindings.help) TAP_ACTIONS.help?.();
      else if (event.code === bindings.settings) TAP_ACTIONS.settings?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  if (!menu) return null;
  return <Dialog title={menu === 'help' ? 'Guide du chantier' : 'Réglages'}>{menu === 'help' ? <Guide /> : <SettingsPanel />}</Dialog>;
}

function Dialog({ title, children }: { title: string; children: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  return (
    <div className="backdrop" onClick={(event) => event.target === event.currentTarget && openMenu(null)}>
      <section className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button ref={close} type="button" onClick={() => openMenu(null)}>
            Fermer <kbd>Échap</kbd>
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
