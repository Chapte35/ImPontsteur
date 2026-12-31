import type { BiomeId } from '@pont/shared';
import type { LandmarkId } from './landmarks';

export interface Theme {
  horizon: string;
  zenith: string;
  sun: { color: string; intensity: number; position: [number, number, number] };
  ambient: { sky: string; ground: string; intensity: number };
  ground: { grass: string; grassDark: string; road: string; rock: string; rockDark: string };
  water: string;
  /** La lave éclaire toute seule. */
  isWaterGlowing: boolean;
  hasStars: boolean;
  fog: [near: number, far: number];
  trees: string[];
  /** Taille des arbres de ce pack par rapport aux sapins verts. */
  treeScale: number;
  /** Part des emplacements d'arbres réellement plantés. */
  treeDensity: number;
  /** Teinte multipliée sur les modèles de nature. */
  tint: string;
  /** Reliefs au loin : boisés, ou de la roche nue. */
  hasBareHills: boolean;
  /** Ce qu'on ne trouve que dans ce paysage. */
  landmarks: Array<{ id: LandmarkId; count: number; scale: [min: number, max: number] }>;
}

const GREEN_TREES = ['tree_single_A', 'tree_single_B', 'trees_A_medium', 'trees_B_medium'];
const PINES = ['tree_pine_orange_large', 'tree_pine_orange_medium', 'tree_pine_yellow_large', 'tree_pine_yellow_medium'];
const PINE_SCALE = 0.23;

const WOODED = {
  trees: GREEN_TREES,
  treeScale: 1,
  treeDensity: 0.95,
  tint: '#ffffff',
  hasBareHills: false,
  isWaterGlowing: false,
  hasStars: false,
  landmarks: [],
} satisfies Partial<Theme>;

