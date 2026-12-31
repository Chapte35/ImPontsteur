import type { FxKind } from '@pont/shared';

/** Gain de la rivière quand l'ambiance est à fond. */
const RIVER_GAIN = 0.1;

/** Tous les bruitages sont synthétisés : aucun fichier à charger, aucune licence à vérifier. */
class SoundBoard {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private river: GainNode | null = null;
  private levels = { volume: 0.5, ambience: 0.5 };

  /** À appeler depuis un clic : les navigateurs refusent le son avant. */
  start(): void {
    if (this.context) return;
    const context = new AudioContext();
    this.context = context;
    this.master = context.createGain();
    this.master.connect(context.destination);
    this.noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.playRiver();
    this.setLevels(this.levels);
  }

  /** Volumes entre 0 et 1. Retenus même si le son n'a pas encore démarré. */
  setLevels(levels: { volume: number; ambience: number }): void {
    this.levels = levels;
    if (this.master) this.master.gain.value = levels.volume;
    if (this.river) this.river.gain.value = levels.ambience * RIVER_GAIN;
  }

  /** Sortie audio partagée avec la musique, null avant le premier clic. */
  get output(): { context: AudioContext; destination: AudioNode } | null {
    return this.context && this.master ? { context: this.context, destination: this.master } : null;
  }

  /** `volume` entre 0 et 1, selon la distance à la caméra. */
  play(kind: FxKind, volume: number): void {
    if (volume < 0.03) return;
    const jitter = 0.92 + Math.random() * 0.16;
    switch (kind) {
      case 'hammer':
        this.tone(1450 * jitter, 700, 0.09, 0.35 * volume, 'square');
        this.burst(3200, 0.05, 0.5 * volume);
        break;
      case 'bolted':
        this.tone(620, 620, 0.09, 0.3 * volume, 'triangle');
        this.tone(930, 930, 0.18, 0.3 * volume, 'triangle', 0.08);
        break;
      case 'unbolted':
        this.tone(700, 180, 0.35, 0.35 * volume, 'sawtooth');
        break;
      case 'pickup':
        this.tone(260 * jitter, 420, 0.1, 0.25 * volume, 'triangle');
        break;
      case 'place':
        this.tone(150 * jitter, 60, 0.22, 0.9 * volume, 'sine');
        this.burst(700, 0.14, 0.7 * volume);
        break;
      case 'snap':
        this.burst(2600, 0.3, 1 * volume);
        this.tone(220, 45, 0.7, 0.8 * volume, 'sawtooth');
        break;
      case 'crash':
        this.burst(420, 0.6, 0.7 * volume);
        break;
      case 'explosion':
        this.burst(260, 1.6, 1.6 * volume);
        this.tone(95, 28, 1.2, 1.2 * volume, 'sine');
        break;
      case 'crank':
        this.tone(210 * jitter, 150, 0.07, 0.3 * volume, 'square');
        this.tone(260 * jitter, 180, 0.07, 0.25 * volume, 'square', 0.12);
        break;
      case 'shove':
        this.tone(130, 45, 0.25, 0.9 * volume, 'sine');
        this.burst(900, 0.18, 0.8 * volume);
        break;
      case 'rally':
        [392, 392, 587].forEach((note, i) => this.tone(note, note, 0.16, 0.35 * volume, 'sawtooth', i * 0.12));
        break;
      case 'leap':
        this.tone(240, 720, 0.28, 0.4 * volume, 'triangle');
        break;
      case 'lock':
        this.tone(880, 880, 0.06, 0.35 * volume, 'square');
        this.tone(440, 440, 0.12, 0.35 * volume, 'square', 0.08);
        break;
      case 'highfive':
        this.burst(3600, 0.09, 1.2 * volume);
        this.tone(880, 1320, 0.2, 0.35 * volume, 'triangle', 0.05);
        break;
      case 'rescue':
        this.burst(1300, 0.4, 0.7 * volume, 400);
        [523, 784].forEach((note, i) => this.tone(note, note, 0.16, 0.35 * volume, 'triangle', 0.1 + i * 0.12));
        break;
      case 'throw':
        this.tone(180, 640, 0.3, 0.5 * volume, 'sawtooth');
        break;
      case 'meal':
        [392, 494, 587, 784].forEach((note, i) => this.tone(note, note, 0.13, 0.3 * volume, 'triangle', i * 0.07));
        this.burst(5200, 0.5, 0.25 * volume, 2600);
        break;
      case 'order':
        this.tone(1180, 1180, 0.12, 0.3 * volume, 'sine');
        this.tone(1570, 1570, 0.2, 0.3 * volume, 'sine', 0.1);
        break;
      case 'drink':
        [0, 0.13, 0.26].forEach((delay) => this.tone(260 * jitter, 150, 0.1, 0.45 * volume, 'sine', delay));
        break;
      case 'toast':
        this.tone(2300, 2200, 0.35, 0.35 * volume, 'sine');
        this.tone(3100, 3000, 0.25, 0.25 * volume, 'sine', 0.02);
        break;
      case 'puff':
        this.burst(900, 0.9, 0.45 * volume, 2400);
        break;
      case 'slam':
        this.tone(130, 50, 0.2, 1 * volume, 'sine');
        this.burst(800, 0.12, 0.8 * volume);
        break;
      case 'horn':
        this.tone(174, 174, 0.9, 0.5 * volume, 'sawtooth');
        this.tone(220, 220, 0.9, 0.4 * volume, 'sawtooth');
        break;
      case 'weld':
        this.burst(7000, 0.16, 0.35 * volume, 4200);
        break;
      case 'jukebox':
        this.tone(660 * jitter, 990, 0.12, 0.3 * volume, 'square');
        break;
      case 'poof':
        this.burst(1300, 0.18, 0.3 * volume);
        break;
      case 'party':
        this.tone(520 * jitter, 1040, 0.16, 0.3 * volume, 'triangle');
        this.tone(780 * jitter, 1560, 0.2, 0.28 * volume, 'triangle', 0.1);
        this.burst(4200, 0.12, 0.25 * volume);
        break;
      case 'chop':
        this.tone(230 * jitter, 90, 0.09, 0.7 * volume, 'triangle');
        this.burst(1500, 0.06, 0.5 * volume);
        break;
      case 'timber':
        this.burst(900, 1.3, 0.8 * volume, 160);
        this.tone(140, 38, 1.1, 0.6 * volume, 'sawtooth');
        break;
      case 'saw':
        this.tone(520 * jitter, 430, 0.3, 0.22 * volume, 'sawtooth');
        this.burst(5200, 0.28, 0.25 * volume);
        break;
      case 'cannon':
        this.burst(520, 0.9, 1.5 * volume);
        this.tone(120, 32, 0.6, 1.1 * volume, 'sine');
        break;
      case 'fill':
        this.burst(620, 0.35, 0.6 * volume);
        break;
      case 'boing':
        this.tone(170, 620, 0.26, 0.5 * volume, 'sine');
        break;
      case 'goal':
        [659, 784, 988, 1319].forEach((note, i) => this.tone(note, note, 0.2, 0.32 * volume, 'square', i * 0.09));
        break;
      case 'slip':
        this.tone(900, 260, 0.4, 0.4 * volume, 'sine');
        break;
      case 'splash':
        this.burst(1100, 0.8, 0.8 * volume, 300);
        break;
      case 'ring':
        // Une vraie sonnerie de téléphone fixe. Les plus jeunes demanderont.
        [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35].forEach((delay, i) => this.tone(i % 2 ? 1480 : 1170, i % 2 ? 1480 : 1170, 0.06, 0.3 * volume, 'square', delay));
        break;
      case 'gull':
        [0, 0.22, 0.4].forEach((delay, i) => this.tone(1250 * jitter - i * 90, 760, 0.2, 0.35 * volume, 'sawtooth', delay));
        break;
      case 'hook':
        this.tone(900 * jitter, 620, 0.1, 0.4 * volume, 'square');
        this.burst(2400, 0.08, 0.5 * volume);
        break;
      case 'flash':
        this.burst(6000, 0.05, 0.6 * volume);
        this.tone(2400, 3400, 0.35, 0.12 * volume, 'sine', 0.05);
        break;
      case 'bounce':
        this.tone(140, 420, 0.18, 0.4 * volume, 'sine');
        break;
      case 'teleport':
        this.tone(200, 1600, 0.35, 0.35 * volume, 'triangle');
        this.tone(1600, 300, 0.3, 0.25 * volume, 'sine', 0.3);
        break;
      case 'cheer':
        [523, 659, 784, 1047].forEach((note, i) => this.tone(note, note, 0.25, 0.3 * volume, 'triangle', i * 0.11));
        break;
    }
  }

