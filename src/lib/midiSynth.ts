import { ticksPerBar, type MidiProject } from './midiCodec';
import {
  DEFAULT_MASTER_FX,
  getSyncedDelaySec,
  REVERB_SPACE_DEFS,
  type DrumKitId,
  type MasterFxState,
  type ReverbSpace,
  type SynthPatch,
} from './synthPresets';

function midiToFreq(pitch: number): number {
  return 440 * Math.pow(2, (pitch - 69) / 12);
}

function createSaturationCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const buffer = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buffer);
  const k = Math.max(0.01, amount * 42);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

function createImpulseResponse(
  ctx: BaseAudioContext,
  durationSec = 1.65,
  decay = 2.6
): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      const white = Math.random() * 2 - 1;
      lp = lp + 0.34 * (white - lp);
      data[i] = lp * env;
    }
  }
  return buffer;
}

function createBitcrushCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const buffer = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buffer);
  const clamped = Math.max(0, Math.min(1, amount));
  if (clamped < 0.01) {
    for (let i = 0; i < n; i++) {
      curve[i] = (i * 2) / n - 1;
    }
    return curve;
  }
  const steps = Math.max(3, Math.round(48 * Math.pow(0.08, clamped)));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    const quantized = Math.round(x * steps) / steps;
    curve[i] = x * (1 - clamped) + quantized * clamped;
  }
  return curve;
}

function createNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * 1.2));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

function createPinkNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * 1.5));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.12;
    b6 = white * 0.115926;
  }
  return buf;
}

function createVinylCrackleBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * 2.0));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const hiss = (Math.random() * 2 - 1) * 0.09;
    lp += 0.25 * (hiss - lp);
    const pop = Math.random() < 0.0007 ? (Math.random() * 2 - 1) * 0.85 : 0;
    data[i] = lp + pop;
  }
  return buf;
}

function buildUnisonDetunes(voices: number, spreadCents: number): number[] {
  if (voices <= 1 || spreadCents <= 0) return [0];
  const out: number[] = [];
  for (let i = 0; i < voices; i++) {
    const frac = voices === 1 ? 0 : (i / (voices - 1)) * 2 - 1;
    out.push(frac * spreadCents);
  }
  return out;
}

export interface OfflineRenderOptions {
  sampleRate?: number;
  loopOnly?: boolean;
  includeReverb?: boolean;
  reverbMix?: number;
  masterVolume?: number;
  tailSec?: number;
  masterFx?: MasterFxState;
}

interface MasterBusNodes {
  input: GainNode;
  driveShaper: WaveShaperNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  dryGain: GainNode;
  reverbConvolver: ConvolverNode;
  reverbWet: GainNode;
  delayNode: DelayNode;
  delayFeedback: GainNode;
  delayFilter: BiquadFilterNode;
  delayWet: GainNode;
  chorusDelayL: DelayNode;
  chorusDelayR: DelayNode;
  chorusLfo: OscillatorNode;
  chorusDepthL: GainNode;
  chorusDepthR: GainNode;
  chorusWet: GainNode;
  phaserLfo: OscillatorNode;
  phaserWet: GainNode;
  crushShaper: WaveShaperNode;
  sidechainGain: GainNode;
  widthMidGain: GainNode;
  widthSideGain: GainNode;
  compressor: DynamicsCompressorNode;
  analyser: AnalyserNode | null;
}

class MidiSynthEngine {
  private ctx: AudioContext | null = null;
  private fxBus: MasterBusNodes | null = null;
  private currentReverbSpace: ReverbSpace = DEFAULT_MASTER_FX.reverbSize;
  private sessionBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private vinylNoiseBuffer: AudioBuffer | null = null;
  private driveCurveCache = new Map<number, Float32Array<ArrayBuffer>>();
  private crushCurveCache = new Map<number, Float32Array<ArrayBuffer>>();
  private activeSources = new Set<AudioScheduledSourceNode>();
  private activeVoicesCount = 0;
  private readonly maxConcurrentVoices = 96;

  // Sequencer state
  private timerId: number | null = null;
  private isPlaying = false;
  private projectRef: () => MidiProject = () => ({
    title: '',
    bpm: 120,
    ppq: 480,
    timeSigNum: 4,
    timeSigDenom: 4,
    totalBars: 4,
    loopEnabled: false,
    loopStartBar: 0,
    loopEndBar: 4,
    tracks: [],
  });
  private metronomeEnabled = false;
  private startTick = 0;
  private startCtxTime = 0;
  private nextScheduleTick = 0;
  private nextMetronomeTick = 0;
  private onEnded: (() => void) | null = null;
  private masterVolume = 0.82;
  private masterFx: MasterFxState = { ...DEFAULT_MASTER_FX };
  private pitchBendSemis = 0;
  private modWheel = 0;
  private nextSidechainTick = 0;
  private trackCursors = new Map<string, number>();
  private lastLiveFreq: number | null = null;
  private liveVoices = new Map<
    string,
    {
      sources: AudioScheduledSourceNode[];
      oscs: OscillatorNode[];
      baseDetunes: number[];
      filterNode?: BiquadFilterNode;
      modFilterGain?: GainNode;
      modBaseCutoff?: number;
      env: GainNode;
      nodes: AudioNode[];
      releaseSec: number;
    }
  >();

  private getDriveCurve(amount: number): Float32Array<ArrayBuffer> {
    const bucket = Math.round(Math.max(0, Math.min(1, amount)) * 20);
    let curve = this.driveCurveCache.get(bucket);
    if (!curve) {
      curve = createSaturationCurve(bucket / 20);
      this.driveCurveCache.set(bucket, curve);
    }
    return curve;
  }

  private getCrushCurve(amount: number): Float32Array<ArrayBuffer> {
    const bucket = Math.round(Math.max(0, Math.min(1, amount)) * 20);
    let curve = this.crushCurveCache.get(bucket);
    if (!curve) {
      curve = createBitcrushCurve(bucket / 20);
      this.crushCurveCache.set(bucket, curve);
    }
    return curve;
  }

  private pickNoiseBuffer(
    type: SynthPatch['noiseType'] | undefined,
    fallback: AudioBuffer | null
  ): AudioBuffer | null {
    if (type === 'pink') return this.pinkNoiseBuffer ?? fallback;
    if (type === 'vinyl') return this.vinylNoiseBuffer ?? fallback;
    return fallback ?? this.noiseBuffer;
  }

  private buildMasterBus(
    ctx: BaseAudioContext,
    fx: MasterFxState,
    masterVol: number,
    bpm: number,
    withAnalyser: boolean
  ): MasterBusNodes {
    const input = ctx.createGain();
    input.gain.value = masterVol;

    const driveShaper = ctx.createWaveShaper();
    driveShaper.curve = this.getDriveCurve(fx.driveAmount);
    driveShaper.oversample = '2x';

    const crushShaper = ctx.createWaveShaper();
    crushShaper.curve = this.getCrushCurve(fx.bitcrushAmount ?? 0);

    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 160;
    eqLow.gain.value = fx.eqLowDb;

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.value = 1200;
    eqMid.Q.value = 0.9;
    eqMid.gain.value = fx.eqMidDb;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 6500;
    eqHigh.gain.value = fx.eqHighDb;

    input.connect(crushShaper);
    crushShaper.connect(driveShaper);
    driveShaper.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);

    const dryGain = ctx.createGain();
    dryGain.gain.value = Math.max(0.55, 1 - fx.reverbMix * 0.2);

    const spaceDef = REVERB_SPACE_DEFS[fx.reverbSize];
    const reverbConvolver = ctx.createConvolver();
    reverbConvolver.buffer = createImpulseResponse(ctx, spaceDef.duration, spaceDef.decay);
    const reverbWet = ctx.createGain();
    reverbWet.gain.value = fx.reverbMix;

    // Feedback delay with warm analog low-pass damping
    const delayTime = fx.delaySync ? getSyncedDelaySec(bpm, fx.delaySubdivision) : fx.delayTimeSec;
    const delayNode = ctx.createDelay(1.5);
    delayNode.delayTime.value = Math.max(0.05, Math.min(1.4, delayTime));
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = Math.max(0, Math.min(0.75, fx.delayFeedback));
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 3400;
    const delayWet = ctx.createGain();
    delayWet.gain.value = fx.delayMix;

    // Stereo Chorus (L/R inverted sine modulation on short delays)
    const chorusDelayL = ctx.createDelay(0.08);
    const chorusDelayR = ctx.createDelay(0.08);
    chorusDelayL.delayTime.value = 0.014;
    chorusDelayR.delayTime.value = 0.021;
    const chorusLfo = ctx.createOscillator();
    chorusLfo.type = 'sine';
    chorusLfo.frequency.value = Math.max(0.2, Math.min(5, fx.chorusRate));
    const chorusDepthL = ctx.createGain();
    const chorusDepthR = ctx.createGain();
    chorusDepthL.gain.value = 0.0045;
    chorusDepthR.gain.value = -0.0045;
    const chorusWet = ctx.createGain();
    chorusWet.gain.value = fx.chorusMix;
    const chorusMerger = ctx.createChannelMerger(2);

    // 4-Stage Allpass Stereo Phaser
    const phaserFreqs = [320, 740, 1480, 2900];
    const phaserFilters = phaserFreqs.map((f) => {
      const ap = ctx.createBiquadFilter();
      ap.type = 'allpass';
      ap.frequency.value = f;
      ap.Q.value = 2.8;
      return ap;
    });
    const phaserLfo = ctx.createOscillator();
    phaserLfo.type = 'sine';
    phaserLfo.frequency.value = Math.max(0.1, Math.min(4, fx.phaserRate ?? 0.55));
    const phaserDepth = ctx.createGain();
    phaserDepth.gain.value = 520;
    const phaserWet = ctx.createGain();
    phaserWet.gain.value = Math.max(0, Math.min(0.75, fx.phaserMix ?? 0));

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = fx.limiterEnabled ? -9 : -2;
    compressor.knee.value = fx.limiterEnabled ? 12 : 24;
    compressor.ratio.value = fx.limiterEnabled ? 6 : 2;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.12;

