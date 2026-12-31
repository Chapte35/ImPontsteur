import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useSettings } from '../game/settings';
import { useGameStore } from '../game/store';
import type { Menu } from '../game/store';
import { TAP_ACTIONS, openMenu } from './actions';
import { CareerPanel } from './CareerPanel';
import { Guide } from './Guide';
import { MatchMenu } from './MatchMenu';
import { SettingsPanel } from './SettingsPanel';
import { useIsTouch } from './useTouchScreen';

const DIALOGS: Record<Menu, { title: string; Content: () => ReactNode }> = {
  help: { title: 'Guide du chantier', Content: Guide },
  settings: { title: 'Réglages', Content: SettingsPanel },
  match: { title: 'La partie', Content: MatchMenu },
  career: { title: 'Mon CV', Content: CareerPanel },
};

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
      else if (event.code === bindings.match) TAP_ACTIONS.match?.();
      else if (event.code === bindings.career) TAP_ACTIONS.career?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  if (!menu) return null;
  const { title, Content } = DIALOGS[menu];
  return (
    <Dialog title={title}>
      <Content />
    </Dialog>
  );
}

function Dialog({ title, children }: { title: string; children: ReactNode }) {
  const isTouch = useIsTouch();
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  return (
    <div className="backdrop" onClick={(event) => event.target === event.currentTarget && openMenu(null)}>
      <section className="dialog" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button ref={close} type="button" onClick={() => openMenu(null)}>
            Fermer {!isTouch && <kbd>Échap</kbd>}
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
