import type { JobId, JobStats } from '@pont/shared';

const total = (stats: JobStats): number => Object.values(stats).reduce((sum, { picks }) => sum + picks, 0);
const percent = (part: number, whole: number): string => `${Math.round((part / whole) * 100)} %`;

/** Popularité d'un métier, tous joueurs confondus depuis l'installation du serveur. */
export function PickRate({ stats, job }: { stats: JobStats; job: JobId }) {
  const all = total(stats);
  if (all === 0) return null;
  return (
    <span className="pick-rate" title="Part des choix de métier">
      {percent(stats[job].picks, all)}
    </span>
  );
}

/** Tableau complet, pour le guide. */
export function JobStatsTable({ stats, names }: { stats: JobStats; names: ReadonlyArray<{ id: JobId; name: string }> }) {
  const all = total(stats);
  if (all === 0) return <p>Aucune partie jouée sur ce serveur pour l’instant. Les chiffres arrivent dès la première.</p>;
  const rows = names.map(({ id, name }) => ({ id, name, ...stats[id] })).sort((a, b) => b.picks - a.picks);
  return (
    <table className="job-stats">
      <thead>
        <tr>
          <th scope="col">Métier</th>
          <th scope="col">Choisi</th>
          <th scope="col">Victoires</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ id, name, picks, wins }) => (
          <tr key={id}>
            <th scope="row">{name}</th>
            <td>
              <i style={{ width: `${(picks / all) * 100}%` }} />
              {percent(picks, all)} ({picks})
            </td>
            <td>{picks === 0 ? 'jamais tenté' : percent(wins, picks)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
