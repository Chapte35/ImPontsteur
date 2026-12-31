import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { JOBS } from '@pont/shared';
import type { JobId, JobStats } from '@pont/shared';

export const emptyJobStats = (): JobStats => Object.fromEntries(JOBS.map(({ id }) => [id, { picks: 0, wins: 0 }])) as JobStats;

const count = (value: unknown): number => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0);

/** Popularité des métiers, gardée sur le disque du serveur. Seuls les humains comptent : les bots n'ont aucun goût. */
export class JobStatsFile {
  readonly stats: JobStats;

  constructor(private readonly path: string) {
    this.stats = this.load();
  }

  add(kind: 'picks' | 'wins', jobs: readonly JobId[]): void {
    if (jobs.length === 0) return;
    for (const job of jobs) this.stats[job][kind]++;
    try {
      // Écriture puis renommage : une coupure au mauvais moment ne laisse pas un fichier à moitié plein.
      mkdirSync(dirname(this.path), { recursive: true });
      writeFileSync(`${this.path}.tmp`, JSON.stringify(this.stats, null, 2));
      renameSync(`${this.path}.tmp`, this.path);
    } catch (error) {
      console.warn(`Statistiques non enregistrées : ${(error as Error).message}`);
    }
  }

  private load(): JobStats {
    const stats = emptyJobStats();
    try {
      const saved = JSON.parse(readFileSync(this.path, 'utf8')) as Record<string, { picks?: unknown; wins?: unknown } | undefined>;
      for (const { id } of JOBS) stats[id] = { picks: count(saved[id]?.picks), wins: count(saved[id]?.wins) };
    } catch {
      // Premier lancement, ou fichier abîmé : on repart de zéro.
    }
    return stats;
  }
}
