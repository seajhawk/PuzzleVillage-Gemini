import type { AudioConfig } from '../config/types';

// Pentatonic C major scale frequencies from C5 upwards for escalating chain chimes
const PENTATONIC_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
  1567.98,// G6
  1760.0, // A6
  2093.0, // C7
];

// Gentle medieval Dorian folk progression (Dm - C - F - Am) in Hz
const LUTE_CHORDS: readonly number[][] = [
  [293.66, 349.23, 440.0, 523.25], // Dm7
  [261.63, 329.63, 392.0, 523.25], // C
  [220.0, 261.63, 349.23, 440.0],  // F/A
  [220.0, 261.63, 329.63, 392.0],  // Am7
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private config: AudioConfig;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;

  constructor(initialConfig: AudioConfig) {
    this.config = { ...initialConfig };
  }

  updateConfig(next: AudioConfig): void {
    const prevMusicActive = !this.config.masterMute && this.config.musicVolume > 0.01;
    this.config = { ...next };
    const nextMusicActive = !this.config.masterMute && this.config.musicVolume > 0.01;

    if (!nextMusicActive) {
      this.stopAmbientMusic();
    } else if (!prevMusicActive && this.ctx && this.ctx.state === 'running') {
      this.startAmbientMusic();
    }
  }

  /** Must be called from a user pointer/key gesture to unlock Web Audio. */
  unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        if (!this.config.masterMute && this.config.musicVolume > 0.01) {
          this.startAmbientMusic();
        }
      });
    } else if (!this.config.masterMute && this.config.musicVolume > 0.01) {
      this.startAmbientMusic();
    }
  }

  private getSfxGain(): number {
    if (this.config.masterMute) return 0;
    return Math.max(0, Math.min(1, this.config.sfxVolume));
  }

  private getMusicGain(): number {
    if (this.config.masterMute) return 0;
    return Math.max(0, Math.min(1, this.config.musicVolume));
  }

  private ensureReady(): AudioContext | null {
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    endFreq?: number,
  ): void {
    const ctx = this.ensureReady();
    if (!ctx || volume <= 0.001) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, filterType: BiquadFilterType, volume: number, delay = 0): void {
    const ctx = this.ensureReady();
    if (!ctx || volume <= 0.001) return;

    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime + delay);

    const gain = ctx.createGain();
    const now = ctx.currentTime + delay;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playChainStep(stepIndex: number): void {
    const vol = this.getSfxGain() * 0.22;
    if (vol <= 0) return;
    const freq = PENTATONIC_HZ[Math.min(stepIndex, PENTATONIC_HZ.length - 1)];
    this.playTone(freq, 0.14, 'triangle', vol);
    this.playTone(freq * 2, 0.07, 'sine', vol * 0.35);
  }

  playChainBacktrack(): void {
    const vol = this.getSfxGain() * 0.14;
    if (vol <= 0) return;
    this.playTone(360, 0.08, 'triangle', vol, 0, 240);
  }

  playChainPop(length: number, evolved: boolean, isMine: boolean): void {
    const vol = this.getSfxGain() * 0.2;
    if (vol <= 0) return;
    const count = Math.min(length, 8);
    for (let i = 0; i < count; i++) {
      const f = PENTATONIC_HZ[Math.min(i, PENTATONIC_HZ.length - 1)] * (isMine ? 0.92 : 1.0);
      this.playTone(f, 0.11, isMine ? 'square' : 'triangle', vol * (isMine ? 0.45 : 0.85), i * 0.035);
    }
    if (evolved) {
      const baseDelay = count * 0.035;
      this.playTone(1046.5, 0.22, 'sine', vol * 0.7, baseDelay);
      this.playTone(1318.51, 0.26, 'sine', vol * 0.65, baseDelay + 0.06);
      this.playTone(1567.98, 0.32, 'triangle', vol * 0.7, baseDelay + 0.12);
    }
  }

  playPickaxe(): void {
    const vol = this.getSfxGain() * 0.25;
    if (vol <= 0) return;
    this.playTone(1680, 0.09, 'square', vol * 0.4, 0, 920);
    this.playNoise(0.08, 1200, 'bandpass', vol * 0.7, 0.02);
  }

  playBomb(): void {
    const vol = this.getSfxGain() * 0.35;
    if (vol <= 0) return;
    this.playTone(115, 0.42, 'sawtooth', vol * 0.75, 0, 32);
    this.playNoise(0.45, 320, 'lowpass', vol * 0.95, 0);
  }

  playChestOpen(mega = false): void {
    const vol = this.getSfxGain() * 0.24;
    if (vol <= 0) return;
    const notes = mega ? [523.25, 659.25, 783.99, 1046.5, 1318.51] : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.26, 'triangle', vol, idx * 0.065);
    });
  }

  playHazardHit(defeated: boolean): void {
    const vol = this.getSfxGain() * 0.22;
    if (vol <= 0) return;
    this.playNoise(0.1, 650, 'bandpass', vol * 0.7);
    this.playTone(defeated ? 440 : 210, 0.14, 'sawtooth', vol * 0.4, 0, defeated ? 660 : 120);
  }

  playSwoosh(): void {
    const vol = this.getSfxGain() * 0.22;
    if (vol <= 0) return;
    this.playNoise(0.28, 1100, 'bandpass', vol * 0.75);
    this.playTone(320, 0.22, 'sine', vol * 0.3, 0, 680);
  }

  playCoin(): void {
    const vol = this.getSfxGain() * 0.2;
    if (vol <= 0) return;
    this.playTone(1318.51, 0.11, 'sine', vol, 0);
    this.playTone(1760.0, 0.18, 'sine', vol * 0.9, 0.065);
  }

  playBuild(): void {
    const vol = this.getSfxGain() * 0.26;
    if (vol <= 0) return;
    this.playTone(150, 0.09, 'triangle', vol, 0, 75);
    this.playTone(165, 0.09, 'triangle', vol, 0.12, 82);
    this.playTone(523.25, 0.22, 'triangle', vol * 0.7, 0.22);
    this.playTone(659.25, 0.26, 'triangle', vol * 0.7, 0.29);
    this.playTone(783.99, 0.32, 'triangle', vol * 0.8, 0.36);
  }

  playFanfare(): void {
    const vol = this.getSfxGain() * 0.26;
    if (vol <= 0) return;
    const notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.playTone(f, 0.34, 'triangle', vol, i * 0.08);
      this.playTone(f * 0.5, 0.3, 'sine', vol * 0.45, i * 0.08);
    });
  }

  playUiClick(): void {
    const vol = this.getSfxGain() * 0.12;
    if (vol <= 0) return;
    this.playTone(520, 0.05, 'triangle', vol, 0, 420);
  }

  playError(): void {
    const vol = this.getSfxGain() * 0.18;
    if (vol <= 0) return;
    this.playTone(190, 0.12, 'sawtooth', vol * 0.5, 0, 140);
  }

  startAmbientMusic(): void {
    if (this.musicTimer !== null) return;
    if (this.getMusicGain() <= 0.01) return;

    const pluckNote = () => {
      const vol = this.getMusicGain() * 0.14;
      if (vol <= 0.002 || !this.ctx || this.ctx.state !== 'running') return;
      const chordIdx = Math.floor(this.musicStep / 4) % LUTE_CHORDS.length;
      const noteIdx = this.musicStep % 4;
      const pattern = [0, 2, 1, 3];
      const freq = LUTE_CHORDS[chordIdx][pattern[noteIdx]];
      this.playTone(freq, 0.65, 'triangle', vol);
      if (noteIdx === 0) {
        this.playTone(LUTE_CHORDS[chordIdx][0] * 0.5, 1.1, 'sine', vol * 0.55);
      }
      this.musicStep++;
    };

    pluckNote();
    this.musicTimer = setInterval(pluckNote, 580);
  }

  stopAmbientMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  destroy(): void {
    this.stopAmbientMusic();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
