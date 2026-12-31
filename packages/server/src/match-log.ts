import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { BiomeId, BlueprintId, BridgeSize, MatchResult, MatchSettings, MondayRuleId, SabotageId, VehicleId } from '@pont/shared';

export interface DayRecord {
  day: number;
  convoy: VehicleId;
  hasCrossed: boolean;
  /** Temps qui restait au lancement du test. */
  secondsLeft: number;
  sabotages: SabotageId[];
  falls: number;
  brokenJoints: number;
  /** Null quand il n'y a pas eu de vote : dernier jour, ou pas assez de monde. */
  votes: { right: number; wrong: number; blank: number } | null;
}

/** Une partie terminée. Aucun nom, aucune adresse : on règle le jeu, on ne fiche pas les copains. */
export interface MatchRecord {
  humans: number;
  bots: number;
  impostors: number;
  blueprint: BlueprintId;
  biome: BiomeId;
  size: BridgeSize;
  settings: MatchSettings;
  winner: MatchResult['winner'];
  mondayRules: MondayRuleId[][];
  days: DayRecord[];
}

/** Journal des parties : une ligne JSON par partie, à relire pour équilibrer le jeu sur du réel. */
export class MatchLog {
  constructor(private readonly path: string) {}

  append(record: MatchRecord): void {
    try {
      mkdirSync(dirname(this.path), { recursive: true });
      appendFileSync(this.path, `${JSON.stringify({ endedAt: new Date().toISOString(), ...record })}\n`);
    } catch (error) {
      console.warn(`Partie non enregistrée : ${(error as Error).message}`);
    }
  }
}
