type Listener = () => void;
const listeners = new Set<Listener>();

/** Déclencheur : relie le bouton de l'interface à l'appareil photo, qui vit dans la scène 3D. */
export function onShutter(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const pressShutter = (): void => listeners.forEach((listener) => listener());
