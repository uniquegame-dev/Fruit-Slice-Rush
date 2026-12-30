import { FRUIT_CATALOG, type FruitKind } from './types';

const MUTE_STORAGE_KEY = 'fruit-slice-rush:muted';
const MAX_ACTIVE_VOICES = 14;
const SLICE_COOLDOWN_MS = 35;

/**
 * Lightweight procedural Web Audio synthesizer for blade swooshes,
 * juicy fruit slices, critical chimes, combos, rotten squelches,
 * bomb explosions, misses, and game over cues.
 */
export class SoundEffects {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private activeVoices = 0;
  private lastSliceSoundAt = 0;

  constructor() {
    this.muted = this.readStoredMute();
  }

  private readStoredMute(): boolean {
    try {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.buildNoiseBuffer();
    } catch {
      this.ctx = null;
    }
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume(): void {
    if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  destroy(): void {
    this.activeVoices = 0;
    this.noiseBuffer = null;
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      ctx.close().catch(() => {});
    }
  }

  private trackVoice(src: AudioScheduledSourceNode, ...nodes: AudioNode[]): void {
    this.activeVoices += 1;
    let released = false;
    src.onended = () => {
      if (released) return;
      released = true;
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        src.disconnect();
      } catch {
        // Ignore disconnect errors after context close.
      }
      for (let i = 0; i < nodes.length; i++) {
        try {
          nodes[i].disconnect();
        } catch {
          // Ignore disconnect errors after context close.
        }
      }
    };
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const length = Math.floor(this.ctx.sampleRate * 0.55);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  playSwoosh(speed: number): void {
    if (
      this.muted ||
      !this.ctx ||
      !this.noiseBuffer ||
      this.ctx.state !== 'running' ||
      this.activeVoices >= MAX_ACTIVE_VOICES
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const intensity = Math.min(1, Math.max(0.25, speed / 2200));

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400 + intensity * 1200, now);
    filter.frequency.exponentialRampToValueAtTime(380, now + 0.14);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08 * intensity, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    this.trackVoice(src, filter, gain);
    src.start(now);
    src.stop(now + 0.16);
  }

  playSlice(kind: FruitKind, comboCount = 1): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const msNow = performance.now();
    if (msNow - this.lastSliceSoundAt < SLICE_COOLDOWN_MS) return;
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return;
    this.lastSliceSoundAt = msNow;

    const now = this.ctx.currentTime;
    const spec = FRUIT_CATALOG[kind];
    const jitter = 0.92 + Math.random() * 0.16;
    const basePitch = spec.pitchFactor * jitter;

    if (this.noiseBuffer && this.activeVoices < MAX_ACTIVE_VOICES - 1) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1900 * basePitch, now);
      filter.frequency.exponentialRampToValueAtTime(520 * basePitch, now + 0.11);
      filter.Q.value = 1.1;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.2, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      src.connect(filter).connect(gain).connect(this.ctx.destination);
      this.trackVoice(src, filter, gain);
      src.start(now);
      src.stop(now + 0.14);
    }

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const startFreq = 420 * basePitch * Math.min(1.45, 1 + (comboCount - 1) * 0.08);
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.36, now + 0.1);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.18, now + 0.01);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(oscGain).connect(this.ctx.destination);
    this.trackVoice(osc, oscGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Crisp golden shimmer chime for a precision center cut. */
  playCritical(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [880, 1318.5, 1760];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.032;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12 - idx * 0.025, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      osc.connect(gain).connect(this.ctx.destination);
      this.trackVoice(osc, gain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  /** Rising chord chime played once when a combo bonus is awarded. */
  playCombo(comboCount: number): void {
    if (
      this.muted ||
      !this.ctx ||
      this.ctx.state !== 'running' ||
      this.activeVoices >= MAX_ACTIVE_VOICES
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const root = 523.25 * Math.min(1.5, 1 + (comboCount - 2) * 0.1);
    const notes = [root, root * 1.25, root * 1.5];

    notes.forEach((freq, idx) => {
      if (!this.ctx || this.activeVoices >= MAX_ACTIVE_VOICES) return;
      const t = now + idx * 0.045;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      osc.connect(gain).connect(this.ctx.destination);
      this.trackVoice(osc, gain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** Dull sour squelch when slicing a rotten fruit. */
  playRotten(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.22);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.22);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(filter).connect(gain).connect(this.ctx.destination);
    this.trackVoice(osc, filter, gain);
    osc.start(now);
    osc.stop(now + 0.28);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const nFilter = this.ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.setValueAtTime(520, now);
      nFilter.frequency.exponentialRampToValueAtTime(200, now + 0.16);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.14, now + 0.015);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      src.connect(nFilter).connect(nGain).connect(this.ctx.destination);
      this.trackVoice(src, nFilter, nGain);
      src.start(now);
      src.stop(now + 0.2);
    }
  }

  /** Deep sub-boom and crackling roar for fatal bomb detonation. */
  playExplosion(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Low pitch-drop boom.
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.52);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.36, now + 0.015);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    sub.connect(subGain).connect(this.ctx.destination);
    this.trackVoice(sub, subGain);
    sub.start(now);
    sub.stop(now + 0.6);

    // Filtered noise blast.
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.48);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.3, now + 0.012);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

      src.connect(filter).connect(nGain).connect(this.ctx.destination);
      this.trackVoice(src, filter, nGain);
      src.start(now);
      src.stop(now + 0.54);
    }
  }

  playNewBest(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.07;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

      osc.connect(gain).connect(this.ctx.destination);
      this.trackVoice(osc, gain);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  playMiss(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.22);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(filter).connect(gain).connect(this.ctx.destination);
    this.trackVoice(osc, filter, gain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playGameOver(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [330, 277.18, 220];

    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const start = now + idx * 0.11;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, start + 0.28);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);

      osc.connect(gain).connect(this.ctx.destination);
      this.trackVoice(osc, gain);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  playCountdownTick(isGo: boolean): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = isGo ? 'triangle' : 'sine';
    const freq = isGo ? 880 : 523.25;
    osc.frequency.setValueAtTime(freq, now);
    if (isGo) {
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.14);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isGo ? 0.16 : 0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.28 : 0.16));

    osc.connect(gain).connect(this.ctx.destination);
    this.trackVoice(osc, gain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.3 : 0.18));
  }

  playStart(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [440, 587.33];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const start = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);

      osc.connect(gain).connect(this.ctx.destination);
      this.trackVoice(osc, gain);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  }

  playPowerUp(kind: 'freeze' | 'frenzy' | 'double-score' | 'shield' | 'extra-time'): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const sequences: Record<typeof kind, number[]> = {
      freeze: [1046.5, 1318.5, 1568],
      frenzy: [440, 587.33, 783.99, 1046.5],
      'double-score': [587.33, 880, 1174.66],
      shield: [392, 523.25, 659.25],
      'extra-time': [659.25, 880, 1318.5],
    };
    const notes = sequences[kind];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.045;
      const osc = this.ctx.createOscillator();
      osc.type = kind === 'freeze' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      osc.connect(gain).connect(this.ctx.destination);
      this.trackVoice(osc, gain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  playShieldBlock(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.22);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain).connect(this.ctx.destination);
    this.trackVoice(osc, gain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playFinalTick(urgent: boolean): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(urgent ? 780 : 540, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(urgent ? 0.09 : 0.055, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain).connect(this.ctx.destination);
    this.trackVoice(osc, gain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playCoin(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [987.77, 1318.51];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc.connect(gain).connect(this.ctx.destination);
      this.trackVoice(osc, gain);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  playLevelUp(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      osc.connect(gain).connect(this.ctx.destination);
      this.trackVoice(osc, gain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }
}
