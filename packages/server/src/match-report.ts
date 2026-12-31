import type { LogEntry, MatchResult } from '@pont/shared';
import type { Person, Stats } from './person';

/** Le meilleur dans une catégorie, si quelqu'un y a fait quelque chose. */
function award(
  people: Person[],
  title: string,
  key: keyof Stats,
  detail: (count: number) => string,
): MatchResult['awards'] {
  const best = [...people].sort((a, b) => b.stats[key] - a.stats[key])[0];
  if (!best || best.stats[key] === 0) return [];
  return [{ title, name: best.info.name, detail: detail(best.stats[key]) }];
}

const plural = (count: number, word: string): string => `${count} ${word}${count > 1 ? 's' : ''}`;

interface Outcome {
  success: boolean;
  /** Trop de convois à l'eau : la partie s'est arrêtée avant le dernier. */
  isShutDown: boolean;
  secrets: MatchResult['secrets'];
}

export function createReport(people: Person[], { success, isShutDown, secrets }: Outcome, log: LogEntry[]): MatchResult {
  const headline = success
    ? 'Le dernier convoi est livré. Le pont tient, on ne sait pas comment.'
    : isShutDown
      ? 'Deux convois à l’eau, la mairie ferme le chantier. Le troisième a pris le ferry.'
    : people.some((person) => person.isImpostor)
      ? 'Le dernier convoi gît dans la rivière. Quelqu’un est très content.'
      : 'Le dernier convoi gît dans la rivière. Et cette fois, impossible d’accuser un traître.';
  return {
    winner: success ? 'builders' : 'impostors',
    headline,
    impostors: people.filter((person) => person.isImpostor).map((person) => person.info.name),
    awards: [
      ...award(people, 'Bête de somme', 'placed', (count) => plural(count, 'pièce') + ` posée${count > 1 ? 's' : ''}`),
      ...award(people, 'Clé à molette d’or', 'bolted', (count) => plural(count, 'fixation') + ` réussie${count > 1 ? 's' : ''}`),
      ...award(people, 'Le parano', 'inspected', (count) => plural(count, 'inspection')),
      ...award(people, 'Passager clandestin', 'rides', (count) => plural(count, 'convoi') + ` emprunté${count > 1 ? 's' : ''}`),
      ...award(people, 'Maître-nageur', 'rescues', (count) => plural(count, 'collègue') + ` repêché${count > 1 ? 's' : ''}`),
      ...award(people, 'Champion de plongeon', 'falls', (count) => plural(count, 'chute')),
      ...award(people, 'Ennemi des mouettes', 'gulls', (count) => plural(count, 'mouette') + ` chassée${count > 1 ? 's' : ''}`),
    ],
    secrets,
    log,
  };
}
