import { ticksPerBar, type MidiProject } from './midiCodec';

function midiToFreq(pitch: number): number {
  return 440 * Math.pow(2, (pitch - 69) / 12);
}

function createImpulseResponse(ctx: BaseAudioContext, durationSec = 1.65, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      // Gentle one-pole low-pass filtering for warm acoustic tail instead of harsh white noise
      const white = Math.random() * 2 - 1;
      lp = lp + 0.35 * (white - lp);
      data[i] = lp * env;
    }
  }
  return buffer;
}

function createNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

export interface OfflineRenderOptions {
  sampleRate?: number;
  loopOnly?: boolean;
  includeReverb?: boolean;
  reverbMix?: number;
  masterVolume?: number;
  tailSec?: number;
}

class MidiSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private sessionBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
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
  private masterVolume = 0.8;
  private reverbMix = 0.16;
  private trackCursors = new Map<string, number>();
  private liveVoices = new Map<
    string,
    {
      sources: AudioScheduledSourceNode[];
      env: GainNode;
      nodes: AudioNode[];
      releaseSec: number;
    }
  >();

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      // Subtle studio stereo reverb parallel send
      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 1 - this.reverbMix * 0.22;

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = this.reverbMix;

      const convolver = this.ctx.createConvolver();
      convolver.buffer = createImpulseResponse(this.ctx, 1.6, 2.7);

      this.masterGain.connect(this.dryGain);
      this.dryGain.connect(compressor);

      this.masterGain.connect(convolver);
      convolver.connect(this.wetGain);
      this.wetGain.connect(compressor);

      compressor.connect(this.ctx.destination);

      this.noiseBuffer = createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private ensureSessionBus(ctx: AudioContext): GainNode {
    if (!this.sessionBus && this.masterGain) {
      const bus = ctx.createGain();
      bus.gain.value = 1;
      bus.connect(this.masterGain);
      this.sessionBus = bus;
    }
    return this.sessionBus || this.masterGain!;
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
  }

  public setReverbMix(mix: number): void {
    this.reverbMix = Math.max(0, Math.min(0.65, mix));
    if (this.wetGain && this.dryGain && this.ctx) {
      this.wetGain.gain.setTargetAtTime(this.reverbMix, this.ctx.currentTime, 0.02);
      this.dryGain.gain.setTargetAtTime(1 - this.reverbMix * 0.22, this.ctx.currentTime, 0.02);
    }
  }

  public getReverbMix(): number {
    return this.reverbMix;
  }

  /**
   * Renders the full project (or active loop region) into a stereo AudioBuffer
   * using OfflineAudioContext with the exact same synthesizer & stereo reverb.
   */
  public async renderProjectToAudioBuffer(
    project: MidiProject,
    options: OfflineRenderOptions = {}
  ): Promise<AudioBuffer> {
    const sampleRate = options.sampleRate ?? 44100;
    const includeReverb = options.includeReverb ?? true;
    const reverbMix = Math.max(0, Math.min(0.65, options.reverbMix ?? this.reverbMix));
    const masterVol = Math.max(0.05, Math.min(1, options.masterVolume ?? this.masterVolume));
    const tailSec = Math.max(0.4, Math.min(4.0, options.tailSec ?? (includeReverb ? 1.8 : 0.85)));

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
      (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    if (!OfflineCtx) {
      throw new Error('Seu navegador não suporta renderização offline de áudio (OfflineAudioContext).');
    }

    const offlineCtx = new OfflineCtx(2, totalFrames, sampleRate);
    const offlineNoise = createNoiseBuffer(offlineCtx);

    const compressor = offlineCtx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 16;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;

    const bus = offlineCtx.createGain();
    bus.gain.value = masterVol;

    const dry = offlineCtx.createGain();
    dry.gain.value = includeReverb ? 1 - reverbMix * 0.22 : 1;
    bus.connect(dry);
    dry.connect(compressor);

    if (includeReverb && reverbMix > 0.005) {
      const convolver = offlineCtx.createConvolver();
      convolver.buffer = createImpulseResponse(offlineCtx, 1.6, 2.7);
      const wet = offlineCtx.createGain();
      wet.gain.value = reverbMix;
      bus.connect(convolver);
      convolver.connect(wet);
      wet.connect(compressor);
    }

    compressor.connect(offlineCtx.destination);

    // Schedule all audible notes onto the offline context (guard against huge degenerate files)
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
          bus,
          relTime,
          trk.channel,
          trk.program,
          n.pitch,
          n.velocity,
          durSec,
          tVol,
          tPan,
          false,
          offlineNoise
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
    trackPan = 64
  ): void {
    const ctx = this.ensureContext();
    const bus = this.masterGain;
    if (!bus) return;
    this.triggerVoice(
      ctx,
      bus,
      ctx.currentTime + 0.005,
      channel,
      program,
      pitch,
      velocity,
      durationSec,
      trackVol / 127,
      (trackPan - 64) / 64,
      false
    );
  }

  public playCountInClick(accent: boolean): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    this.triggerMetronome(ctx, this.masterGain, ctx.currentTime + 0.005, accent);
  }

  /**
   * Starts a sustained live voice tied to `noteKey` (e.g. a physical keyboard key
   * or virtual piano dock key) with GM-matched synthesis routed through studio reverb.
   */
  public startLiveNote(
    noteKey: string,
    channel: number,
    program: number,
    pitch: number,
    velocity = 100,
    trackVol = 100,
    trackPan = 64
  ): void {
    this.stopLiveNote(noteKey);
    const ctx = this.ensureContext();
    const bus = this.masterGain;
    if (!bus) return;

    const vel = Math.max(0.08, Math.min(1, velocity / 127));
    const amp = vel * (trackVol / 127) * 0.34;
    const now = ctx.currentTime + 0.004;

    if (channel === 9) {
      this.triggerVoice(ctx, bus, now, channel, program, pitch, velocity, 0.25, trackVol / 127, (trackPan - 64) / 64, false);
      return;
    }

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
    const freq = midiToFreq(pitch);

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
      detune2 = 1200; // octave overtone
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
      // Acoustic / Electric piano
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

    const o1 = ctx.createOscillator();
    o1.type = wave;
    o1.frequency.setValueAtTime(freq, now);
    o1.connect(filter);
    sources.push(o1);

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
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(amp, now + attack);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0005, amp * sustainFrac), now + attack + 0.35);

    sources.forEach((s) => s.start(now));

    this.liveVoices.set(noteKey, { sources, env, nodes, releaseSec });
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
    const beatTicks = Math.max(1, Math.round(project.ppq * (4 / Math.max(1, project.timeSigDenom))));
    this.nextMetronomeTick = Math.ceil(this.startTick / beatTicks) * beatTicks;

    this.timerId = window.setInterval(() => this.schedulerTick(), 25);
    this.schedulerTick();
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    // Immediately stop and disconnect all scheduled playback nodes from previous file/run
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
    const beatTicks = Math.max(1, Math.round(project.ppq * (4 / Math.max(1, project.timeSigDenom))));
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
      // Cap total voices triggered within a single tick window to prevent audio thread saturation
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
        // Advance past notes already before fromT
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
            if (scheduledThisTick >= maxPerTick || this.activeVoicesCount >= this.maxConcurrentVoices) {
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
              true
            );
          }
          if (i === len - 1) {
            this.trackCursors.set(trk.id, len);
          }
        }
      }

      if (this.metronomeEnabled) {
        let mt = this.nextMetronomeTick;
        while (mt < toT) {
          if (mt >= fromT) {
            const mTime = this.startCtxTime + (mt - this.startTick) / ticksPerSec + timeOffsetSec;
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
        this.trackCursors.clear();
        // Schedule spillover into start of next loop iteration
        const newHorizon = this.startTick + Math.min(loopDurTicks, (horizonTime - this.startCtxTime) * ticksPerSec);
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

  private triggerMetronome(ctx: AudioContext, targetBus: AudioNode, time: number, accent: boolean): void {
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
    noiseBuf?: AudioBuffer | null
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
      this.triggerDrum(ctx, time, pitch, gainLevel * 1.45, outNode, tracker, noiseBuf ?? this.noiseBuffer);
      tracker.cleanupIfEmpty();
      return;
    }

    const freq = midiToFreq(pitch);

    // Select synthesis archetype by GM program group
    if (program >= 8 && program <= 15) {
      this.synthBell(ctx, time, freq, gainLevel, Math.min(2.2, durationSec + 0.25), outNode, tracker);
    } else if (program >= 16 && program <= 23) {
      this.synthOrgan(ctx, time, freq, gainLevel * 0.8, durationSec, outNode, tracker);
    } else if (program >= 24 && program <= 31) {
      this.synthPluck(ctx, time, freq, gainLevel, Math.min(1.6, durationSec + 0.15), outNode, tracker);
    } else if (program >= 32 && program <= 39) {
      this.synthBass(ctx, time, freq, gainLevel * 1.25, durationSec, outNode, program >= 38, tracker);
    } else if (program >= 40 && program <= 55) {
      this.synthStrings(ctx, time, freq, gainLevel * 0.72, durationSec, outNode, tracker);
    } else if (program >= 56 && program <= 71) {
      this.synthBrass(ctx, time, freq, gainLevel * 0.82, durationSec, outNode, tracker);
    } else if (program >= 72 && program <= 79) {
      this.synthFlute(ctx, time, freq, gainLevel * 0.9, durationSec, outNode, tracker);
    } else if (program >= 80 && program <= 87) {
      this.synthLead(ctx, time, freq, gainLevel * 0.82, durationSec, outNode, program === 80, tracker);
    } else if (program >= 88 && program <= 103) {
      this.synthPad(ctx, time, freq, gainLevel * 0.65, durationSec, outNode, tracker);
    } else {
      this.synthPiano(ctx, time, freq, gainLevel, durationSec, outNode, program >= 4 && program <= 5, tracker);
    }
    tracker.cleanupIfEmpty();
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
    filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.8), time + Math.max(0.25, dur));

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
    filter.frequency.exponentialRampToValueAtTime(synthStyle ? 280 : 180, time + Math.min(0.28, dur));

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
    noiseBuffer: AudioBuffer | null
  ): void {
    if (pitch === 35 || pitch === 36) {
      const osc = ctx.createOscillator();
      const env = tracker.trackNode(ctx.createGain());
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
      env.gain.setValueAtTime(amp * 1.1, time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);
      osc.connect(env);
      env.connect(out);
      tracker.registerSource(osc);
      osc.start(time);
      osc.stop(time + 0.26);
      return;
    }

    if (pitch === 38 || pitch === 40 || pitch === 39) {
      if (noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;
        const filter = tracker.trackNode(ctx.createBiquadFilter());
        filter.type = 'bandpass';
        filter.frequency.value = pitch === 39 ? 1600 : 2200;
        filter.Q.value = pitch === 39 ? 1.2 : 0.7;
        const env = tracker.trackNode(ctx.createGain());
        env.gain.setValueAtTime(amp * 0.75, time);
        env.gain.exponentialRampToValueAtTime(0.0001, time + (pitch === 39 ? 0.18 : 0.15));
        noise.connect(filter);
        filter.connect(env);
        env.connect(out);
        tracker.registerSource(noise);
        noise.start(time);
        noise.stop(time + 0.2);
      }
      if (pitch !== 39) {
        const body = ctx.createOscillator();
        const bEnv = tracker.trackNode(ctx.createGain());
        body.type = 'triangle';
        body.frequency.setValueAtTime(195, time);
        body.frequency.exponentialRampToValueAtTime(120, time + 0.08);
        bEnv.gain.setValueAtTime(amp * 0.45, time);
        bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
        body.connect(bEnv);
        bEnv.connect(out);
        tracker.registerSource(body);
        body.start(time);
        body.stop(time + 0.12);
      }
      return;
    }

    if (pitch === 42 || pitch === 44 || pitch === 46 || pitch === 49 || pitch === 51 || pitch === 55 || pitch === 57 || pitch === 59) {
      if (!noiseBuffer) return;
      const isCymbal = pitch === 49 || pitch === 51 || pitch === 55 || pitch === 57 || pitch === 59;
      const isOpen = pitch === 46 || isCymbal;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const hp = tracker.trackNode(ctx.createBiquadFilter());
      hp.type = 'highpass';
      hp.frequency.value = isCymbal ? 5200 : 7600;
      const env = tracker.trackNode(ctx.createGain());
      const tail = isCymbal ? 0.65 : isOpen ? 0.26 : 0.055;
      env.gain.setValueAtTime(amp * (isCymbal ? 0.35 : 0.28), time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + tail);
      noise.connect(hp);
      hp.connect(env);
      env.connect(out);
      tracker.registerSource(noise);
      noise.start(time);
      noise.stop(time + tail + 0.03);
      return;
    }

    if (pitch === 56) {
      const env = tracker.trackNode(ctx.createGain());
      env.gain.setValueAtTime(amp * 0.4, time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
      const bp = tracker.trackNode(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.value = 720;
      bp.connect(env);
      env.connect(out);
      [540, 800].forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = f;
        o.connect(bp);
        tracker.registerSource(o);
        o.start(time);
        o.stop(time + 0.16);
      });
      return;
    }

    const baseFreq = Math.max(65, Math.min(480, 90 + (pitch - 41) * 18));
    const osc = ctx.createOscillator();
    const env = tracker.trackNode(ctx.createGain());
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.45, time);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, time + 0.16);
    env.gain.setValueAtTime(amp * 0.7, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);
    osc.connect(env);
    env.connect(out);
    tracker.registerSource(osc);
    osc.start(time);
    osc.stop(time + 0.22);
  }
}

export const midiSynth = new MidiSynthEngine();
