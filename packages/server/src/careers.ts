import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { CAREER_STAT_IDS, HEADWEAR, emptyCareerStats, isUnlocked } from '@pont/shared';
import type { Career, CareerStats } from '@pont/shared';

/**
 * Où vivent les CV. Aujourd'hui, la clé est un jeton gardé par le navigateur. Le jour où il y aura
 * des comptes, il suffira d'une autre implémentation : le jeu ne connaît que cette interface.
 */
export interface CareerStore {
  load(profile: string): Career;
  save(profile: string, career: Career): void;
}

const count = (value: unknown): number => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0);

/** Relit un CV champ par champ : une statistique ajoutée plus tard commence à zéro. */
function parseCareer(saved: unknown): Career {
  const { stats, hat } = (typeof saved === 'object' && saved !== null ? saved : {}) as { stats?: Partial<CareerStats>; hat?: unknown };
  const clean = emptyCareerStats();
  for (const id of CAREER_STAT_IDS) clean[id] = count(stats?.[id]);
  const headwear = HEADWEAR.find((item) => item.id === hat);
  return { stats: clean, hat: headwear && isUnlocked(headwear, clean) ? headwear.id : 'job' };
}

/** Un seul fichier JSON sur le disque du serveur. Les jetons y sont hachés : le lire ne permet pas de se faire passer pour quelqu'un. */
export class CareerFile implements CareerStore {
  private readonly careers: Record<string, unknown>;

  constructor(private readonly path: string) {
    this.careers = this.read();
  }

  load(profile: string): Career {
    return parseCareer(this.careers[hash(profile)]);
  }

  save(profile: string, career: Career): void {
    this.careers[hash(profile)] = career;
    try {
      // Écriture puis renommage : une coupure au mauvais moment ne laisse pas un fichier à moitié plein.
      mkdirSync(dirname(this.path), { recursive: true });
      writeFileSync(`${this.path}.tmp`, JSON.stringify(this.careers));
      renameSync(`${this.path}.tmp`, this.path);
    } catch (error) {
      console.warn(`CV non enregistré : ${(error as Error).message}`);
    }
  }

  private read(): Record<string, unknown> {
    try {
      const saved: unknown = JSON.parse(readFileSync(this.path, 'utf8'));
      return typeof saved === 'object' && saved !== null ? { ...saved } : {};
    } catch {
      // Premier lancement, ou fichier abîmé : tout le monde redevient stagiaire.
      return {};
    }
  }
}

const hash = (profile: string): string => createHash('sha256').update(profile).digest('hex').slice(0, 32);
