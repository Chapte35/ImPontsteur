import { useEffect, useState } from 'react';
import { ACTIONS, DEFAULT_SETTINGS, QUALITIES, SENSITIVITY, bind, useKeyLabels, useSettings } from '../game/settings';
import type { Action } from '../game/settings';
import { useGameStore } from '../game/store';
import { useIsTouch } from './useTouchScreen';

const percent = (value: number): string => `${Math.round(value * 100)} %`;

export function SettingsPanel() {
  const { volume, ambience, sensitivity, isLookInverted, quality } = useSettings();
  const isTouch = useIsTouch();
  const isMuted = useGameStore((state) => state.isMuted);
  return (
    <div className="dialog-body settings">
      <h3>Son</h3>
      <Slider label="Volume général" value={volume} min={0} max={1} step={0.05} format={percent} onChange={(value) => useSettings.setState({ volume: value })} />
      <Slider label="Rivière et ambiance" value={ambience} min={0} max={1} step={0.05} format={percent} onChange={(value) => useSettings.setState({ ambience: value })} />
      <Toggle label="Couper tous les sons" isOn={isMuted} onChange={(value) => useGameStore.setState({ isMuted: value })} />
      <h3>Image</h3>
      <div className="row">
        <span>Qualité</span>
        <div className="choices" role="group" aria-label="Qualité de l’image">
          {QUALITIES.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={quality === id} onClick={() => useSettings.setState({ quality: id })}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <p>En automatique, le jeu s’allège tout seul quand il rame. Si ton téléphone chauffe, prends « Légère ».</p>
      <h3>{isTouch ? 'Caméra' : 'Souris'}</h3>
      <Slider
        label="Sensibilité"
        value={sensitivity}
        {...SENSITIVITY}
        step={0.05}
        format={(value) => `× ${value.toFixed(2).replace('.', ',')}`}
        onChange={(value) => useSettings.setState({ sensitivity: value })}
      />
      <Toggle label="Inverser l’axe vertical" isOn={isLookInverted} onChange={(value) => useSettings.setState({ isLookInverted: value })} />
      {!isTouch && (
        <>
          <h3>Touches</h3>
          <KeyBindings />
        </>
      )}
      <button type="button" className="reset" onClick={() => useSettings.setState(DEFAULT_SETTINGS)}>
        Tout remettre par défaut
      </button>
    </div>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}

function Slider({ label, value, min, max, step, format, onChange }: SliderProps) {
  return (
    <label className="row">
      <span>{label}</span>
      <input type="range" value={value} min={min} max={max} step={step} onChange={(event) => onChange(Number(event.target.value))} />
      <output>{format(value)}</output>
    </label>
  );
}

function Toggle({ label, isOn, onChange }: { label: string; isOn: boolean; onChange: (isOn: boolean) => void }) {
  return (
    <label className="row">
      <span>{label}</span>
      <input type="checkbox" checked={isOn} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function KeyBindings() {
  const labels = useKeyLabels();
  const [listening, setListening] = useState<Action | null>(null);
  const [message, setMessage] = useState('Clique sur une touche pour la changer. Les flèches marchent toujours.');

  useEffect(() => {
    if (!listening) return;
    // Phase de capture : la touche choisie ne doit pas déclencher son action au passage.
    const handleKey = (event: KeyboardEvent): void => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.code !== 'Escape') {
        const isAccepted = bind(listening, event.code);
        setMessage(isAccepted ? 'C’est noté.' : 'Celle-là est déjà prise par le salon, la boutique ou le vote. Essaie une autre.');
        if (!isAccepted) return;
      }
      setListening(null);
    };
    window.addEventListener('keydown', handleKey, { capture: true });
    return () => window.removeEventListener('keydown', handleKey, { capture: true });
  }, [listening]);

  return (
    <>
      <p aria-live="polite">{message}</p>
      <ul className="bindings">
        {ACTIONS.map(({ id, label }) => (
          <li key={id}>
            <span>{label}</span>
            <button type="button" data-listening={listening === id} onClick={() => setListening(id)}>
              {listening === id ? 'Appuie…' : labels[id]}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
