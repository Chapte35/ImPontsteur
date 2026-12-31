import { sounds } from './sounds';

interface Track {
  name: string;
  /** Durée d'une double croche, en secondes. */
  step: number;
  wave: OscillatorType;
  /** Demi-tons au-dessus de la tonique, null = silence. Une case par double croche. */
  lead: ReadonlyArray<number | null>;
  bass: ReadonlyArray<number | null>;
  root: number;
  /** Une case sur `kick` tape. */
  kick: number;
}

const _ = null;

/** Trois morceaux composés pour l'occasion. Aucun n'a de paroles, et c'est mieux pour tout le monde. */
export const TRACKS: readonly Track[] = [
  {
    name: 'Gavotte du coffreur',
    step: 0.13,
    wave: 'sawtooth',
    root: 293.66,
    kick: 4,
    lead: [0, _, 2, 3, 5, _, 3, 2, 0, _, 0, 2, 3, 2, 0, _, 7, _, 5, 3, 5, _, 3, 2, 3, 2, 0, -2, 0, _, 0, _],
    bass: [-12, _, _, _, -5, _, _, _, -12, _, _, _, -5, _, _, _, -9, _, _, _, -5, _, _, _, -14, _, _, _, -12, _, _, _],
  },
  {
    name: 'Bitume Boogie',
    step: 0.115,
    wave: 'square',
    root: 220,
    kick: 4,
    lead: [_, _, 12, _, 10, 12, _, 7, _, _, 10, _, 7, 5, 3, _, _, _, 5, 7, _, 5, 3, 5, _, 0, 3, _, 5, 3, 0, _],
    bass: [-12, _, -12, _, -8, _, -8, _, -5, _, -5, _, -3, _, -5, _, -7, _, -7, _, -3, _, -3, _, 0, _, -3, _, -5, _, -8, _],
  },
  {
    name: 'Slow de la pause déjeuner',
    step: 0.2,
    wave: 'triangle',
    root: 261.63,
    kick: 8,
    lead: [4, _, _, 7, _, _, 12, _, 11, _, _, 7, _, _, 4, _, 9, _, _, 12, _, _, 9, _, 7, _, _, 5, 4, _, 2, _],
    bass: [-12, _, _, _, -8, _, _, _, -15, _, _, _, -8, _, _, _, -7, _, _, _, -3, _, _, _, -5, _, _, _, -5, _, _, _],
  },
];

const LOOKAHEAD_SECONDS = 0.25;
const TICK_MS = 80;

/** Séquenceur du jukebox : programme les notes un peu en avance, comme n'importe quel musicien sérieux. */
class Jukebox {
  private gain: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private track: Track | null = null;
  private step = 0;
  private nextAt = 0;

  /** 0 = éteint, sinon le numéro du disque. */
  play(number: number): void {
    const track = TRACKS[number - 1] ?? null;
    if (track === this.track) return;
    this.track = track;
    this.step = 0;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (!track) return;
    this.nextAt = 0;
    this.timer = setInterval(() => this.schedule(), TICK_MS);
  }

  setVolume(volume: number): void {
    if (this.gain) this.gain.gain.value = volume;
  }

  private schedule(): void {
    const { output } = sounds;
    if (!output || !this.track) return;
    const { context, destination } = output;
    if (!this.gain) {
      this.gain = context.createGain();
      this.gain.gain.value = 0;
      this.gain.connect(destination);
    }
    if (this.nextAt < context.currentTime) this.nextAt = context.currentTime + 0.05;
    while (this.nextAt < context.currentTime + LOOKAHEAD_SECONDS) {
      const { lead, bass, root, step, wave, kick } = this.track;
      const melody = lead[this.step % lead.length];
      const low = bass[this.step % bass.length];
      if (melody != null) this.note(root * 2 ** (melody / 12), step * 1.7, 0.13, wave);
      if (low != null) this.note(root * 2 ** (low / 12), step * 2.6, 0.24, 'triangle');
      if (this.step % kick === 0) this.note(110, 0.12, 0.5, 'sine', 40);
      this.step++;
      this.nextAt += step;
    }
  }

  private note(frequency: number, seconds: number, volume: number, wave: OscillatorType, endFrequency = frequency): void {
    const { output } = sounds;
    if (!output || !this.gain) return;
    const oscillator = output.context.createOscillator();
    const envelope = output.context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, this.nextAt);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, this.nextAt + seconds);
    envelope.gain.setValueAtTime(volume, this.nextAt);
    envelope.gain.exponentialRampToValueAtTime(0.0001, this.nextAt + seconds);
    oscillator.connect(envelope).connect(this.gain);
    oscillator.start(this.nextAt);
    oscillator.stop(this.nextAt + seconds);
  }
}

export const jukebox = new Jukebox();
