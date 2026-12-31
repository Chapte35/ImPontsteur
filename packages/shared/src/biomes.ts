export type Weather = 'clear' | 'snow' | 'rain' | 'leaves' | 'petals' | 'ash' | 'sand' | 'fireflies';

export type BiomeId =
  | 'meadow'
  | 'snow'
  | 'autumn'
  | 'canyon'
  | 'swamp'
  | 'heath'
  | 'desert'
  | 'blossom'
  | 'volcano'
  | 'night';

export interface Biome {
  id: BiomeId;
  name: string;
  tagline: string;
  weather: Weather;
}

/** Paysages, tirés indépendamment du pont : dix décors pour chaque façon de construire. Purement visuel. */
export const BIOMES: readonly Biome[] = [
  { id: 'meadow', name: 'La prairie', tagline: 'Grand soleil, aucune excuse.', weather: 'clear' },
  { id: 'snow', name: 'Le col enneigé', tagline: 'Les doigts gelés, ça compte comme pénibilité.', weather: 'snow' },
  { id: 'autumn', name: 'La forêt d’automne', tagline: 'Joli, et plein de feuilles à ramasser.', weather: 'leaves' },
  { id: 'canyon', name: 'Le canyon rouge', tagline: 'Coucher de soleil, heures sup non payées.', weather: 'clear' },
  { id: 'swamp', name: 'Le marais', tagline: 'Il pleut. Il pleuvait déjà hier.', weather: 'rain' },
  { id: 'heath', name: 'La lande bretonne', tagline: 'Menhirs, bruyère et temps correct.', weather: 'rain' },
  { id: 'desert', name: 'Le désert', tagline: 'Un pont au-dessus de quoi, déjà ?', weather: 'sand' },
  { id: 'blossom', name: 'Les cerisiers', tagline: 'Trop beau pour un traître.', weather: 'petals' },
  { id: 'volcano', name: 'Le volcan', tagline: 'Tomber à l’eau, ce serait déjà bien.', weather: 'ash' },
  { id: 'night', name: 'Le chantier de nuit', tagline: 'On ne voit rien, surtout pas les sabotages.', weather: 'fireflies' },
];

export function getBiome(id: BiomeId): Biome {
  const biome = BIOMES.find((item) => item.id === id);
  if (!biome) throw new Error(`Paysage inconnu : ${id}`);
  return biome;
}
