import type { Controls, InputSource } from './InputSource';

const furthest = (a: number, b: number): number => (Math.abs(a) >= Math.abs(b) ? a : b);

/** Plusieurs périphériques à la fois : on peut poser la manette et finir au clavier sans rien régler. */
export class CombinedSource implements InputSource {
  constructor(private readonly sources: readonly InputSource[]) {}

  attach(element: HTMLElement): () => void {
    const detach = this.sources.map((source) => source.attach(element));
    return () => detach.forEach((stop) => stop());
  }

  read(): Controls {
    return this.sources.map((source) => source.read()).reduce((a, b) => ({
      strafe: furthest(a.strafe, b.strafe),
      forward: furthest(a.forward, b.forward),
      jump: a.jump || b.jump,
      use: a.use || b.use,
      inspect: a.inspect || b.inspect,
      sabotage: a.sabotage || b.sabotage,
      drop: a.drop || b.drop,
      ability: a.ability || b.ability,
      emote: a.emote || b.emote,
      lookYaw: a.lookYaw + b.lookYaw,
      lookPitch: a.lookPitch + b.lookPitch,
    }));
  }
}