    // Master sidechain ducking bus (BPM-synced pump)
    const sidechainGain = ctx.createGain();
    sidechainGain.gain.value = 1;

    // Mid-Side Stereo Width Processor
    const widthVal = Math.max(0, Math.min(1.8, fx.stereoWidth ?? 1));
    const widthSplitter = ctx.createChannelSplitter(2);
    const widthMerger = ctx.createChannelMerger(2);
    const midSum = ctx.createGain();
    midSum.gain.value = 0.5;
    const widthMidGain = ctx.createGain();
    widthMidGain.gain.value = 1;
    const sideL = ctx.createGain();
    sideL.gain.value = 0.5;
    const sideR = ctx.createGain();
    sideR.gain.value = -0.5;
    const widthSideGain = ctx.createGain();
    widthSideGain.gain.value = widthVal;
    const widthSideNeg = ctx.createGain();
    widthSideNeg.gain.value = -1;

    const analyser =
      withAnalyser && typeof ctx.createAnalyser === 'function' ? ctx.createAnalyser() : null;
    if (analyser) {
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.72;
    }

    // Wire parallel FX sends from EQ output -> sidechainGain -> Mid/Side width -> compressor
    eqHigh.connect(dryGain);
    dryGain.connect(sidechainGain);

    eqHigh.connect(reverbConvolver);
    reverbConvolver.connect(reverbWet);
    reverbWet.connect(sidechainGain);

    eqHigh.connect(delayNode);
    delayNode.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayFilter.connect(delayWet);
    delayWet.connect(sidechainGain);

    eqHigh.connect(chorusDelayL);
    eqHigh.connect(chorusDelayR);
    chorusLfo.connect(chorusDepthL);
    chorusLfo.connect(chorusDepthR);
    chorusDepthL.connect(chorusDelayL.delayTime);
    chorusDepthR.connect(chorusDelayR.delayTime);
    chorusDelayL.connect(chorusMerger, 0, 0);
    chorusDelayR.connect(chorusMerger, 0, 1);
    chorusMerger.connect(chorusWet);
    chorusWet.connect(sidechainGain);
    chorusLfo.start(0);

    // Wire 4-stage allpass phaser send
    eqHigh.connect(phaserFilters[0]);
    for (let i = 0; i < phaserFilters.length - 1; i++) {
      phaserFilters[i].connect(phaserFilters[i + 1]);
    }
    phaserLfo.connect(phaserDepth);
    phaserFilters.forEach((ap) => phaserDepth.connect(ap.frequency));
    phaserFilters[phaserFilters.length - 1].connect(phaserWet);
    phaserWet.connect(sidechainGain);
    phaserLfo.start(0);

    // Mid/Side routing
    sidechainGain.connect(widthSplitter);
    widthSplitter.connect(midSum, 0);
    widthSplitter.connect(midSum, 1);
    midSum.connect(widthMidGain);

    widthSplitter.connect(sideL, 0);
    widthSplitter.connect(sideR, 1);
    sideL.connect(widthSideGain);
    sideR.connect(widthSideGain);
    widthSideGain.connect(widthSideNeg);

    widthMidGain.connect(widthMerger, 0, 0);
    widthSideGain.connect(widthMerger, 0, 0);
    widthMidGain.connect(widthMerger, 0, 1);
    widthSideNeg.connect(widthMerger, 0, 1);
    widthMerger.connect(compressor);

    if (analyser) {
      compressor.connect(analyser);
      analyser.connect(ctx.destination);
    } else {
      compressor.connect(ctx.destination);
    }

    return {
      input,
      driveShaper,
      eqLow,
      eqMid,
      eqHigh,
      dryGain,
      reverbConvolver,
      reverbWet,
      delayNode,
      delayFeedback,
      delayFilter,
      delayWet,
      chorusDelayL,
      chorusDelayR,
      chorusLfo,
      chorusDepthL,
      chorusDepthR,
      chorusWet,
      phaserLfo,
      phaserWet,
      crushShaper,
      sidechainGain,
      widthMidGain,
      widthSideGain,
      compressor,
      analyser,
    };
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.currentReverbSpace = this.masterFx.reverbSize;
      this.fxBus = this.buildMasterBus(
        this.ctx,
        this.masterFx,
        this.masterVolume,
        this.projectRef().bpm || 120,
        true
      );
      this.noiseBuffer = createNoiseBuffer(this.ctx);
      this.pinkNoiseBuffer = createPinkNoiseBuffer(this.ctx);
      this.vinylNoiseBuffer = createVinylCrackleBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private ensureSessionBus(ctx: AudioContext): GainNode {
    if (!this.sessionBus && this.fxBus) {
      const bus = ctx.createGain();
      bus.gain.value = 1;
      bus.connect(this.fxBus.input);
      this.sessionBus = bus;
    }
    return this.sessionBus || this.fxBus!.input;
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.fxBus && this.ctx) {
      this.fxBus.input.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
  }

  public setReverbMix(mix: number): void {
    this.setMasterFx({ ...this.masterFx, reverbMix: Math.max(0, Math.min(0.75, mix)) });
  }

  public getReverbMix(): number {
    return this.masterFx.reverbMix;
  }

  public getMasterFx(): MasterFxState {
    return { ...this.masterFx };
  }

  public setMasterFx(next: MasterFxState, bpm?: number): void {
    this.masterFx = { ...next };
    if (!this.fxBus || !this.ctx) return;
    const now = this.ctx.currentTime;
    const bus = this.fxBus;

    bus.driveShaper.curve = this.getDriveCurve(next.driveAmount);
    bus.crushShaper.curve = this.getCrushCurve(next.bitcrushAmount ?? 0);
    bus.eqLow.gain.setTargetAtTime(next.eqLowDb, now, 0.02);
    bus.eqMid.gain.setTargetAtTime(next.eqMidDb, now, 0.02);
    bus.eqHigh.gain.setTargetAtTime(next.eqHighDb, now, 0.02);

    bus.reverbWet.gain.setTargetAtTime(next.reverbMix, now, 0.025);
    bus.dryGain.gain.setTargetAtTime(Math.max(0.55, 1 - next.reverbMix * 0.2), now, 0.025);
    if (next.reverbSize !== this.currentReverbSpace) {
      this.currentReverbSpace = next.reverbSize;
      const def = REVERB_SPACE_DEFS[next.reverbSize];
      try {
        bus.reverbConvolver.buffer = createImpulseResponse(this.ctx, def.duration, def.decay);
      } catch {
        // ignore if context closed
      }
    }

    const activeBpm = bpm ?? (this.projectRef().bpm || 120);
    const delayTime = next.delaySync
      ? getSyncedDelaySec(activeBpm, next.delaySubdivision)
      : next.delayTimeSec;
    bus.delayNode.delayTime.setTargetAtTime(Math.max(0.05, Math.min(1.4, delayTime)), now, 0.04);
    bus.delayFeedback.gain.setTargetAtTime(
      Math.max(0, Math.min(0.75, next.delayFeedback)),
      now,
      0.02
    );
    bus.delayWet.gain.setTargetAtTime(Math.max(0, Math.min(0.65, next.delayMix)), now, 0.02);

    bus.chorusLfo.frequency.setTargetAtTime(
      Math.max(0.2, Math.min(5, next.chorusRate)),
      now,
      0.03
    );
    bus.chorusWet.gain.setTargetAtTime(Math.max(0, Math.min(0.75, next.chorusMix)), now, 0.02);

    bus.phaserLfo.frequency.setTargetAtTime(
      Math.max(0.1, Math.min(4, next.phaserRate ?? 0.55)),
      now,
      0.03
    );
    bus.phaserWet.gain.setTargetAtTime(
      Math.max(0, Math.min(0.75, next.phaserMix ?? 0)),
      now,
      0.02
    );

    bus.widthSideGain.gain.setTargetAtTime(
      Math.max(0, Math.min(1.8, next.stereoWidth ?? 1)),
      now,
      0.02
    );
    bus.compressor.threshold.setTargetAtTime(next.limiterEnabled ? -9 : -2, now, 0.02);
    bus.compressor.ratio.setTargetAtTime(next.limiterEnabled ? 6 : 2, now, 0.02);
  }

  public setPitchBend(semitones: number): void {
    this.pitchBendSemis = Math.max(-12, Math.min(12, semitones));
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const bendCents = this.pitchBendSemis * 100;
    for (const voice of this.liveVoices.values()) {
      voice.oscs.forEach((osc, i) => {
        try {
          osc.detune.setTargetAtTime((voice.baseDetunes[i] ?? 0) + bendCents, now, 0.015);
        } catch {
          // ignore
        }
      });
    }
  }

