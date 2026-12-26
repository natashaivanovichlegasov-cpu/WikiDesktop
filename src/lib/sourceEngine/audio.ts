/**
 * Procedural Web Audio API synthesizer for Half-Life 2 / Source-style sound effects.
 */
export class SourceAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public volume = 0.55;

  private ensure(): AudioContext | null {
    if (this.volume <= 0.001) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 0.6, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensure();
  }

  private playNoise(duration: number, freq: number, q: number, gainAmt: number, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(freq, now);
    filt.Q.setValueAtTime(q, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainAmt * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filt).connect(g).connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainAmt: number,
    type: OscillatorType = 'triangle'
  ): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainAmt * this.volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public crowbarSwing(hit: boolean): void {
    this.playNoise(0.11, hit ? 900 : 420, 1.8, hit ? 0.25 : 0.12);
    if (hit) {
      this.playTone(1380, 420, 0.14, 0.2, 'square');
      this.playTone(320, 110, 0.11, 0.18, 'triangle');
    }
  }

  public pistolShot(): void {
    this.playNoise(0.14, 1400, 0.9, 0.34, 'lowpass');
    this.playTone(210, 58, 0.12, 0.28, 'sawtooth');
  }

  public smgShot(): void {
    this.playNoise(0.08, 1800, 1.2, 0.22, 'bandpass');
    this.playTone(260, 82, 0.075, 0.18, 'sawtooth');
  }

  public enemyShot(): void {
    this.playNoise(0.09, 1100, 1.4, 0.14, 'bandpass');
    this.playTone(480, 140, 0.08, 0.09, 'square');
  }

  public reload(): void {
    this.playTone(520, 680, 0.06, 0.08, 'triangle');
    window.setTimeout(() => this.playTone(420, 790, 0.07, 0.1, 'triangle'), 160);
  }

  public gravGrab(): void {
    this.playTone(180, 420, 0.16, 0.16, 'sine');
    this.playTone(90, 190, 0.2, 0.14, 'triangle');
  }

  public gravPunt(): void {
    this.playTone(320, 68, 0.26, 0.32, 'sawtooth');
    this.playNoise(0.18, 600, 1.0, 0.28, 'lowpass');
  }

  public explosion(): void {
    this.playNoise(0.55, 220, 0.5, 0.65, 'lowpass');
    this.playTone(110, 26, 0.52, 0.55, 'sawtooth');
  }

  public hitConfirm(): void {
    this.playTone(1250, 920, 0.045, 0.09, 'triangle');
  }

  public enemyDown(): void {
    this.playTone(320, 88, 0.2, 0.16, 'sawtooth');
  }

  public playerHurt(): void {
    this.playNoise(0.12, 360, 1.5, 0.2, 'lowpass');
    this.playTone(145, 65, 0.14, 0.2, 'sawtooth');
  }

  public pickup(): void {
    this.playTone(520, 780, 0.08, 0.12, 'sine');
    window.setTimeout(() => this.playTone(780, 1040, 0.11, 0.12, 'sine'), 75);
  }

  public footstep(): void {
    this.playNoise(0.055, 240, 1.4, 0.075, 'lowpass');
  }

  public jump(): void {
    this.playTone(120, 240, 0.09, 0.08, 'sine');
  }

  public flashlight(): void {
    this.playTone(880, 620, 0.04, 0.08, 'square');
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.noiseBuffer = null;
    }
  }
}
