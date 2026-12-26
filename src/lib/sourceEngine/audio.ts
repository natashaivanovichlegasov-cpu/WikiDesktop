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
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sr * 0.7, sr);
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

  private playNoise(
    duration: number,
    freq: number,
    q: number,
    gainAmt: number,
    type: BiquadFilterType = 'bandpass'
  ): void {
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
    type: OscillatorType = 'triangle',
    delay = 0
  ): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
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
    this.playNoise(0.14, 1450, 0.9, 0.34, 'lowpass');
    this.playTone(210, 56, 0.12, 0.28, 'sawtooth');
  }

  public smgShot(): void {
    this.playNoise(0.08, 1850, 1.2, 0.22, 'bandpass');
    this.playTone(270, 82, 0.075, 0.18, 'sawtooth');
  }

  public shotgunShot(doubleBarrel = false): void {
    this.playNoise(doubleBarrel ? 0.34 : 0.26, doubleBarrel ? 620 : 780, 0.65, doubleBarrel ? 0.62 : 0.5, 'lowpass');
    this.playTone(doubleBarrel ? 120 : 145, 34, doubleBarrel ? 0.28 : 0.22, doubleBarrel ? 0.45 : 0.38, 'sawtooth');
    // Subtle pump-rack mechanical clack
    this.playTone(460, 290, 0.055, 0.1, 'square', 0.26);
    this.playTone(310, 540, 0.06, 0.1, 'square', 0.35);
  }

  public ar2Shot(): void {
    this.playNoise(0.095, 2200, 1.4, 0.24, 'bandpass');
    this.playTone(640, 130, 0.11, 0.24, 'sawtooth');
    this.playTone(920, 240, 0.07, 0.11, 'sine');
  }

  public grenadeLaunch(): void {
    this.playTone(170, 54, 0.2, 0.3, 'triangle');
    this.playNoise(0.15, 520, 1.1, 0.22, 'lowpass');
  }

  public energyOrbLaunch(): void {
    this.playTone(240, 880, 0.18, 0.24, 'sine');
    this.playTone(720, 190, 0.34, 0.22, 'sawtooth', 0.06);
  }

  public enemyShot(): void {
    this.playNoise(0.09, 1100, 1.4, 0.14, 'bandpass');
    this.playTone(480, 140, 0.08, 0.09, 'square');
  }

  public turretAlert(): void {
    this.playTone(980, 1340, 0.06, 0.09, 'square');
    this.playTone(1340, 1520, 0.06, 0.08, 'square', 0.07);
  }

  public reload(): void {
    this.playTone(520, 680, 0.06, 0.08, 'triangle');
    this.playTone(420, 790, 0.07, 0.1, 'triangle', 0.16);
  }

  public weaponEquip(): void {
    this.playTone(620, 380, 0.045, 0.07, 'square');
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
    this.playNoise(0.58, 210, 0.5, 0.65, 'lowpass');
    this.playTone(112, 24, 0.55, 0.55, 'sawtooth');
  }

  public hitConfirm(): void {
    this.playTone(1250, 920, 0.045, 0.09, 'triangle');
  }

  public headshotConfirm(): void {
    this.playTone(1960, 1520, 0.08, 0.16, 'sine');
    this.playTone(2520, 1980, 0.09, 0.12, 'triangle', 0.03);
  }

  public enemyDown(): void {
    this.playTone(320, 88, 0.2, 0.16, 'sawtooth');
  }

  public playerHurt(): void {
    this.playNoise(0.12, 360, 1.5, 0.2, 'lowpass');
    this.playTone(145, 65, 0.14, 0.2, 'sawtooth');
  }

  public lowHealthBeep(): void {
    this.playTone(880, 660, 0.09, 0.09, 'square');
  }

  public pickup(): void {
    this.playTone(520, 780, 0.08, 0.12, 'sine');
    this.playTone(780, 1040, 0.11, 0.12, 'sine', 0.075);
  }

  public waveClear(): void {
    this.playTone(440, 440, 0.12, 0.12, 'triangle', 0);
    this.playTone(554, 554, 0.14, 0.12, 'triangle', 0.11);
    this.playTone(659, 659, 0.26, 0.14, 'triangle', 0.22);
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
