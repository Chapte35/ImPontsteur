import { create } from 'zustand';

export type QualityChoice = 'auto' | 'high' | 'medium' | 'low';

export interface Quality {
  /** Pixels calculés par pixel de l'écran, au maximum. */
  pixelRatio: number;
  /** Côté de la carte des ombres, 0 : pas d'ombres portées, juste un rond sous chacun. */
  shadows: number;
  /** Les ombres sont recalculées une image sur `shadowEvery`. */
  shadowEvery: number;
  /** Flammes et lampadaires éclairent vraiment autour d'eux. */
  hasLamps: boolean;
  /** Part de la végétation et de la météo affichée, de 0 à 1. */
  density: number;
}

/** Du plus beau au plus léger. Le mode automatique descend cette échelle marche par marche. */
export const LADDER: readonly Quality[] = [
  { pixelRatio: 1.75, shadows: 4096, shadowEvery: 1, hasLamps: true, density: 1 },
  { pixelRatio: 1.25, shadows: 4096, shadowEvery: 1, hasLamps: true, density: 1 },
  { pixelRatio: 1.25, shadows: 2048, shadowEvery: 2, hasLamps: true, density: 0.7 },
  { pixelRatio: 1.1, shadows: 0, shadowEvery: 1, hasLamps: false, density: 0.5 },
  { pixelRatio: 0.75, shadows: 0, shadowEvery: 1, hasLamps: false, density: 0.35 },
];

const FIXED_RUNGS = { high: 0, medium: 2, low: 3 } as const;
const PHONE_START = 2;

/** En dessous, on se sent dans un diaporama. */
const TARGET_FPS = 40;
const WINDOW_SECONDS = 3;
/** Le chargement saccade toujours : il ne dit rien de la machine. */
const WARM_UP_SECONDS = 5;
const SETTLE_SECONDS = 1.5;
/** Descendre doit rapporter au moins ça, sinon la lenteur vient d'ailleurs. */
const WORTHWHILE_GAIN = 1.15;

/**
 * Cherche le meilleur réglage que la machine tient. Il ne fait que descendre : un jeu qui change d'avis
 * toutes les dix secondes est pire qu'un jeu un peu moins beau. Si tout descendre n'a rien changé
 * (mode économie d'énergie bloqué à 30 images, par exemple), il rend la belle image et n'y touche plus.
 */
export class QualityPilot {
  private seconds = 0;
  private frames = 0;
  private wait = WARM_UP_SECONDS;
  private baseline: number | null = null;
  private isDone = false;

  constructor(
    public rung: number,
    private readonly start = rung,
  ) {}

  /** À appeler à chaque image. Retourne true si l'échelon a changé. */
  tick(delta: number): boolean {
    if (this.isDone) return false;
    // Onglet caché ou gros à-coup : on ne juge pas là-dessus.
    if (delta > 1) {
      this.restart(SETTLE_SECONDS);
      return false;
    }
    if (this.wait > 0) {
      this.wait -= delta;
      return false;
    }
    this.seconds += delta;
    this.frames++;
    if (this.seconds < WINDOW_SECONDS) return false;
    const fps = this.frames / this.seconds;
    this.restart(0);
    if (fps >= TARGET_FPS) return false;
    this.baseline ??= fps;
    if (this.rung < LADDER.length - 1) {
      this.rung++;
      this.restart(SETTLE_SECONDS);
      return true;
    }
    this.isDone = true;
    if (fps >= this.baseline * WORTHWHILE_GAIN) return false;
    this.rung = this.start;
    return true;
  }

  private restart(wait: number): void {
    this.seconds = 0;
    this.frames = 0;
    this.wait = wait;
  }
}

export const isPhone = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export const createPilot = (): QualityPilot => new QualityPilot(isPhone() ? PHONE_START : 0);

/** Échelon trouvé par le mode automatique. */
export const useAutoRung = create<{ rung: number }>(() => ({ rung: isPhone() ? PHONE_START : 0 }));

export function qualityFor(choice: QualityChoice, autoRung: number): Quality {
  const quality = LADDER[choice === 'auto' ? autoRung : FIXED_RUNGS[choice]];
  if (!quality) throw new Error(`Échelon de qualité inconnu : ${autoRung}`);
  return quality;
}