/** Chaque paysage a sa lumière, sa palette et au moins une chose qu'on ne voit nulle part ailleurs. */
export const THEMES: Record<BiomeId, Theme> = {
  meadow: {
    ...WOODED,
    horizon: '#e3f1ee',
    zenith: '#5fb4e6',
    sun: { color: '#fff0d2', intensity: 2.6, position: [-26, 42, 24] },
    ambient: { sky: '#dff1ff', ground: '#8f8a5c', intensity: 1.5 },
    ground: { grass: '#86b84f', grassDark: '#6fa545', road: '#cfae7c', rock: '#a08b77', rockDark: '#7d6b5d' },
    water: '#3fa9d6',
    fog: [60, 190],
    landmarks: [{ id: 'sunflower', count: 90, scale: [0.8, 1.3] }],
  },
  snow: {
    ...WOODED,
    horizon: '#dfeaf4',
    zenith: '#86a9cf',
    sun: { color: '#f2f6ff', intensity: 2.1, position: [20, 40, 26] },
    ambient: { sky: '#e6f0ff', ground: '#a9b6c8', intensity: 1.7 },
    ground: { grass: '#eef4f8', grassDark: '#d5e2ec', road: '#b9b2a8', rock: '#7f8b9b', rockDark: '#616c7c' },
    water: '#5b9fbe',
    fog: [35, 130],
    tint: '#c4dcec',
    landmarks: [{ id: 'snowman', count: 7, scale: [0.9, 1.5] }],
  },
  autumn: {
    ...WOODED,
    horizon: '#ffe6bd',
    zenith: '#8fbfd6',
    sun: { color: '#ffd9a0', intensity: 2.8, position: [-34, 30, 18] },
    ambient: { sky: '#fff0d8', ground: '#8c6b3e', intensity: 1.4 },
    ground: { grass: '#b9a546', grassDark: '#a4853a', road: '#a9824f', rock: '#927a66', rockDark: '#71594a' },
    water: '#4c9aa8',
    fog: [50, 165],
    trees: PINES,
    treeScale: PINE_SCALE,
    landmarks: [{ id: 'mushroom', count: 34, scale: [0.6, 1.8] }],
  },
  canyon: {
    ...WOODED,
    horizon: '#ffb98a',
    zenith: '#7a6aa8',
    sun: { color: '#ffae70', intensity: 2.9, position: [-44, 20, 14] },
    ambient: { sky: '#ffd3b8', ground: '#7a5a55', intensity: 1.35 },
    ground: { grass: '#b79f57', grassDark: '#9c8348', road: '#b08a62', rock: '#a56f55', rockDark: '#7e5142' },
    water: '#8a7fae',
    fog: [45, 160],
    treeScale: 0.9,
    treeDensity: 0.5,
    tint: '#e8b98a',
    hasBareHills: true,
    landmarks: [{ id: 'arch', count: 9, scale: [1.4, 3] }],
  },
  swamp: {
    ...WOODED,
    horizon: '#b9c6c4',
    zenith: '#6d8089',
    sun: { color: '#dbe6e6', intensity: 1.5, position: [-20, 44, -10] },
    ambient: { sky: '#cfdedd', ground: '#57644f', intensity: 1.6 },
    ground: { grass: '#5f8f55', grassDark: '#4d7a4a', road: '#8f836c', rock: '#75797a', rockDark: '#585d60' },
    water: '#3f7d86',
    fog: [28, 105],
    treeScale: 1.1,
    treeDensity: 0.6,
    tint: '#a9c4b4',
    landmarks: [
      { id: 'deadTree', count: 30, scale: [0.9, 1.7] },
      { id: 'mushroom', count: 20, scale: [0.5, 1] },
    ],
  },
  heath: {
    ...WOODED,
    horizon: '#cfd6dc',
    zenith: '#7f95a8',
    sun: { color: '#f3ead8', intensity: 1.8, position: [-30, 34, 20] },
    ambient: { sky: '#dfe6ec', ground: '#6b5f6b', intensity: 1.6 },
    ground: { grass: '#8c7a9c', grassDark: '#7f9156', road: '#a89a86', rock: '#8a8d92', rockDark: '#65686e' },
    water: '#2f7f8f',
    fog: [34, 125],
    treeDensity: 0.12,
    tint: '#b9cba8',
    hasBareHills: true,
    landmarks: [
      { id: 'menhir', count: 46, scale: [1, 2.6] },
      { id: 'gorse', count: 90, scale: [0.6, 1.4] },
    ],
  },
  desert: {
    ...WOODED,
    horizon: '#ffeec4',
    zenith: '#58b2dd',
    sun: { color: '#fff1c9', intensity: 3.2, position: [-14, 48, 20] },
    ambient: { sky: '#fff6de', ground: '#b98f55', intensity: 1.5 },
    ground: { grass: '#ecca86', grassDark: '#dfb56b', road: '#c99a5c', rock: '#c98f5e', rockDark: '#a56d45' },
    water: '#35b3ad',
    fog: [55, 170],
    treeDensity: 0,
    tint: '#f0c890',
    hasBareHills: true,
    landmarks: [
      { id: 'cactus', count: 60, scale: [0.9, 2.1] },
      { id: 'palm', count: 26, scale: [0.9, 1.5] },
    ],
  },
  blossom: {
    ...WOODED,
    horizon: '#ffe3ea',
    zenith: '#8ec5ea',
    sun: { color: '#fff0ea', intensity: 2.5, position: [-24, 40, 26] },
    ambient: { sky: '#ffeef4', ground: '#8a9a68', intensity: 1.6 },
    ground: { grass: '#9ccb74', grassDark: '#84b965', road: '#dcc6a8', rock: '#a99aa0', rockDark: '#837580' },
    water: '#5cb8d8',
    fog: [50, 165],
    treeDensity: 0.15,
    landmarks: [{ id: 'cherry', count: 95, scale: [0.9, 1.7] }],
  },
  volcano: {
    ...WOODED,
    horizon: '#b4512f',
    zenith: '#2b2028',
    sun: { color: '#ffb58a', intensity: 2.3, position: [-30, 36, 22] },
    ambient: { sky: '#f0b49a', ground: '#8a4a38', intensity: 2.3 },
    ground: { grass: '#5c5053', grassDark: '#463d42', road: '#7d6a62', rock: '#4a3f45', rockDark: '#2f282d' },
    water: '#ff6a1f',
    isWaterGlowing: true,
    fog: [32, 125],
    treeDensity: 0,
    tint: '#6d5a5c',
    hasBareHills: true,
    landmarks: [
      { id: 'deadTree', count: 44, scale: [0.9, 1.8] },
      { id: 'basalt', count: 40, scale: [0.8, 2.4] },
    ],
  },
  night: {
    ...WOODED,
    horizon: '#33496f',
    zenith: '#0f1a36',
    sun: { color: '#a9c4ff', intensity: 1.5, position: [26, 44, 18] },
    ambient: { sky: '#8ea9dd', ground: '#3b4866', intensity: 2 },
    ground: { grass: '#4a7a66', grassDark: '#3c6759', road: '#8a8070', rock: '#5f6a80', rockDark: '#465066' },
    water: '#2b5d92',
    hasStars: true,
    fog: [40, 150],
    tint: '#7d9cc0',
    landmarks: [{ id: 'crystal', count: 34, scale: [0.7, 1.9] }],
  },
};
