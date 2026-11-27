class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.5);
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
    const ctx = this.ensureContext();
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
    const ctx = this.ensureContext();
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
      this.playTone(145 + Math.random() * 25, 0.055, 'triangle', 0.045, 0, 82);
    } else {
      this.playTone(185 + Math.random() * 30, 0.045, 'triangle', 0.042, 0, 105);
      this.playNoise(0.04, 'highpass', 1400, 0.014);
    }
  }

  public ingredientAdd(kind: string) {
    if (kind === 'shape') {
      // Metallic pan clink
      this.playTone(640, 0.11, 'triangle', 0.09, 0, 480);
      this.playTone(980, 0.08, 'sine', 0.05, 0.015, 740);
    } else if (kind === 'batter') {
      // Soft liquid batter pour & splash
      this.playTone(240, 0.14, 'sine', 0.09, 0, 390);
      this.playNoise(0.14, 'bandpass', 900, 0.035, 0.02);
    } else if (kind === 'icing' || kind === 'pattern') {
      // Smooth whipped piping swirl
      this.playNoise(0.16, 'bandpass', 1500, 0.032);
      this.playTone(380, 0.14, 'sine', 0.07, 0, 540);
    } else if (kind === 'topping') {
      // Crisp sprinkle shake
      for (let i = 0; i < 4; i++) {
        this.playTone(920 + i * 160, 0.04, 'sine', 0.05, i * 0.035);
      }
    } else {
      // Topper / card / tier pop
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
      this.playNoise(0.28, 'bandpass', 2400, 0.026);
      this.playTone(720, 0.07, 'sine', 0.035, 0.14);
    } else if (kind === 'oven') {
      this.playNoise(0.22, 'lowpass', 420, 0.022);
    } else {
      this.playTone(1180, 0.22, 'sine', 0.06);
    }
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

  public vehiclePass(volumeScale = 1) {
    const v = Math.max(0.01, Math.min(1, volumeScale));
    this.playTone(110, 0.24, 'sawtooth', 0.022 * v, 0, 92);
    if (Math.random() < 0.35) {
      this.playTone(440, 0.09, 'triangle', 0.035 * v, 0.04);
      this.playTone(554, 0.12, 'triangle', 0.035 * v, 0.12);
    }
  }

  public trainChugAndWhistle(volumeScale = 1, includeWhistle = false) {
    const v = Math.max(0.01, Math.min(1, volumeScale));
    this.playNoise(0.11, 'bandpass', 620, 0.035 * v, 0);
    this.playNoise(0.11, 'bandpass', 540, 0.028 * v, 0.16);
    if (includeWhistle) {
      this.playTone(392, 0.28, 'triangle', 0.055 * v, 0, 385);
      this.playTone(493.88, 0.28, 'triangle', 0.045 * v, 0.02, 488);
    }
  }

  public planeFlyover(volumeScale = 1) {
    const v = Math.max(0.01, Math.min(1, volumeScale));
    this.playTone(145, 0.35, 'sawtooth', 0.02 * v, 0, 128);
    this.playNoise(0.32, 'lowpass', 380, 0.024 * v, 0);
  }

  public farmAnimal(animal: 'cow' | 'chicken' | 'duck' | 'horse', volumeScale = 1) {
    const v = Math.max(0.01, Math.min(1, volumeScale));
    if (animal === 'cow') {
      this.playTone(145, 0.38, 'sawtooth', 0.042 * v, 0, 118);
    } else if (animal === 'chicken') {
      this.playTone(620, 0.055, 'triangle', 0.045 * v, 0, 740);
      this.playTone(580, 0.06, 'triangle', 0.04 * v, 0.09, 680);
    } else if (animal === 'duck') {
      this.playTone(460, 0.09, 'sawtooth', 0.036 * v, 0, 360);
      this.playTone(440, 0.09, 'sawtooth', 0.034 * v, 0.12, 340);
    } else {
      // Friendly horse whinny
      this.playTone(520, 0.12, 'triangle', 0.045 * v, 0, 680);
      this.playTone(640, 0.16, 'triangle', 0.04 * v, 0.11, 390);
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

  public whoosh() {
    this.playTone(220, 0.25, 'sine', 0.08, 0, 480);
  }
}

export const sound = new SoundEngine();