  /** Gémissement du métal pendant le test, de plus en plus aigu quand ça va casser. */
  creak(stress: number): void {
    this.tone(90 + stress * 160, 60 + stress * 90, 0.35, 0.08 + stress * 0.22, 'sawtooth');
  }

  private playRiver(): void {
    if (!this.context || !this.master || !this.noise) return;
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    const gain = this.context.createGain();
    this.river = gain;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
  }

  private tone(from: number, to: number, seconds: number, volume: number, type: OscillatorType, delay = 0): void {
    if (!this.context || !this.master) return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
    oscillator.connect(this.envelope(start, seconds, volume));
    oscillator.start(start);
    oscillator.stop(start + seconds);
  }

  private burst(cutoff: number, seconds: number, volume: number, endCutoff = cutoff * 0.4): void {
    if (!this.context || !this.noise) return;
    const start = this.context.currentTime;
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, start);
    filter.frequency.exponentialRampToValueAtTime(endCutoff, start + seconds);
    source.connect(filter).connect(this.envelope(start, seconds, volume));
    source.start(start, Math.random());
    source.stop(start + seconds);
  }

  private envelope(start: number, seconds: number, volume: number): GainNode {
    if (!this.context || !this.master) throw new Error('Audio non démarré');
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(Math.max(0.0001, volume), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    gain.connect(this.master);
    return gain;
  }
}

export const sounds = new SoundBoard();
