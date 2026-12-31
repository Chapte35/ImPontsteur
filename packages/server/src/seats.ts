import { randomUUID } from 'node:crypto';

/**
 * Garde la place de ceux qui perdent la connexion : un téléphone qu'on verrouille ou un appel entrant
 * ne doit pas faire disparaître l'imposteur. Le jeton n'est connu que du navigateur du joueur.
 */
export class Seats {
  private readonly ids = new Map<string, string>();
  private readonly timers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly onExpire: (id: string) => void) {}

  /** Donne une place : la même qu'avant si le jeton est connu. */
  claim(token: string): { id: string; isReturning: boolean } {
    const known = this.ids.get(token);
    if (known) {
      clearTimeout(this.timers.get(known));
      this.timers.delete(known);
      return { id: known, isReturning: true };
    }
    const id = randomUUID();
    this.ids.set(token, id);
    return { id, isReturning: false };
  }

  /** Le joueur est parti. S'il n'est pas revenu à temps, la place est rendue. */
  leave(id: string, graceMs: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.set(
      id,
      setTimeout(() => {
        this.release(id);
        this.onExpire(id);
      }, graceMs),
    );
  }

  release(id: string): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    for (const [token, owner] of this.ids) if (owner === id) this.ids.delete(token);
  }
}
