import type { GameMode } from './types';

// Gentle cozy melody patterns (MIDI note numbers, 0 = rest) per location
const MELODIES: Record<GameMode, { bpmMs: number; melody: number[]; bass: number[] }> = {
  avatar: {
    bpmMs: 480,
    melody: [67, 72, 76, 74, 72, 69, 67, 0, 69, 72, 74, 76, 72, 0, 74, 0],
    bass: [48, 0, 55, 0, 53, 0, 55, 0, 57, 0, 53, 0, 55, 0, 48, 0],
  },
  town: {
    bpmMs: 430,
    melody: [64, 67, 72, 74, 76, 74, 72, 69, 67, 72, 71, 69, 67, 0, 64, 0, 69, 72, 76, 79, 76, 74, 72, 69, 74, 72, 71, 67, 72, 0, 0, 0],
    bass: [48, 0, 55, 0, 57, 0, 53, 0, 48, 0, 55, 0, 48, 0, 55, 0, 53, 0, 48, 0, 50, 0, 55, 0, 53, 0, 55, 0, 48, 0, 48, 0],
  },
  cakes: {
    bpmMs: 450,
    // Warm French patisserie waltz feel
    melody: [72, 76, 79, 76, 74, 72, 69, 72, 74, 77, 76, 74, 72, 0, 71, 69, 67, 72, 76, 79, 77, 74, 72, 69, 74, 72, 71, 72, 0, 0],
    bass: [48, 55, 55, 53, 57, 57, 50, 55, 55, 48, 55, 55, 48, 55, 55, 48, 55, 55, 53, 57, 57, 55, 59, 59, 48, 55, 55, 48, 0, 0],
  },
  bookshop: {
    bpmMs: 560,
    // Calm acoustic library chimes
    melody: [69, 72, 76, 0, 74, 72, 69, 0, 65, 69, 72, 0, 71, 67, 64, 0],
    bass: [45, 0, 52, 0, 48, 0, 55, 0, 41, 0, 48, 0, 43, 0, 40, 0],
  },
  exchange: {
    bpmMs: 410,
    // Brisk refined parlor pulse
    melody: [67, 71, 74, 79, 76, 74, 71, 74, 72, 76, 74, 71, 69, 72, 71, 67],
    bass: [43, 0, 50, 0, 48, 0, 55, 0, 45, 0, 52, 0, 50, 0, 43, 0],
  },
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;
  public musicMuted = false;

  private ambientMode: GameMode = 'avatar';
  private musicTimer: number | null = null;
  private musicStep = 0;

  public unlock() {
    this.ensureContext(true);
    this.ensureMusicLoop();
  }

  public setMuted(val: boolean) {
    this.muted = val;
    if (val) {
      this.stopMusic();
    } else {
      this.ensureContext(true);
      this.ensureMusicLoop();
    }
  }

  public setMusicMuted(val: boolean) {
    this.musicMuted = val;
    if (val) {
      this.stopMusic();
    } else {
      this.ensureContext(true);
      this.ensureMusicLoop();
    }
  }

  public setAmbientScene(mode: GameMode) {
    if (this.ambientMode === mode && this.musicTimer !== null) return;
    this.ambientMode = mode;
    this.musicStep = 0;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.ensureMusicLoop();
  }

  public stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private ensureMusicLoop() {
    if (typeof window === 'undefined' || this.muted || this.musicMuted) return;
    if (this.musicTimer !== null) return;
    const pattern = MELODIES[this.ambientMode];
    this.musicTimer = window.setInterval(() => {
      if (this.muted || this.musicMuted) return;
      const ctx = this.ensureContext(false);
      if (!ctx || ctx.state !== 'running') return;
      const active = MELODIES[this.ambientMode];
      const idx = this.musicStep % active.melody.length;
      const mel = active.melody[idx];
      const bas = active.bass[idx % active.bass.length];
      this.musicStep += 1;

      if (mel > 0) {
        this.playMusicNote(midiToHz(mel), 0.36, 'triangle', 0.026);
      }
      if (bas > 0) {
        this.playMusicNote(midiToHz(bas), 0.48, 'sine', 0.022);
      }
    }, pattern.bpmMs);
  }

  private ensureContext(allowCreate = true): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && allowCreate && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && allowCreate) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playMusicNote(freq: number, duration: number, type: OscillatorType, volume: number) {
    const ctx = this.ctx;
    if (!ctx || this.muted || this.musicMuted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(type === 'triangle' ? 1450 : 620, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.028);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
    slideTo?: number
  ) {
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  private playNoise(
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    volume = 0.06,
    delay = 0
  ) {
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public click() {
    this.playTone(540, 0.06, 'triangle', 0.08, 0, 380);
  }

  public pop() {
    this.playTone(320, 0.09, 'sine', 0.14, 0, 620);
  }

  public woodClack() {
    this.playTone(260, 0.07, 'triangle', 0.12, 0, 140);
  }

  public flip() {
    this.playTone(410, 0.11, 'sine', 0.09, 0, 580);
  }

  public conveyorStep() {
    this.playTone(190, 0.08, 'sine', 0.07, 0, 230);
    this.playNoise(0.09, 'bandpass', 520, 0.025, 0.01);
  }

  public footstep(surface: 'wood' | 'grass' | 'cobble' = 'cobble') {
    if (surface === 'grass') {
      this.playNoise(0.075, 'lowpass', 720, 0.032);
      this.playTone(95 + Math.random() * 20, 0.05, 'sine', 0.03, 0, 65);
    } else if (surface === 'wood') {
      this.playTone(145 + Math.random() * 25, 0.055, 'triangle', 0.048, 0, 82);
    } else {
      this.playTone(185 + Math.random() * 30, 0.045, 'triangle', 0.044, 0, 105);
      this.playNoise(0.04, 'highpass', 1400, 0.014);
    }
  }

  public ingredientAdd(kind: string) {
    if (kind === 'shape') {
      this.playTone(640, 0.11, 'triangle', 0.09, 0, 480);
      this.playTone(980, 0.08, 'sine', 0.05, 0.015, 740);
    } else if (kind === 'batter') {
      this.playTone(240, 0.14, 'sine', 0.09, 0, 390);
      this.playNoise(0.14, 'bandpass', 900, 0.035, 0.02);
    } else if (kind === 'icing' || kind === 'pattern') {
      this.playNoise(0.16, 'bandpass', 1500, 0.032);
      this.playTone(380, 0.14, 'sine', 0.07, 0, 540);
    } else if (kind === 'topping') {
      for (let i = 0; i < 4; i++) {
        this.playTone(920 + i * 160, 0.04, 'sine', 0.05, i * 0.035);
      }
    } else {
      this.playTone(480, 0.09, 'triangle', 0.1, 0, 760);
    }
  }

  public speechBlip(seed = 1) {
    const base = 360 + ((Math.abs(seed) * 73) % 210);
    this.playTone(base, 0.06, 'sine', 0.055, 0, base * 1.18);
    this.playTone(base * 1.12, 0.05, 'triangle', 0.045, 0.055, base * 0.96);
  }

  public bakeryAmbience(kind: 'espresso' | 'oven' | 'bell' = 'espresso') {
    if (kind === 'espresso') {
      this.playNoise(0.34, 'bandpass', 2300, 0.042);
      this.playTone(720, 0.09, 'sine', 0.045, 0.14);
    } else if (kind === 'oven') {
      this.playNoise(0.28, 'lowpass', 460, 0.038);
      this.playTone(135, 0.18, 'sine', 0.024, 0.04, 118);
    } else {
      this.playTone(1180, 0.24, 'sine', 0.065);
    }
  }

  public bakeryChatter(volumeScale = 1) {
    const v = Math.max(0.05, Math.min(1, volumeScale));
    // Warm overlapping café crowd murmur + lively table chatter + teacup clink
    this.playNoise(0.42, 'bandpass', 780, 0.036 * v, 0);
    const p1 = 290 + Math.random() * 140;
    const p2 = 410 + Math.random() * 160;
    this.playTone(p1, 0.11, 'sine', 0.034 * v, 0.02, p1 * 1.16);
    this.playTone(p1 * 0.92, 0.1, 'triangle', 0.028 * v, 0.12, p1 * 0.85);
    this.playTone(p2, 0.09, 'sine', 0.03 * v, 0.22, p2 * 1.1);
    if (Math.random() < 0.45) {
      // Gentle porcelain cup/saucer clink
      this.playTone(1640, 0.055, 'sine', 0.024 * v, 0.18, 1520);
      this.playTone(2180, 0.045, 'sine', 0.018 * v, 0.2, 2050);
    }
  }

  public bookshopAmbience(volumeScale = 1) {
    const v = Math.max(0.05, Math.min(1, volumeScale));
    // Crisp page turn + cozy library whisper
    this.playNoise(0.16, 'bandpass', 1800, 0.028 * v, 0);
    this.playTone(340 + Math.random() * 90, 0.09, 'sine', 0.022 * v, 0.09, 310);
  }

  public exchangeAmbience(volumeScale = 1) {
    const v = Math.max(0.05, Math.min(1, volumeScale));
    // Gentle coin tray shimmer + murmur
    this.playTone(1380, 0.07, 'sine', 0.024 * v, 0, 1460);
    this.playNoise(0.24, 'bandpass', 700, 0.022 * v, 0.04);
  }

  public coinEarn() {
    this.playTone(987.77, 0.08, 'sine', 0.09, 0);
    this.playTone(1318.51, 0.16, 'sine', 0.1, 0.065);
  }

  public cashRegister() {
    this.playTone(659.25, 0.07, 'triangle', 0.09, 0);
    this.playTone(880, 0.08, 'triangle', 0.09, 0.055);
    this.playTone(1318.51, 0.22, 'sine', 0.11, 0.11);
  }

  public coinCountTick(step = 0) {
    const pitch = 1120 + (step % 6) * 75;
    this.playTone(pitch, 0.048, 'sine', 0.07, 0, pitch * 1.12);
    this.playTone(pitch * 1.5, 0.032, 'triangle', 0.038, 0.008);
  }

  public bookPick() {
    this.playTone(360, 0.06, 'triangle', 0.08, 0, 520);
    this.playNoise(0.055, 'bandpass', 1100, 0.024, 0.01);
  }

  public vehiclePass(volumeScale = 1, kind: 'van' | 'bus' | 'icecream' | 'mail' = 'van') {
    const v = Math.max(0.05, Math.min(1, volumeScale));
    // Audible warm engine purr + tire whoosh
    this.playTone(kind === 'bus' ? 84 : 114, 0.34, 'sawtooth', 0.052 * v, 0, kind === 'bus' ? 74 : 96);
    this.playNoise(0.28, 'lowpass', 340, 0.045 * v, 0);
    if (kind === 'icecream') {
      // Cheerful 3-note ice-cream truck chime
      this.playTone(659.25, 0.11, 'triangle', 0.048 * v, 0.03);
      this.playTone(783.99, 0.11, 'triangle', 0.048 * v, 0.15);
      this.playTone(1046.5, 0.15, 'triangle', 0.052 * v, 0.27);
    } else if (Math.random() < 0.42) {
      // Friendly double-beep horn
      this.playTone(440, 0.08, 'triangle', 0.052 * v, 0.04);
      this.playTone(554.37, 0.12, 'triangle', 0.052 * v, 0.13);
    }
  }

  public trainChugAndWhistle(volumeScale = 1, includeWhistle = false) {
    const v = Math.max(0.05, Math.min(1, volumeScale));
    // Classic 3-beat steam chug cadence
    this.playNoise(0.13, 'bandpass', 620, 0.068 * v, 0);
    this.playNoise(0.12, 'bandpass', 540, 0.058 * v, 0.17);
    this.playNoise(0.14, 'bandpass', 580, 0.062 * v, 0.34);
    this.playTone(92, 0.12, 'triangle', 0.042 * v, 0, 76);
    if (includeWhistle) {
      // Warm harmonic steam train whistle chord
      this.playTone(392.0, 0.38, 'triangle', 0.075 * v, 0.04, 384);
      this.playTone(493.88, 0.38, 'triangle', 0.062 * v, 0.06, 486);
      this.playTone(587.33, 0.34, 'sine', 0.045 * v, 0.08, 578);
    }
  }

  public planeFlyover(volumeScale = 1) {
    const v = Math.max(0.05, Math.min(1, volumeScale));
    // Prop plane overhead hum + rushing air Doppler
    this.playTone(158, 0.55, 'sawtooth', 0.048 * v, 0, 126);
    this.playTone(79, 0.55, 'triangle', 0.042 * v, 0.02, 64);
    this.playNoise(0.5, 'lowpass', 460, 0.052 * v, 0);
  }

  public farmAnimal(animal: 'cow' | 'chicken' | 'duck' | 'horse', volumeScale = 1) {
    const v = Math.max(0.05, Math.min(1, volumeScale));
    if (animal === 'cow') {
      this.playTone(145, 0.38, 'sawtooth', 0.052 * v, 0, 118);
    } else if (animal === 'chicken') {
      this.playTone(620, 0.055, 'triangle', 0.052 * v, 0, 740);
      this.playTone(580, 0.06, 'triangle', 0.048 * v, 0.09, 680);
    } else if (animal === 'duck') {
      this.playTone(460, 0.09, 'sawtooth', 0.046 * v, 0, 360);
      this.playTone(440, 0.09, 'sawtooth', 0.044 * v, 0.12, 340);
    } else {
      this.playTone(520, 0.12, 'triangle', 0.052 * v, 0, 680);
      this.playTone(640, 0.16, 'triangle', 0.048 * v, 0.11, 390);
    }
  }

  public match() {
    this.playTone(523.25, 0.14, 'triangle', 0.11, 0);
    this.playTone(659.25, 0.16, 'triangle', 0.11, 0.07);
    this.playTone(783.99, 0.24, 'triangle', 0.12, 0.14);
  }

  public win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.26, 'triangle', 0.12, i * 0.085);
    });
  }

  public error() {
    this.playTone(210, 0.16, 'sawtooth', 0.07, 0, 155);
    this.playTone(165, 0.22, 'sawtooth', 0.06, 0.11, 120);
  }

  public crowdMurmur(volumeScale = 1) {
    const v = Math.max(0.05, Math.min(1, volumeScale));
    this.playNoise(0.32, 'bandpass', 850, 0.036 * v, 0);
    this.playTone(280, 0.12, 'sine', 0.032 * v, 0.05, 310);
    this.playTone(340, 0.14, 'sine', 0.032 * v, 0.14, 290);
  }

  public pedestrianChatter(volumeScale = 1) {
    const v = Math.max(0.05, Math.min(1, volumeScale));
    const base = 420 + Math.random() * 220;
    this.playTone(base, 0.08, 'triangle', 0.046 * v, 0, base * 1.15);
    this.playTone(base * 0.85, 0.07, 'sine', 0.04 * v, 0.06, base * 0.95);
  }

  public vehicleEngine(volumeScale = 1) {
    const v = Math.max(0.05, Math.min(1, volumeScale));
    this.playTone(85, 0.32, 'sawtooth', 0.045 * v, 0, 78);
    this.playNoise(0.3, 'lowpass', 240, 0.038 * v, 0);
  }

  public whoosh() {
    this.playTone(220, 0.25, 'sine', 0.08, 0, 480);
  }
}

export const sound = new SoundEngine();