  public setModWheel(val: number): void {
    this.modWheel = Math.max(0, Math.min(1, val));
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const voice of this.liveVoices.values()) {
      if (voice.modFilterGain) {
        try {
          const base = voice.modBaseCutoff ?? 1200;
          voice.modFilterGain.gain.setTargetAtTime(
            Math.max(0, Math.min(1, this.modWheel)) * Math.max(400, base * 0.9),
            now,
            0.02
          );
        } catch {
          // ignore
        }
      }
    }
  }

  /**
   * Modulates filter cutoff & resonance on ALL currently held live notes smoothly in real time
   * (used by the interactive Filter Curve SVG and XY Expression Pad).
   */
  public setLiveFilterXY(cutoffHz: number, resonanceQ: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const cut = Math.max(80, Math.min(16000, cutoffHz));
    const q = Math.max(0.3, Math.min(16, resonanceQ));
    for (const voice of this.liveVoices.values()) {
      if (voice.filterNode) {
        try {
          voice.filterNode.frequency.setTargetAtTime(cut, now, 0.015);
          voice.filterNode.Q.setTargetAtTime(q, now, 0.015);
          voice.modBaseCutoff = cut;
        } catch {
          // ignore
        }
      }
    }
  }

  /**
   * Copies time-domain oscilloscope waveform samples into `target` for the live Synth Rack visualizer.
   * Returns false if audio context is idle/not yet initialized.
   */
  public readWaveformData(target: Float32Array<ArrayBuffer>): boolean {
    const analyser = this.fxBus?.analyser;
    if (!analyser || !this.ctx || this.ctx.state !== 'running') return false;
    analyser.getFloatTimeDomainData(target);
    return true;
  }

  /**
   * Copies FFT frequency-domain spectrum magnitudes (0..255) into `target`.
   */
  public readSpectrumData(target: Uint8Array<ArrayBuffer>): boolean {
    const analyser = this.fxBus?.analyser;
    if (!analyser || !this.ctx || this.ctx.state !== 'running') return false;
    analyser.getByteFrequencyData(target);
    return true;
  }

  /**
   * Returns live RMS and Peak amplitude (0..1) from the master bus analyser for LED level meters.
   */
  public readLevelMeter(scratch: Float32Array<ArrayBuffer>): { rms: number; peak: number } {
    const analyser = this.fxBus?.analyser;
    if (!analyser || !this.ctx || this.ctx.state !== 'running') {
      return { rms: 0, peak: 0 };
    }
    analyser.getFloatTimeDomainData(scratch);
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < scratch.length; i++) {
      const a = Math.abs(scratch[i]);
      if (a > peak) peak = a;
      sumSq += a * a;
    }
    const rms = Math.sqrt(sumSq / scratch.length);
    return { rms: Math.min(1, rms * 1.8), peak: Math.min(1, peak * 1.15) };
  }

  /**
   * Renders the full project (or active loop region) into a stereo AudioBuffer
   * using OfflineAudioContext with the exact same custom synth voices, drum kits & Master FX rack.
   */
  public async renderProjectToAudioBuffer(
    project: MidiProject,
    options: OfflineRenderOptions = {}
  ): Promise<AudioBuffer> {
    const sampleRate = options.sampleRate ?? 44100;
    const includeReverb = options.includeReverb ?? true;
    const baseFx: MasterFxState = options.masterFx ? { ...options.masterFx } : { ...this.masterFx };
    const fx: MasterFxState = {
      ...baseFx,
      reverbMix: includeReverb
        ? Math.max(0, Math.min(0.75, options.reverbMix ?? baseFx.reverbMix))
        : 0,
    };
    const masterVol = Math.max(0.05, Math.min(1, options.masterVolume ?? this.masterVolume));
    const spaceDef = REVERB_SPACE_DEFS[fx.reverbSize];
    const extraTail = Math.max(
      includeReverb && fx.reverbMix > 0.01 ? spaceDef.duration * 0.85 : 0.6,
      fx.delayMix > 0.01 ? 1.4 : 0
    );
    const tailSec = Math.max(0.5, Math.min(4.2, options.tailSec ?? extraTail));

    const barTicks = ticksPerBar(project);
    const ticksPerSec = (Math.max(20, project.bpm) / 60) * Math.max(1, project.ppq);

    const loopActive =
      Boolean(options.loopOnly) && project.loopEnabled && project.loopEndBar > project.loopStartBar;
    const startTick = loopActive ? project.loopStartBar * barTicks : 0;
    let endTick = loopActive
      ? project.loopEndBar * barTicks
      : Math.max(barTicks, project.totalBars * barTicks);

    const anySolo = project.tracks.some((t) => t.solo);

    if (!loopActive) {
      for (const trk of project.tracks) {
        const audible = anySolo ? trk.solo : !trk.mute;
        if (!audible) continue;
        for (const n of trk.notes) {
          const nEnd = n.startTick + n.durationTicks;
          if (nEnd > endTick) endTick = nEnd;
        }
      }
    }

    const durationSec = Math.min(600, Math.max(0.5, (endTick - startTick) / ticksPerSec + tailSec));
    const totalFrames = Math.ceil(durationSec * sampleRate);

    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;
    if (!OfflineCtx) {
      throw new Error(
        'Seu navegador não suporta renderização offline de áudio (OfflineAudioContext).'
      );
    }

    const offlineCtx = new OfflineCtx(2, totalFrames, sampleRate);
    const offlineNoise = createNoiseBuffer(offlineCtx);
    if (!this.pinkNoiseBuffer) this.pinkNoiseBuffer = createPinkNoiseBuffer(offlineCtx);
    if (!this.vinylNoiseBuffer) this.vinylNoiseBuffer = createVinylCrackleBuffer(offlineCtx);
    const offlineBus = this.buildMasterBus(offlineCtx, fx, masterVol, project.bpm, false);

    // Schedule BPM-synced sidechain pump across the rendered timeline
    const offlinePump = Math.max(0, Math.min(0.85, fx.sidechainAmount ?? 0));
    if (offlinePump > 0.01) {
      const beatTicks = Math.max(
        1,
        Math.round(project.ppq * (4 / Math.max(1, project.timeSigDenom)))
      );
      const beatDurSec = beatTicks / ticksPerSec;
      const duck = Math.max(0.12, 1 - offlinePump);
      const g = offlineBus.sidechainGain.gain;
      const firstBeatTick = Math.ceil(startTick / beatTicks) * beatTicks;
      const maxPumpTime = Math.max(0.02, durationSec - tailSec);
      for (let t = firstBeatTick; t < endTick; t += beatTicks) {
        const pTime = 0.02 + (t - startTick) / ticksPerSec;
        if (pTime >= maxPumpTime) break;
        g.setValueAtTime(1, pTime);
        g.linearRampToValueAtTime(duck, pTime + 0.012);
        g.exponentialRampToValueAtTime(1, pTime + Math.min(0.45, beatDurSec * 0.72));
      }
    }

    const maxOfflineNotes = 18000;
    let scheduled = 0;

    for (const trk of project.tracks) {
      const audible = anySolo ? trk.solo : !trk.mute;
      if (!audible) continue;
      const tVol = trk.volume / 127;
      const tPan = (trk.pan - 64) / 64;

      for (const n of trk.notes) {
        if (scheduled >= maxOfflineNotes) break;
        if (n.velocity <= 0) continue;
        if (n.startTick < startTick || n.startTick >= endTick) continue;
        const relTime = 0.02 + (n.startTick - startTick) / ticksPerSec;
        if (relTime >= durationSec - 0.02) continue;
        const durSec = Math.min(12, Math.max(0.04, n.durationTicks / ticksPerSec));
        this.triggerVoice(
          offlineCtx,
          offlineBus.input,
          relTime,
          trk.channel,
          trk.program,
          n.pitch,
          n.velocity,
          durSec,
          tVol,
          tPan,
          false,
          offlineNoise,
          trk.synthPatch,
          trk.drumKit
        );
        scheduled++;
      }
      if (scheduled >= maxOfflineNotes) break;
    }

    return await offlineCtx.startRendering();
  }

  public setMetronome(enabled: boolean): void {
    this.metronomeEnabled = enabled;
  }

  public getPlaying(): boolean {
    return this.isPlaying;
  }

  public getCurrentTick(): number {
    if (!this.isPlaying || !this.ctx) return this.startTick;
    const project = this.projectRef();
    const elapsedSec = Math.max(0, this.ctx.currentTime - this.startCtxTime);
    const ticksPerSec = (project.bpm / 60) * project.ppq;
    let tick = this.startTick + elapsedSec * ticksPerSec;
    const barTicks = ticksPerBar(project);
    if (project.loopEnabled && project.loopEndBar > project.loopStartBar) {
      const loopStart = project.loopStartBar * barTicks;
      const loopEnd = project.loopEndBar * barTicks;
      if (tick >= loopEnd && loopEnd > loopStart) {
        tick = loopStart + ((tick - loopStart) % (loopEnd - loopStart));
      }
    } else {
      const maxTick = project.totalBars * barTicks;
      if (tick > maxTick) tick = maxTick;
    }
    return tick;
  }

  public previewNote(
    channel: number,
    program: number,
    pitch: number,
    velocity = 96,
    durationSec = 0.32,
    trackVol = 100,
    trackPan = 64,
    synthPatch?: SynthPatch,
    drumKit?: DrumKitId
  ): void {
    const ctx = this.ensureContext();
    if (!this.fxBus) return;
    this.triggerVoice(
      ctx,
      this.fxBus.input,
      ctx.currentTime + 0.005,
      channel,
      program,
      pitch,
      velocity,
      durationSec,
      trackVol / 127,
      (trackPan - 64) / 64,
      false,
      this.noiseBuffer,
      synthPatch,
      drumKit
    );
  }

  public playCountInClick(accent: boolean): void {
    const ctx = this.ensureContext();
    if (!this.fxBus) return;
    this.triggerMetronome(ctx, this.fxBus.input, ctx.currentTime + 0.005, accent);
  }

  /**
   * Starts a sustained live voice tied to `noteKey` (physical keyboard or piano dock).
   * Supports full custom SynthPatch (unison, sub, noise, multi-mode filter, LFO, glide, drive)
   * or upgraded GM synthesis when no patch is assigned.
   */
  public startLiveNote(
    noteKey: string,
    channel: number,
    program: number,
    pitch: number,
    velocity = 100,
    trackVol = 100,
    trackPan = 64,
    synthPatch?: SynthPatch,
    drumKit?: DrumKitId
  ): void {
    this.stopLiveNote(noteKey);
    const ctx = this.ensureContext();
    if (!this.fxBus) return;
    const bus = this.fxBus.input;
    const now = ctx.currentTime + 0.004;

    if (channel === 9) {
      this.triggerVoice(
        ctx,
        bus,
        now,
        channel,
        program,
        pitch,
        velocity,
        0.32,
        trackVol / 127,
        (trackPan - 64) / 64,
        false,
        this.noiseBuffer,
        undefined,
        drumKit
      );
      return;
    }

    const vel = Math.max(0.08, Math.min(1, velocity / 127));
    const amp = vel * (trackVol / 127) * 0.34 * (synthPatch?.gainTrim ?? 1);
    const targetFreq = midiToFreq(pitch);
    const startFreq =
      synthPatch && synthPatch.glideSec > 0.005 && this.lastLiveFreq !== null
        ? this.lastLiveFreq
        : targetFreq;
    this.lastLiveFreq = targetFreq;

    if (synthPatch) {
      // True Mono / Legato mode (808 slides, Acid TB-303, Moog solos)
      if (synthPatch.monoMode && this.liveVoices.size > 0) {
        const existingKeys = Array.from(this.liveVoices.keys());
        for (const k of existingKeys) {
          this.stopLiveNote(k);
        }
      }

      const nodes: AudioNode[] = [];
      const sources: AudioScheduledSourceNode[] = [];
      const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      if (pan) {
        pan.pan.value = Math.max(-1, Math.min(1, (trackPan - 64) / 64));
        pan.connect(bus);
        nodes.push(pan);
      }
      const out: AudioNode = pan ?? bus;
      const env = ctx.createGain();
      env.connect(out);
      nodes.push(env);

      let postFilterTarget: AudioNode = env;
      if (synthPatch.drive > 0.02) {
        const shaper = ctx.createWaveShaper();
        shaper.curve = this.getDriveCurve(synthPatch.drive);
        shaper.oversample = '2x';
        shaper.connect(env);
        nodes.push(shaper);
        postFilterTarget = shaper;
      }

      const filter = ctx.createBiquadFilter();
      filter.type = synthPatch.filterType;
      filter.Q.value = Math.max(0.3, Math.min(16, synthPatch.filterResonance));
      const keyTrack = Math.max(0, Math.min(1, synthPatch.filterKeyTrack ?? 0));
      const keyMult = keyTrack > 0 ? Math.pow(2, ((pitch - 60) / 12) * keyTrack * 0.75) : 1;
      const velTrack = Math.max(0, Math.min(1, synthPatch.velToFilter ?? 0));
      const velMult = 1 + (Math.max(0, velocity - 64) / 63) * velTrack * 0.65;
      const baseCut = Math.max(60, Math.min(18000, synthPatch.filterCutoff * keyMult * velMult));
      const peakCut = Math.max(60, Math.min(18000, baseCut + synthPatch.filterEnvAmount));
      const fAtk = Math.max(0.002, synthPatch.filterAttack ?? 0.004);
      const fDec = Math.max(0.025, synthPatch.filterDecay ?? synthPatch.decay);
      filter.frequency.setValueAtTime(fAtk > 0.015 ? baseCut : peakCut, now);
      if (fAtk > 0.015) {
        filter.frequency.exponentialRampToValueAtTime(peakCut, now + fAtk);
      }
      filter.frequency.exponentialRampToValueAtTime(baseCut, now + fAtk + fDec);
      filter.connect(postFilterTarget);
      nodes.push(filter);

      const detunes = buildUnisonDetunes(synthPatch.unisonVoices, synthPatch.unisonSpread);
      const voiceGainScale = 1 / Math.sqrt(detunes.length);
      const width = Math.max(0, Math.min(1, synthPatch.unisonWidth ?? 0.65));
      const fmAmt = Math.max(0, Math.min(1, synthPatch.fmAmount ?? 0));
      const fmRatio = Math.max(0.5, Math.min(8, synthPatch.fmRatio ?? 2));
      const oscs: OscillatorNode[] = [];
      const baseDetunes: number[] = [];
      const bendCents = this.pitchBendSemis * 100;

      detunes.forEach((det, idx) => {
        const stereoPos =
          detunes.length <= 1 ? 0 : ((idx / (detunes.length - 1)) * 2 - 1) * width;
        const vPan =
          detunes.length > 1 && typeof ctx.createStereoPanner === 'function'
            ? ctx.createStereoPanner()
            : null;
        if (vPan) {
          vPan.pan.value = stereoPos;
          vPan.connect(filter);
          nodes.push(vPan);
        }
        const voiceTarget: AudioNode = vPan ?? filter;

        const o1 = ctx.createOscillator();
        o1.type = synthPatch.osc1Wave;
        o1.frequency.setValueAtTime(startFreq, now);
        if (synthPatch.glideSec > 0.005 && startFreq !== targetFreq) {
          o1.frequency.exponentialRampToValueAtTime(targetFreq, now + synthPatch.glideSec);
        }
        o1.detune.setValueAtTime(det + bendCents, now);
        const g1 = ctx.createGain();
        g1.gain.value = voiceGainScale * 0.72;
        o1.connect(g1);
        g1.connect(voiceTarget);
        nodes.push(g1);
        sources.push(o1);
        oscs.push(o1);
        baseDetunes.push(det);

        // Authentic FM Operator modulating Osc 1 frequency
        if (fmAmt > 0.01) {
          const fmMod = ctx.createOscillator();
          fmMod.type = 'sine';
          fmMod.frequency.setValueAtTime(startFreq * fmRatio, now);
          if (synthPatch.glideSec > 0.005 && startFreq !== targetFreq) {
            fmMod.frequency.exponentialRampToValueAtTime(
              targetFreq * fmRatio,
              now + synthPatch.glideSec
            );
          }
          const fmGain = ctx.createGain();
          const modHz = startFreq * fmAmt * 3.8;
          fmGain.gain.setValueAtTime(modHz, now);
          fmGain.gain.exponentialRampToValueAtTime(
            Math.max(1, modHz * Math.max(0.15, synthPatch.sustain)),
            now + Math.max(0.05, synthPatch.decay)
          );
          fmMod.connect(fmGain);
          fmGain.connect(o1.frequency);
          nodes.push(fmGain);
          sources.push(fmMod);
        }

        if (synthPatch.osc2Mix > 0.02) {
          const o2 = ctx.createOscillator();
          o2.type = synthPatch.osc2Wave;
          const octMult = Math.pow(2, synthPatch.osc2Octave);
          o2.frequency.setValueAtTime(startFreq * octMult, now);
          if (synthPatch.glideSec > 0.005 && startFreq !== targetFreq) {
            o2.frequency.exponentialRampToValueAtTime(
              targetFreq * octMult,
              now + synthPatch.glideSec
            );
          }
          const d2 = det + synthPatch.osc2Detune;
          o2.detune.setValueAtTime(d2 + bendCents, now);
          const g2 = ctx.createGain();
          g2.gain.value = voiceGainScale * synthPatch.osc2Mix * 0.55;
          o2.connect(g2);
          g2.connect(voiceTarget);
          nodes.push(g2);
          sources.push(o2);
          oscs.push(o2);
          baseDetunes.push(d2);
        }
      });

      if (synthPatch.subLevel > 0.02) {
        const subMult = synthPatch.subOctave === -2 ? 0.25 : 0.5;
        const sub = ctx.createOscillator();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(startFreq * subMult, now);
        if (synthPatch.glideSec > 0.005 && startFreq !== targetFreq) {
          sub.frequency.exponentialRampToValueAtTime(
            targetFreq * subMult,
            now + synthPatch.glideSec
          );
        }
        sub.detune.setValueAtTime(bendCents, now);
        const subG = ctx.createGain();
        subG.gain.value = synthPatch.subLevel * 0.55;
        sub.connect(subG);
        subG.connect(filter);
        nodes.push(subG);
        sources.push(sub);
        oscs.push(sub);
        baseDetunes.push(0);
      }

      const liveNoiseBuf = this.pickNoiseBuffer(synthPatch.noiseType, this.noiseBuffer);
      if (synthPatch.noiseLevel > 0.005 && liveNoiseBuf) {
        const nSrc = ctx.createBufferSource();
        nSrc.buffer = liveNoiseBuf;
        nSrc.loop = true;
        const nG = ctx.createGain();
        nG.gain.value =
          synthPatch.noiseLevel * (synthPatch.noiseType === 'vinyl' ? 0.72 : 0.35);
        nSrc.connect(nG);
        nG.connect(filter);
        nodes.push(nG);
        sources.push(nSrc);
      }

      let modFilterGain: GainNode | undefined;
      if ((synthPatch.lfoTarget !== 'off' && synthPatch.lfoDepth > 0.01) || this.modWheel > 0.01) {
        const lfo = ctx.createOscillator();
        lfo.type = synthPatch.lfoWave ?? 'sine';
        lfo.frequency.setValueAtTime(Math.max(0.1, synthPatch.lfoRate), now);
        const lfoG = ctx.createGain();
        if (synthPatch.lfoTarget === 'pitch') {
          lfoG.gain.value = synthPatch.lfoDepth * 42;
          oscs.forEach((o) => lfoG.connect(o.detune));
        } else if (synthPatch.lfoTarget === 'filter') {
          lfoG.gain.value =
            (synthPatch.lfoDepth + this.modWheel * 0.8) * Math.max(300, baseCut * 0.7);
          lfoG.connect(filter.frequency);
          modFilterGain = lfoG;
        } else if (synthPatch.lfoTarget === 'amp') {
          lfoG.gain.value = synthPatch.lfoDepth * amp * 0.42;
          lfoG.connect(env.gain);
        } else if (this.modWheel > 0.01) {
          lfoG.gain.value = this.modWheel * Math.max(400, baseCut * 0.9);
          lfoG.connect(filter.frequency);
          modFilterGain = lfoG;
        }
        lfo.connect(lfoG);
        nodes.push(lfoG);
        sources.push(lfo);
      }

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(amp, now + Math.max(0.002, synthPatch.attack));
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0005, amp * Math.max(0.04, synthPatch.sustain)),
        now + Math.max(0.002, synthPatch.attack) + Math.max(0.02, synthPatch.decay)
      );

      sources.forEach((s) => s.start(now));
      this.liveVoices.set(noteKey, {
        sources,
        oscs,
        baseDetunes,
        filterNode: filter,
        modFilterGain,
        modBaseCutoff: baseCut,
        env,
        nodes,
        releaseSec: Math.max(0.03, synthPatch.release),
      });
      return;
    }

    // Default upgraded GM live synthesis
    const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = Math.max(-1, Math.min(1, (trackPan - 64) / 64));
      pan.connect(bus);
    }
    const out: AudioNode = pan ?? bus;
    const env = ctx.createGain();
    env.connect(out);
    const nodes: AudioNode[] = pan ? [pan, env] : [env];
    const sources: AudioScheduledSourceNode[] = [];
    const freq = targetFreq;

    let attack = 0.01;
    let sustainFrac = 0.72;
    let releaseSec = 0.26;
    let wave: OscillatorType = 'triangle';
    let wave2: OscillatorType | null = null;
    let detune2 = 4;
    let cutoff = Math.min(6800, freq * 5.8);

    if (program >= 8 && program <= 15) {
      wave = 'sine';
      wave2 = 'sine';
      detune2 = 0;
      cutoff = 9000;
      attack = 0.005;
      sustainFrac = 0.35;
      releaseSec = 0.55;
    } else if (program >= 16 && program <= 23) {
      wave = 'sine';
      wave2 = 'triangle';
      detune2 = 1200;
      cutoff = 4500;
      attack = 0.015;
      sustainFrac = 0.85;
      releaseSec = 0.1;
    } else if (program >= 24 && program <= 31) {
      wave = 'sawtooth';
      cutoff = Math.min(4800, freq * 5.5);
      attack = 0.004;
      sustainFrac = 0.42;
      releaseSec = 0.22;
    } else if (program >= 32 && program <= 39) {
      wave = 'sine';
      wave2 = program >= 38 ? 'sawtooth' : 'triangle';
      detune2 = 0;
      cutoff = program >= 38 ? 1400 : 680;
      attack = 0.007;
      sustainFrac = 0.75;
      releaseSec = 0.14;
    } else if (program >= 40 && program <= 55) {
      wave = 'sawtooth';
      wave2 = 'sawtooth';
      detune2 = 12;
      cutoff = Math.min(2800, freq * 3.8);
      attack = 0.18;
      sustainFrac = 0.85;
      releaseSec = 0.42;
    } else if (program >= 56 && program <= 71) {
      wave = 'sawtooth';
      cutoff = Math.min(4200, freq * 4.8);
      attack = 0.04;
      sustainFrac = 0.82;
      releaseSec = 0.18;
    } else if (program >= 72 && program <= 79) {
      wave = 'sine';
      cutoff = 5000;
      attack = 0.07;
      sustainFrac = 0.88;
      releaseSec = 0.2;
    } else if (program >= 80 && program <= 87) {
      wave = program === 80 ? 'square' : 'sawtooth';
      wave2 = program === 80 ? 'square' : 'sawtooth';
      detune2 = 8;
      cutoff = Math.min(6200, freq * 6);
      attack = 0.01;
      sustainFrac = 0.86;
      releaseSec = 0.18;
    } else if (program >= 88 && program <= 103) {
      wave = 'triangle';
      wave2 = 'sawtooth';
      detune2 = 10;
      cutoff = Math.min(2100, freq * 2.8);
      attack = 0.3;
      sustainFrac = 0.85;
      releaseSec = 0.65;
    } else {
      wave = program >= 4 && program <= 5 ? 'sine' : 'triangle';
      wave2 = program >= 4 && program <= 5 ? 'triangle' : 'sawtooth';
      detune2 = program >= 4 && program <= 5 ? 0 : 4;
      cutoff = Math.min(6800, freq * (program >= 4 && program <= 5 ? 4.8 : 6.2));
      attack = 0.008;
      sustainFrac = 0.46;
      releaseSec = 0.28;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);
    filter.connect(env);
    nodes.push(filter);

    const oscs: OscillatorNode[] = [];
    const baseDetunes: number[] = [];

    const o1 = ctx.createOscillator();
    o1.type = wave;
    o1.frequency.setValueAtTime(freq, now);
    o1.connect(filter);
    sources.push(o1);
    oscs.push(o1);
    baseDetunes.push(0);

    if (wave2) {
      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      o2.type = wave2;
      o2.frequency.setValueAtTime(freq, now);
      o2.detune.setValueAtTime(detune2, now);
      g2.gain.value = program >= 32 && program <= 39 ? 0.55 : 0.26;
      o2.connect(g2);
      g2.connect(filter);
      nodes.push(g2);
      sources.push(o2);
      oscs.push(o2);
      baseDetunes.push(detune2);
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(amp, now + attack);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0005, amp * sustainFrac), now + attack + 0.35);

    sources.forEach((s) => s.start(now));
    this.liveVoices.set(noteKey, { sources, oscs, baseDetunes, env, nodes, releaseSec });
  }

  public stopLiveNote(noteKey: string): void {
    const voice = this.liveVoices.get(noteKey);
    if (!voice || !this.ctx) return;
    this.liveVoices.delete(noteKey);

    const now = this.ctx.currentTime;
    try {
      voice.env.gain.cancelScheduledValues(now);
      voice.env.gain.setValueAtTime(Math.max(0.0001, voice.env.gain.value), now);
      voice.env.gain.exponentialRampToValueAtTime(0.0001, now + voice.releaseSec);
    } catch {
      // ignore
    }

    const stopAt = now + voice.releaseSec + 0.04;
    let remaining = voice.sources.length;
    voice.sources.forEach((src) => {
      src.onended = () => {
        try {
          src.disconnect();
        } catch {
          // ignore
        }
        remaining--;
        if (remaining <= 0) {
          voice.nodes.forEach((n) => {
            try {
              n.disconnect();
            } catch {
              // ignore
            }
          });
        }
      };
      try {
        src.stop(stopAt);
      } catch {
        remaining--;
      }
    });
  }

  public stopAllLiveNotes(): void {
    const keys = Array.from(this.liveVoices.keys());
    for (const k of keys) {
      this.stopLiveNote(k);
    }
    this.lastLiveFreq = null;
  }

  public start(
    getProject: () => MidiProject,
    fromTick: number,
    onEnded?: () => void
  ): void {
    this.stop();
    const ctx = this.ensureContext();
    this.ensureSessionBus(ctx);
    this.projectRef = getProject;
    this.onEnded = onEnded ?? null;
    this.isPlaying = true;
    this.startTick = Math.max(0, fromTick);
    this.startCtxTime = ctx.currentTime + 0.04;
    this.nextScheduleTick = this.startTick;
    this.trackCursors.clear();

    const project = getProject();
    if (this.masterFx.delaySync) {
      this.setMasterFx(this.masterFx, project.bpm);
    }
    const beatTicks = Math.max(
      1,
      Math.round(project.ppq * (4 / Math.max(1, project.timeSigDenom)))
    );
    this.nextMetronomeTick = Math.ceil(this.startTick / beatTicks) * beatTicks;
    this.nextSidechainTick = Math.ceil(this.startTick / beatTicks) * beatTicks;

    this.timerId = window.setInterval(() => this.schedulerTick(), 25);
    this.schedulerTick();
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.activeSources.size > 0) {
      for (const src of this.activeSources) {
        try {
          src.onended = null;
          src.stop();
        } catch {
          // already stopped
        }
        try {
          src.disconnect();
        } catch {
          // ignore
        }
      }
      this.activeSources.clear();
    }
    this.activeVoicesCount = 0;
    this.trackCursors.clear();
    if (this.fxBus && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.fxBus.sidechainGain.gain.cancelScheduledValues(now);
        this.fxBus.sidechainGain.gain.setValueAtTime(1, now);
      } catch {
        // ignore
      }
    }
    if (this.sessionBus) {
      try {
        this.sessionBus.disconnect();
      } catch {
        // ignore
      }
      this.sessionBus = null;
    }
  }

  private schedulerTick(): void {
    if (!this.isPlaying || !this.ctx) return;
    const ctx = this.ctx;
    const bus = this.ensureSessionBus(ctx);
    const project = this.projectRef();
    const barTicks = ticksPerBar(project);
    const beatTicks = Math.max(
      1,
      Math.round(project.ppq * (4 / Math.max(1, project.timeSigDenom)))
    );
    const ticksPerSec = (project.bpm / 60) * project.ppq;
    const lookaheadSec = 0.14;
    const horizonTime = ctx.currentTime + lookaheadSec;
    const horizonTick = this.startTick + (horizonTime - this.startCtxTime) * ticksPerSec;

    const loopActive = project.loopEnabled && project.loopEndBar > project.loopStartBar;
    const loopStartTick = project.loopStartBar * barTicks;
    const loopEndTick = project.loopEndBar * barTicks;
    const songEndTick = Math.max(barTicks, project.totalBars * barTicks);
    const effectiveEnd = loopActive ? loopEndTick : songEndTick;

    const anySolo = project.tracks.some((t) => t.solo);

    const scheduleRange = (fromT: number, toT: number, timeOffsetSec: number) => {
      let scheduledThisTick = 0;
      const maxPerTick = 32;

      for (const trk of project.tracks) {
        const audible = anySolo ? trk.solo : !trk.mute;
        if (!audible) continue;
        const notes = trk.notes;
        const len = notes.length;
        if (len === 0) continue;

        const tVol = trk.volume / 127;
        const tPan = (trk.pan - 64) / 64;

        let idx = this.trackCursors.get(trk.id) ?? 0;
        if (idx > len || (idx > 0 && notes[idx - 1].startTick >= fromT)) {
          idx = 0;
        }
        while (idx < len && notes[idx].startTick < fromT) {
          idx++;
        }
        this.trackCursors.set(trk.id, idx);

        for (let i = idx; i < len; i++) {
          const n = notes[i];
          if (n.startTick >= toT) {
            this.trackCursors.set(trk.id, i);
            break;
          }
          if (n.startTick >= fromT) {
            if (
              scheduledThisTick >= maxPerTick ||
              this.activeVoicesCount >= this.maxConcurrentVoices
            ) {
              continue;
            }
            scheduledThisTick++;
            const noteTime =
              this.startCtxTime + (n.startTick - this.startTick) / ticksPerSec + timeOffsetSec;
            const durSec = Math.min(12, Math.max(0.04, n.durationTicks / ticksPerSec));
            this.triggerVoice(
              ctx,
              bus,
              Math.max(ctx.currentTime + 0.004, noteTime),
              trk.channel,
              trk.program,
              n.pitch,
              n.velocity,
              durSec,
              tVol,
              tPan,
              true,
              this.noiseBuffer,
              trk.synthPatch,
              trk.drumKit
            );
          }
          if (i === len - 1) {
            this.trackCursors.set(trk.id, len);
          }
        }
      }

      // BPM-synced Sidechain Pump envelope (house / EDM ducking on every beat)
      const pumpAmt = Math.max(0, Math.min(0.85, this.masterFx.sidechainAmount ?? 0));
      if (pumpAmt > 0.01 && this.fxBus) {
        const beatDurSec = beatTicks / ticksPerSec;
        let st = this.nextSidechainTick;
        while (st < toT) {
          if (st >= fromT) {
            const pTime = Math.max(
              ctx.currentTime + 0.004,
              this.startCtxTime + (st - this.startTick) / ticksPerSec + timeOffsetSec
            );
            const g = this.fxBus.sidechainGain.gain;
            const duck = Math.max(0.12, 1 - pumpAmt);
            g.setValueAtTime(1, pTime);
            g.linearRampToValueAtTime(duck, pTime + 0.012);
            g.exponentialRampToValueAtTime(1, pTime + Math.min(0.45, beatDurSec * 0.72));
          }
          st += beatTicks;
        }
        this.nextSidechainTick = st;
      } else {
        this.nextSidechainTick = Math.ceil(toT / beatTicks) * beatTicks;
      }

      if (this.metronomeEnabled) {
        let mt = this.nextMetronomeTick;
        while (mt < toT) {
          if (mt >= fromT) {
            const mTime =
              this.startCtxTime + (mt - this.startTick) / ticksPerSec + timeOffsetSec;
            const isDownbeat = mt % barTicks === 0;
            this.triggerMetronome(ctx, bus, Math.max(ctx.currentTime + 0.004, mTime), isDownbeat);
          }
          mt += beatTicks;
        }
        this.nextMetronomeTick = mt;
      } else {
        this.nextMetronomeTick = Math.ceil(toT / beatTicks) * beatTicks;
      }
    };

    if (horizonTick >= effectiveEnd) {
      scheduleRange(this.nextScheduleTick, effectiveEnd, 0);
      if (loopActive && loopEndTick > loopStartTick) {
        const loopDurTicks = loopEndTick - loopStartTick;
        const nextAnchorTime =
          this.startCtxTime + (loopEndTick - this.startTick) / ticksPerSec;
        this.startTick = loopStartTick;
        this.startCtxTime = nextAnchorTime;
        this.nextScheduleTick = loopStartTick;
        this.nextMetronomeTick = Math.ceil(loopStartTick / beatTicks) * beatTicks;
        this.nextSidechainTick = Math.ceil(loopStartTick / beatTicks) * beatTicks;
        this.trackCursors.clear();
        const newHorizon =
          this.startTick + Math.min(loopDurTicks, (horizonTime - this.startCtxTime) * ticksPerSec);
        if (newHorizon > this.nextScheduleTick) {
          scheduleRange(this.nextScheduleTick, newHorizon, 0);
          this.nextScheduleTick = newHorizon;
        }
      } else {
        this.stop();
        this.onEnded?.();
        return;
      }
    } else if (horizonTick > this.nextScheduleTick) {
      scheduleRange(this.nextScheduleTick, horizonTick, 0);
      this.nextScheduleTick = horizonTick;
    }
  }

  private createVoiceTracker(isPlayback: boolean, initialNodes: AudioNode[]) {
    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [...initialNodes];
    let pending = 0;
    let counted = false;

    const finalizeIfDone = () => {
      if (pending > 0) return;
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
      nodes.length = 0;
      if (counted) {
        counted = false;
        this.activeVoicesCount = Math.max(0, this.activeVoicesCount - 1);
      }
    };

    return {
      trackNode: <T extends AudioNode>(node: T): T => {
        nodes.push(node);
        return node;
      },
      registerSource: (src: AudioScheduledSourceNode) => {
        if (!counted && isPlayback) {
          counted = true;
          this.activeVoicesCount++;
        }
        pending++;
        sources.push(src);
        if (isPlayback) {
          this.activeSources.add(src);
        }
        src.onended = () => {
          if (isPlayback) {
            this.activeSources.delete(src);
          }
          try {
            src.disconnect();
          } catch {
            // ignore
          }
          pending--;
          finalizeIfDone();
        };
      },
      cleanupIfEmpty: () => {
        if (sources.length === 0) {
          finalizeIfDone();
        }
      },
    };
  }

  private triggerMetronome(
    ctx: AudioContext,
    targetBus: AudioNode,
    time: number,
    accent: boolean
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, time);
    gain.gain.setValueAtTime(accent ? 0.16 : 0.09, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    osc.connect(gain);
    gain.connect(targetBus);
    this.activeSources.add(osc);
    osc.onended = () => {
      this.activeSources.delete(osc);
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(time);
    osc.stop(time + 0.05);
  }

  private triggerVoice(
    ctx: BaseAudioContext,
    targetBus: AudioNode,
    time: number,
    channel: number,
    program: number,
    pitch: number,
    velocity: number,
    durationSec: number,
    trackVol: number,
    trackPan: number,
    isPlayback: boolean,
    noiseBuf?: AudioBuffer | null,
    synthPatch?: SynthPatch,
    drumKit?: DrumKitId
  ): void {
    if (isPlayback && this.activeVoicesCount >= this.maxConcurrentVoices) return;

    const vel = Math.max(0.05, Math.min(1, velocity / 127));
    const gainLevel = vel * trackVol * 0.34;

    const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = Math.max(-1, Math.min(1, trackPan));
      pan.connect(targetBus);
    }
    const outNode: AudioNode = pan ?? targetBus;
    const tracker = this.createVoiceTracker(isPlayback, pan ? [pan] : []);

    if (channel === 9) {
      this.triggerDrum(
        ctx,
        time,
        pitch,
        gainLevel * 1.48,
        outNode,
        tracker,
        noiseBuf ?? this.noiseBuffer,
        drumKit ?? 'acoustic'
      );
      tracker.cleanupIfEmpty();
      return;
    }

    const freq = midiToFreq(pitch);

    // Custom Soundtrap-style synth patch engine takes full priority
    if (synthPatch) {
      this.synthCustomPatch(
        ctx,
        time,
        freq,
        gainLevel * synthPatch.gainTrim,
        durationSec,
        outNode,
        synthPatch,
        noiseBuf ?? this.noiseBuffer,
        tracker
      );
      tracker.cleanupIfEmpty();
      return;
    }

    // Standard GM program fallback
    if (program >= 8 && program <= 15) {
      this.synthBell(
        ctx,
        time,
        freq,
        gainLevel,
        Math.min(2.2, durationSec + 0.25),
        outNode,
        tracker
      );
    } else if (program >= 16 && program <= 23) {
      this.synthOrgan(ctx, time, freq, gainLevel * 0.8, durationSec, outNode, tracker);
    } else if (program >= 24 && program <= 31) {
      this.synthPluck(
        ctx,
        time,
        freq,
        gainLevel,
        Math.min(1.6, durationSec + 0.15),
        outNode,
        tracker
      );
    } else if (program >= 32 && program <= 39) {
      this.synthBass(
        ctx,
        time,
        freq,
        gainLevel * 1.25,
        durationSec,
        outNode,
        program >= 38,
        tracker
      );
    } else if (program >= 40 && program <= 55) {
      this.synthStrings(ctx, time, freq, gainLevel * 0.72, durationSec, outNode, tracker);
    } else if (program >= 56 && program <= 71) {
      this.synthBrass(ctx, time, freq, gainLevel * 0.82, durationSec, outNode, tracker);
    } else if (program >= 72 && program <= 79) {
      this.synthFlute(ctx, time, freq, gainLevel * 0.9, durationSec, outNode, tracker);
    } else if (program >= 80 && program <= 87) {
      this.synthLead(
        ctx,
        time,
        freq,
        gainLevel * 0.82,
        durationSec,
        outNode,
        program === 80,
        tracker
      );
    } else if (program >= 88 && program <= 103) {
      this.synthPad(ctx, time, freq, gainLevel * 0.65, durationSec, outNode, tracker);
    } else {
      this.synthPiano(
        ctx,
        time,
        freq,
        gainLevel,
        durationSec,
        outNode,
        program >= 4 && program <= 5,
        tracker
      );
    }
    tracker.cleanupIfEmpty();
  }

  private synthCustomPatch(
    ctx: BaseAudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    patch: SynthPatch,
    noiseBuffer: AudioBuffer | null,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>
  ): void {
    const env = tracker.trackNode(ctx.createGain());
    env.connect(out);

    let postFilterTarget: AudioNode = env;
    if (patch.drive > 0.02) {
      const shaper = tracker.trackNode(ctx.createWaveShaper());
      shaper.curve = this.getDriveCurve(patch.drive);
      shaper.oversample = '2x';
      shaper.connect(env);
      postFilterTarget = shaper;
    }

    const filter = tracker.trackNode(ctx.createBiquadFilter());
    filter.type = patch.filterType;
    filter.Q.value = Math.max(0.3, Math.min(16, patch.filterResonance));
    const keyTrack = Math.max(0, Math.min(1, patch.filterKeyTrack ?? 0));
    const keyMult = keyTrack > 0 ? Math.pow(freq / 261.63, keyTrack * 0.75) : 1;
    const baseCut = Math.max(60, Math.min(18000, patch.filterCutoff * keyMult));
    const peakCut = Math.max(60, Math.min(18000, baseCut + patch.filterEnvAmount));
    const decay = Math.max(0.02, patch.decay);
    const fAtk = Math.max(0.002, patch.filterAttack ?? 0.004);
    const fDec = Math.max(0.025, patch.filterDecay ?? decay);
    const attack = Math.max(0.002, patch.attack);
    const release = Math.max(0.03, patch.release);
    const sustain = Math.max(0.04, Math.min(1, patch.sustain));
    const stopTime = time + dur + release + 0.05;

    filter.frequency.setValueAtTime(fAtk > 0.015 ? baseCut : peakCut, time);
    if (fAtk > 0.015) {
      filter.frequency.exponentialRampToValueAtTime(peakCut, time + fAtk);
    }
    filter.frequency.exponentialRampToValueAtTime(baseCut, time + fAtk + fDec);
    filter.connect(postFilterTarget);

    const detunes = buildUnisonDetunes(patch.unisonVoices, patch.unisonSpread);
    const voiceScale = 1 / Math.sqrt(detunes.length);
    const width = Math.max(0, Math.min(1, patch.unisonWidth ?? 0.65));
    const fmAmt = Math.max(0, Math.min(1, patch.fmAmount ?? 0));
    const fmRatio = Math.max(0.5, Math.min(8, patch.fmRatio ?? 2));
    const oscList: OscillatorNode[] = [];

    detunes.forEach((det, idx) => {
      const stereoPos =
        detunes.length <= 1 ? 0 : ((idx / (detunes.length - 1)) * 2 - 1) * width;
      const vPan =
        detunes.length > 1 && typeof ctx.createStereoPanner === 'function'
          ? tracker.trackNode(ctx.createStereoPanner())
          : null;
      if (vPan) {
        vPan.pan.value = stereoPos;
        vPan.connect(filter);
      }
      const voiceTarget: AudioNode = vPan ?? filter;

      const o1 = ctx.createOscillator();
      o1.type = patch.osc1Wave;
      o1.frequency.setValueAtTime(freq, time);
      o1.detune.setValueAtTime(det, time);
      const g1 = tracker.trackNode(ctx.createGain());
      g1.gain.value = voiceScale * 0.72;
      o1.connect(g1);
      g1.connect(voiceTarget);
      tracker.registerSource(o1);
      o1.start(time);
      o1.stop(stopTime);
      oscList.push(o1);

      if (fmAmt > 0.01) {
        const fmMod = ctx.createOscillator();
        fmMod.type = 'sine';
        fmMod.frequency.setValueAtTime(freq * fmRatio, time);
        const fmGain = tracker.trackNode(ctx.createGain());
        const modHz = freq * fmAmt * 3.8;
        fmGain.gain.setValueAtTime(modHz, time);
        fmGain.gain.exponentialRampToValueAtTime(
          Math.max(1, modHz * sustain),
          time + Math.max(0.05, decay)
        );
        fmMod.connect(fmGain);
        fmGain.connect(o1.frequency);
        tracker.registerSource(fmMod);
        fmMod.start(time);
        fmMod.stop(stopTime);
      }

      if (patch.osc2Mix > 0.02) {
        const o2 = ctx.createOscillator();
        o2.type = patch.osc2Wave;
        o2.frequency.setValueAtTime(freq * Math.pow(2, patch.osc2Octave), time);
        o2.detune.setValueAtTime(det + patch.osc2Detune, time);
        const g2 = tracker.trackNode(ctx.createGain());
        g2.gain.value = voiceScale * patch.osc2Mix * 0.55;
        o2.connect(g2);
        g2.connect(voiceTarget);
        tracker.registerSource(o2);
        o2.start(time);
        o2.stop(stopTime);
        oscList.push(o2);
      }
    });

    if (patch.subLevel > 0.02) {
      const subMult = patch.subOctave === -2 ? 0.25 : 0.5;
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq * subMult, time);
      const subG = tracker.trackNode(ctx.createGain());
      subG.gain.value = patch.subLevel * 0.55;
      sub.connect(subG);
      subG.connect(filter);
      tracker.registerSource(sub);
      sub.start(time);
      sub.stop(stopTime);
      oscList.push(sub);
    }

    const playNoiseBuf = this.pickNoiseBuffer(patch.noiseType, noiseBuffer);
    if (patch.noiseLevel > 0.005 && playNoiseBuf) {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = playNoiseBuf;
      nSrc.loop = true;
      const nG = tracker.trackNode(ctx.createGain());
      nG.gain.value = patch.noiseLevel * (patch.noiseType === 'vinyl' ? 0.68 : 0.32);
      nSrc.connect(nG);
      nG.connect(filter);
      tracker.registerSource(nSrc);
      nSrc.start(time);
      nSrc.stop(stopTime);
    }

    if (patch.lfoTarget !== 'off' && patch.lfoDepth > 0.01) {
      const lfo = ctx.createOscillator();
      lfo.type = patch.lfoWave ?? 'sine';
      lfo.frequency.setValueAtTime(Math.max(0.1, patch.lfoRate), time);
      const lfoG = tracker.trackNode(ctx.createGain());
      if (patch.lfoTarget === 'pitch') {
        lfoG.gain.value = patch.lfoDepth * 42;
        oscList.forEach((o) => lfoG.connect(o.detune));
      } else if (patch.lfoTarget === 'filter') {
        lfoG.gain.value = patch.lfoDepth * Math.max(300, baseCut * 0.7);
        lfoG.connect(filter.frequency);
      } else if (patch.lfoTarget === 'amp') {
        lfoG.gain.value = patch.lfoDepth * amp * 0.42;
        lfoG.connect(env.gain);
      }
      lfo.connect(lfoG);
      tracker.registerSource(lfo);
      lfo.start(time);
      lfo.stop(stopTime);
    }

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + Math.min(attack, Math.max(0.02, dur * 0.85)));
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.0005, amp * sustain),
      time + Math.min(dur, attack + decay)
    );
    env.gain.setValueAtTime(Math.max(0.0005, amp * sustain), time + dur);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + release);
  }

  private synthPiano(
    ctx: BaseAudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    electric: boolean,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>
  ): void {
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const filter = tracker.trackNode(ctx.createBiquadFilter());
    const env = tracker.trackNode(ctx.createGain());

    o1.type = electric ? 'sine' : 'triangle';
    o2.type = electric ? 'triangle' : 'sawtooth';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(electric ? freq * 2 : freq, time);
    o2.detune.setValueAtTime(electric ? 0 : 4, time);

    const o2Gain = tracker.trackNode(ctx.createGain());
    o2Gain.gain.value = electric ? 0.2 : 0.24;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(7200, freq * (electric ? 5 : 6.5)), time);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(260, freq * 1.8),
      time + Math.max(0.25, dur)
    );

    const release = 0.22;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.008);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, amp * 0.38), time + Math.min(dur, 0.45));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + release);

    o1.connect(filter);
    o2.connect(o2Gain);
    o2Gain.connect(filter);
    filter.connect(env);
    env.connect(out);

    tracker.registerSource(o1);
    tracker.registerSource(o2);
    o1.start(time);
    o2.start(time);
    o1.stop(time + dur + release + 0.02);
    o2.stop(time + dur + release + 0.02);
  }

  private synthBell(
    ctx: BaseAudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>
  ): void {
    const carrier = ctx.createOscillator();
    const over = ctx.createOscillator();
    const overGain = tracker.trackNode(ctx.createGain());
    const env = tracker.trackNode(ctx.createGain());

    carrier.type = 'sine';
    over.type = 'sine';
    carrier.frequency.setValueAtTime(freq, time);
    over.frequency.setValueAtTime(freq * 2.756, time);
    overGain.gain.setValueAtTime(amp * 0.35, time);
    overGain.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(dur, 0.5));

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.35, dur));

    carrier.connect(env);
    over.connect(overGain);
    overGain.connect(env);
    env.connect(out);

    tracker.registerSource(carrier);
    tracker.registerSource(over);
    carrier.start(time);
    over.start(time);
    carrier.stop(time + Math.max(0.4, dur) + 0.03);
    over.stop(time + Math.max(0.4, dur) + 0.03);
  }

  private synthOrgan(
    ctx: BaseAudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>
  ): void {
    const ratios = [1, 2, 3];
    const gains = [0.6, 0.25, 0.15];
    const env = tracker.trackNode(ctx.createGain());
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.015);
    env.gain.setValueAtTime(amp, time + dur);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.06);
    env.connect(out);

    ratios.forEach((r, idx) => {
      const o = ctx.createOscillator();
      const g = tracker.trackNode(ctx.createGain());
      o.type = 'sine';
      o.frequency.setValueAtTime(freq * r, time);
      g.gain.value = gains[idx];
      o.connect(g);
      g.connect(env);
      tracker.registerSource(o);
      o.start(time);
      o.stop(time + dur + 0.08);
    });
  }

  private synthPluck(
    ctx: BaseAudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>
  ): void {
    const osc = ctx.createOscillator();
    const filter = tracker.trackNode(ctx.createBiquadFilter());
    const env = tracker.trackNode(ctx.createGain());
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(Math.min(5600, freq * 7), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.4), time + 0.35);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.28, dur));

    osc.connect(filter);
    filter.connect(env);
    env.connect(out);
    tracker.registerSource(osc);
    osc.start(time);
    osc.stop(time + Math.max(0.32, dur) + 0.02);
  }

  private synthBass(
    ctx: BaseAudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    synthStyle: boolean,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>
  ): void {
    const sub = ctx.createOscillator();
    const body = ctx.createOscillator();
    const filter = tracker.trackNode(ctx.createBiquadFilter());
    const env = tracker.trackNode(ctx.createGain());

    sub.type = 'sine';
    body.type = synthStyle ? 'sawtooth' : 'triangle';
    sub.frequency.setValueAtTime(freq, time);
    body.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.Q.value = synthStyle ? 3.2 : 1.0;
    filter.frequency.setValueAtTime(synthStyle ? 1800 : 720, time);
    filter.frequency.exponentialRampToValueAtTime(
      synthStyle ? 280 : 180,
      time + Math.min(0.28, dur)
    );

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.007);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, amp * 0.5), time + Math.min(0.2, dur));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.08);

    sub.connect(filter);
    body.connect(filter);
    filter.connect(env);
    env.connect(out);
    tracker.registerSource(sub);
    tracker.registerSource(body);
    sub.start(time);
    body.start(time);
    sub.stop(time + dur + 0.1);
    body.stop(time + dur + 0.1);
  }

  private synthStrings(
    ctx: BaseAudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>
  ): void {
    const filter = tracker.trackNode(ctx.createBiquadFilter());
    const env = tracker.trackNode(ctx.createGain());
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2800, freq * 3.8), time);

    const attack = Math.min(0.22, dur * 0.35);
    const release = 0.32;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + attack);
    env.gain.setValueAtTime(amp * 0.85, time + dur);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + release);

    filter.connect(env);
    env.connect(out);

    [-7, 7].forEach((det) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, time);
      o.detune.setValueAtTime(det, time);
      o.connect(filter);
      tracker.registerSource(o);
      o.start(time);
      o.stop(time + dur + release + 0.03);
    });
  }

  private synthBrass(
    ctx: BaseAudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>
  ): void {
    const osc = ctx.createOscillator();
    const filter = tracker.trackNode(ctx.createBiquadFilter());
    const env = tracker.trackNode(ctx.createGain());
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 1.4, time);
    filter.frequency.linearRampToValueAtTime(Math.min(4800, freq * 5.2), time + 0.08);
    filter.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 2.2), time + dur + 0.1);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.045);
    env.gain.setValueAtTime(amp * 0.8, time + dur);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.12);

    osc.connect(filter);
    filter.connect(env);
    env.connect(out);
    tracker.registerSource(osc);
    osc.start(time);
    osc.stop(time + dur + 0.15);
  }

  private synthFlute(
    ctx: BaseAudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>
  ): void {
    const osc = ctx.createOscillator();
    const env = tracker.trackNode(ctx.createGain());
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    const attack = Math.min(0.08, dur * 0.3);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + attack);
    env.gain.setValueAtTime(amp * 0.9, time + dur);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.14);

    osc.connect(env);
    env.connect(out);
    tracker.registerSource(osc);
    osc.start(time);
    osc.stop(time + dur + 0.16);
  }

  private synthLead(
    ctx: BaseAudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    square: boolean,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>
  ): void {
    const filter = tracker.trackNode(ctx.createBiquadFilter());
    const env = tracker.trackNode(ctx.createGain());
    filter.type = 'lowpass';
    filter.Q.value = 2.0;
    filter.frequency.setValueAtTime(Math.min(6800, freq * 6.5), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(450, freq * 2.5), time + dur + 0.08);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.01);
    env.gain.setValueAtTime(amp * 0.85, time + dur);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.14);

    filter.connect(env);
    env.connect(out);

    [-6, 6].forEach((det) => {
      const o = ctx.createOscillator();
      o.type = square ? 'square' : 'sawtooth';
      o.frequency.setValueAtTime(freq, time);
      o.detune.setValueAtTime(det, time);
      o.connect(filter);
      tracker.registerSource(o);
      o.start(time);
      o.stop(time + dur + 0.16);
    });
  }

  private synthPad(
    ctx: BaseAudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>
  ): void {
    const filter = tracker.trackNode(ctx.createBiquadFilter());
    const env = tracker.trackNode(ctx.createGain());
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2000, freq * 2.8), time);

    const attack = Math.min(0.45, dur * 0.4);
    const release = 0.55;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + attack);
    env.gain.setValueAtTime(amp * 0.85, time + dur);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + release);

    filter.connect(env);
    env.connect(out);

    [-10, 0, 10].forEach((det) => {
      const o = ctx.createOscillator();
      o.type = det === 0 ? 'triangle' : 'sawtooth';
      o.frequency.setValueAtTime(freq, time);
      o.detune.setValueAtTime(det, time);
      o.connect(filter);
      tracker.registerSource(o);
      o.start(time);
      o.stop(time + dur + release + 0.05);
    });
  }

  private triggerDrum(
    ctx: BaseAudioContext,
    time: number,
    pitch: number,
    amp: number,
    out: AudioNode,
    tracker: ReturnType<MidiSynthEngine['createVoiceTracker']>,
    noiseBuffer: AudioBuffer | null,
    kit: DrumKitId
  ): void {
    const is808 = kit === '808';
    const is909 = kit === '909';
    const isLofi = kit === 'lofi';
    const isElec = kit === 'electronic';

    // Lo-fi kit gentle warmth filter
    let target: AudioNode = out;
    if (isLofi) {
      const lp = tracker.trackNode(ctx.createBiquadFilter());
      lp.type = 'lowpass';
      lp.frequency.value = 3600;
      lp.connect(out);
      target = lp;
    }

    // Kick (35, 36)
    if (pitch === 35 || pitch === 36) {
      const osc = ctx.createOscillator();
      const env = tracker.trackNode(ctx.createGain());
      osc.type = 'sine';
      const startHz = is808 ? 160 : is909 ? 190 : isElec ? 175 : 145;
      const endHz = is808 ? 36 : is909 ? 46 : isLofi ? 48 : 42;
      const pitchDur = is808 ? 0.16 : is909 ? 0.09 : 0.12;
      const ampDur = is808 ? 0.56 : is909 ? 0.34 : isElec ? 0.36 : 0.25;
      osc.frequency.setValueAtTime(startHz, time);
      osc.frequency.exponentialRampToValueAtTime(endHz, time + pitchDur);
      env.gain.setValueAtTime(amp * (is808 ? 1.25 : 1.12), time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + ampDur);
      osc.connect(env);
      env.connect(target);
      tracker.registerSource(osc);
      osc.start(time);
      osc.stop(time + ampDur + 0.03);

      // Punch click transient for 909 / electronic kits
      if (is909 || isElec) {
        const click = ctx.createOscillator();
        const cEnv = tracker.trackNode(ctx.createGain());
        click.type = 'triangle';
        click.frequency.setValueAtTime(980, time);
        click.frequency.exponentialRampToValueAtTime(220, time + 0.02);
        cEnv.gain.setValueAtTime(amp * 0.45, time);
        cEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.025);
        click.connect(cEnv);
        cEnv.connect(target);
        tracker.registerSource(click);
        click.start(time);
        click.stop(time + 0.03);
      }
      return;
    }

    // Snare & Clap (38, 40, 39)
    if (pitch === 38 || pitch === 40 || pitch === 39) {
      const isClap = pitch === 39;
      if (noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;
        const filter = tracker.trackNode(ctx.createBiquadFilter());
        filter.type = 'bandpass';
        filter.frequency.value = isClap ? (is808 ? 1400 : 1650) : isLofi ? 1500 : isElec ? 2800 : 2200;
        filter.Q.value = isClap ? 1.3 : is909 ? 0.85 : 0.7;
        const env = tracker.trackNode(ctx.createGain());
        const tail = isClap ? (is808 ? 0.24 : 0.19) : isElec ? 0.24 : isLofi ? 0.14 : 0.16;
        env.gain.setValueAtTime(amp * (is808 ? 0.85 : 0.78), time);
        env.gain.exponentialRampToValueAtTime(0.0001, time + tail);
        noise.connect(filter);
        filter.connect(env);
        env.connect(target);
        tracker.registerSource(noise);
        noise.start(time);
        noise.stop(time + tail + 0.04);
      }
      if (!isClap) {
        const body = ctx.createOscillator();
        const bEnv = tracker.trackNode(ctx.createGain());
        body.type = is808 ? 'sine' : 'triangle';
        body.frequency.setValueAtTime(is909 ? 230 : isElec ? 250 : 195, time);
        body.frequency.exponentialRampToValueAtTime(is808 ? 110 : 120, time + 0.09);
        bEnv.gain.setValueAtTime(amp * (is909 ? 0.58 : 0.45), time);
        bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
        body.connect(bEnv);
        bEnv.connect(target);
        tracker.registerSource(body);
        body.start(time);
        body.stop(time + 0.14);
      }
      return;
    }

    // Hi-hats & Cymbals
    if (
      pitch === 42 ||
      pitch === 44 ||
      pitch === 46 ||
      pitch === 49 ||
      pitch === 51 ||
      pitch === 55 ||
      pitch === 57 ||
      pitch === 59
    ) {
      if (!noiseBuffer) return;
      const isCymbal = pitch === 49 || pitch === 51 || pitch === 55 || pitch === 57 || pitch === 59;
      const isOpen = pitch === 46 || isCymbal;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const hp = tracker.trackNode(ctx.createBiquadFilter());
      hp.type = 'highpass';
      hp.frequency.value = isCymbal ? (isLofi ? 3800 : 5200) : is808 ? 8200 : isLofi ? 5400 : 7600;
      const env = tracker.trackNode(ctx.createGain());
      const tail = isCymbal
        ? isElec
          ? 0.85
          : 0.65
        : isOpen
          ? is808
            ? 0.36
            : 0.26
          : is808
            ? 0.042
            : 0.055;
      env.gain.setValueAtTime(amp * (isCymbal ? 0.35 : 0.28), time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + tail);
      noise.connect(hp);
      hp.connect(env);
      env.connect(target);
      tracker.registerSource(noise);
      noise.start(time);
      noise.stop(time + tail + 0.03);
      return;
    }

    // Cowbell (56)
    if (pitch === 56) {
      const env = tracker.trackNode(ctx.createGain());
      env.gain.setValueAtTime(amp * 0.42, time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + (is808 ? 0.22 : 0.14));
      const bp = tracker.trackNode(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.value = is808 ? 780 : 720;
      bp.connect(env);
      env.connect(target);
      [540, 800].forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = f;
        o.connect(bp);
        tracker.registerSource(o);
        o.start(time);
        o.stop(time + 0.24);
      });
      return;
    }

    // Toms / misc percussion
    const baseFreq = Math.max(60, Math.min(480, (is808 ? 72 : 90) + (pitch - 41) * 18));
    const osc = ctx.createOscillator();
    const env = tracker.trackNode(ctx.createGain());
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.48, time);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.68, time + (is808 ? 0.26 : 0.16));
    env.gain.setValueAtTime(amp * 0.72, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + (is808 ? 0.34 : 0.2));
    osc.connect(env);
    env.connect(target);
    tracker.registerSource(osc);
    osc.start(time);
    osc.stop(time + (is808 ? 0.36 : 0.22));
  }
}

export const midiSynth = new MidiSynthEngine();
