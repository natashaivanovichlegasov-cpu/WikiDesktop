import { ticksPerBar, type MidiProject } from './midiCodec';

function midiToFreq(pitch: number): number {
  return 440 * Math.pow(2, (pitch - 69) / 12);
}

class MidiSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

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

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.12;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);

      // Build reusable white noise buffer for drums / breath
      const len = this.ctx.sampleRate * 1.0;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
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
    this.triggerVoice(
      ctx,
      ctx.currentTime + 0.005,
      channel,
      program,
      pitch,
      velocity,
      durationSec,
      trackVol / 127,
      (trackPan - 64) / 64
    );
  }

  public start(
    getProject: () => MidiProject,
    fromTick: number,
    onEnded?: () => void
  ): void {
    this.stop();
    const ctx = this.ensureContext();
    this.projectRef = getProject;
    this.onEnded = onEnded ?? null;
    this.isPlaying = true;
    this.startTick = Math.max(0, fromTick);
    this.startCtxTime = ctx.currentTime + 0.04;
    this.nextScheduleTick = this.startTick;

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
  }

  private schedulerTick(): void {
    if (!this.isPlaying || !this.ctx) return;
    const ctx = this.ctx;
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
      for (const trk of project.tracks) {
        const audible = anySolo ? trk.solo : !trk.mute;
        if (!audible) continue;
        const tVol = trk.volume / 127;
        const tPan = (trk.pan - 64) / 64;
        for (const n of trk.notes) {
          if (n.startTick >= fromT && n.startTick < toT) {
            const noteTime =
              this.startCtxTime + (n.startTick - this.startTick) / ticksPerSec + timeOffsetSec;
            const durSec = Math.max(0.04, n.durationTicks / ticksPerSec);
            this.triggerVoice(
              ctx,
              Math.max(ctx.currentTime + 0.004, noteTime),
              trk.channel,
              trk.program,
              n.pitch,
              n.velocity,
              durSec,
              tVol,
              tPan
            );
          }
        }
      }

      if (this.metronomeEnabled) {
        let mt = this.nextMetronomeTick;
        while (mt < toT) {
          if (mt >= fromT) {
            const mTime = this.startCtxTime + (mt - this.startTick) / ticksPerSec + timeOffsetSec;
            const isDownbeat = mt % barTicks === 0;
            this.triggerMetronome(ctx, Math.max(ctx.currentTime + 0.004, mTime), isDownbeat);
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

  private triggerMetronome(ctx: AudioContext, time: number, accent: boolean): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, time);
    gain.gain.setValueAtTime(accent ? 0.16 : 0.09, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.05);
  }

  private triggerVoice(
    ctx: AudioContext,
    time: number,
    channel: number,
    program: number,
    pitch: number,
    velocity: number,
    durationSec: number,
    trackVol: number,
    trackPan: number
  ): void {
    if (!this.masterGain) return;
    const vel = Math.max(0.05, Math.min(1, velocity / 127));
    const gainLevel = vel * trackVol * 0.34;

    const outNode: AudioNode = ctx.createStereoPanner
      ? (() => {
          const pan = ctx.createStereoPanner();
          pan.pan.value = Math.max(-1, Math.min(1, trackPan));
          pan.connect(this.masterGain!);
          return pan;
        })()
      : this.masterGain;

    if (channel === 9) {
      this.triggerDrum(ctx, time, pitch, gainLevel * 1.45, outNode);
      return;
    }

    const freq = midiToFreq(pitch);

    // Select synthesis archetype by GM program group
    if (program >= 8 && program <= 15) {
      // Bell / Marimba / Celesta
      this.synthBell(ctx, time, freq, gainLevel, Math.min(2.2, durationSec + 0.25), outNode);
    } else if (program >= 16 && program <= 23) {
      // Organ
      this.synthOrgan(ctx, time, freq, gainLevel * 0.8, durationSec, outNode);
    } else if (program >= 24 && program <= 31) {
      // Guitar / Pluck
      this.synthPluck(ctx, time, freq, gainLevel, Math.min(1.6, durationSec + 0.15), outNode);
    } else if (program >= 32 && program <= 39) {
      // Bass
      this.synthBass(ctx, time, freq, gainLevel * 1.25, durationSec, outNode, program >= 38);
    } else if (program >= 40 && program <= 55) {
      // Strings / Ensemble
      this.synthStrings(ctx, time, freq, gainLevel * 0.72, durationSec, outNode);
    } else if (program >= 56 && program <= 71) {
      // Brass / Reeds
      this.synthBrass(ctx, time, freq, gainLevel * 0.82, durationSec, outNode);
    } else if (program >= 72 && program <= 79) {
      // Flute / Pipe
      this.synthFlute(ctx, time, freq, gainLevel * 0.9, durationSec, outNode);
    } else if (program >= 80 && program <= 87) {
      // Synth Lead
      this.synthLead(ctx, time, freq, gainLevel * 0.82, durationSec, outNode, program === 80);
    } else if (program >= 88 && program <= 103) {
      // Synth Pad / FX
      this.synthPad(ctx, time, freq, gainLevel * 0.65, durationSec, outNode);
    } else {
      // Piano / Acoustic / Default
      this.synthPiano(ctx, time, freq, gainLevel, durationSec, outNode, program >= 4 && program <= 5);
    }
  }

  private synthPiano(
    ctx: AudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    electric: boolean
  ): void {
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    o1.type = electric ? 'sine' : 'triangle';
    o2.type = electric ? 'triangle' : 'sawtooth';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(electric ? freq * 2 : freq, time);
    o2.detune.setValueAtTime(electric ? 0 : 4, time);

    const o2Gain = ctx.createGain();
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

    o1.start(time);
    o2.start(time);
    o1.stop(time + dur + release + 0.02);
    o2.stop(time + dur + release + 0.02);
  }

  private synthBell(ctx: AudioContext, time: number, freq: number, amp: number, dur: number, out: AudioNode): void {
    const carrier = ctx.createOscillator();
    const over = ctx.createOscillator();
    const overGain = ctx.createGain();
    const env = ctx.createGain();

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

    carrier.start(time);
    over.start(time);
    carrier.stop(time + Math.max(0.4, dur) + 0.03);
    over.stop(time + Math.max(0.4, dur) + 0.03);
  }

  private synthOrgan(ctx: AudioContext, time: number, freq: number, amp: number, dur: number, out: AudioNode): void {
    const ratios = [1, 2, 3];
    const gains = [0.6, 0.25, 0.15];
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + 0.015);
    env.gain.setValueAtTime(amp, time + dur);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.06);
    env.connect(out);

    ratios.forEach((r, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq * r, time);
      g.gain.value = gains[idx];
      o.connect(g);
      g.connect(env);
      o.start(time);
      o.stop(time + dur + 0.08);
    });
  }

  private synthPluck(ctx: AudioContext, time: number, freq: number, amp: number, dur: number, out: AudioNode): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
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
    osc.start(time);
    osc.stop(time + Math.max(0.32, dur) + 0.02);
  }

  private synthBass(
    ctx: AudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    synthStyle: boolean
  ): void {
    const sub = ctx.createOscillator();
    const body = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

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
    sub.start(time);
    body.start(time);
    sub.stop(time + dur + 0.1);
    body.stop(time + dur + 0.1);
  }

  private synthStrings(ctx: AudioContext, time: number, freq: number, amp: number, dur: number, out: AudioNode): void {
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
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
      o.start(time);
      o.stop(time + dur + release + 0.03);
    });
  }

  private synthBrass(ctx: AudioContext, time: number, freq: number, amp: number, dur: number, out: AudioNode): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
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
    osc.start(time);
    osc.stop(time + dur + 0.15);
  }

  private synthFlute(ctx: AudioContext, time: number, freq: number, amp: number, dur: number, out: AudioNode): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    const attack = Math.min(0.08, dur * 0.3);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(amp, time + attack);
    env.gain.setValueAtTime(amp * 0.9, time + dur);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.14);

    osc.connect(env);
    env.connect(out);
    osc.start(time);
    osc.stop(time + dur + 0.16);
  }

  private synthLead(
    ctx: AudioContext,
    time: number,
    freq: number,
    amp: number,
    dur: number,
    out: AudioNode,
    square: boolean
  ): void {
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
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
      o.start(time);
      o.stop(time + dur + 0.16);
    });
  }

  private synthPad(ctx: AudioContext, time: number, freq: number, amp: number, dur: number, out: AudioNode): void {
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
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
      o.start(time);
      o.stop(time + dur + release + 0.05);
    });
  }

  private triggerDrum(ctx: AudioContext, time: number, pitch: number, amp: number, out: AudioNode): void {
    if (pitch === 35 || pitch === 36) {
      // Kick
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
      env.gain.setValueAtTime(amp * 1.1, time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);
      osc.connect(env);
      env.connect(out);
      osc.start(time);
      osc.stop(time + 0.26);
      return;
    }

    if (pitch === 38 || pitch === 40 || pitch === 39) {
      // Snare / Clap
      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = pitch === 39 ? 1600 : 2200;
        filter.Q.value = pitch === 39 ? 1.2 : 0.7;
        const env = ctx.createGain();
        env.gain.setValueAtTime(amp * 0.75, time);
        env.gain.exponentialRampToValueAtTime(0.0001, time + (pitch === 39 ? 0.18 : 0.15));
        noise.connect(filter);
        filter.connect(env);
        env.connect(out);
        noise.start(time);
        noise.stop(time + 0.2);
      }
      if (pitch !== 39) {
        const body = ctx.createOscillator();
        const bEnv = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(195, time);
        body.frequency.exponentialRampToValueAtTime(120, time + 0.08);
        bEnv.gain.setValueAtTime(amp * 0.45, time);
        bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
        body.connect(bEnv);
        bEnv.connect(out);
        body.start(time);
        body.stop(time + 0.12);
      }
      return;
    }

    if (pitch === 42 || pitch === 44 || pitch === 46 || pitch === 49 || pitch === 51 || pitch === 55 || pitch === 57 || pitch === 59) {
      // Hi-hat / Crash / Ride
      if (!this.noiseBuffer) return;
      const isCymbal = pitch === 49 || pitch === 51 || pitch === 55 || pitch === 57 || pitch === 59;
      const isOpen = pitch === 46 || isCymbal;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = isCymbal ? 5200 : 7600;
      const env = ctx.createGain();
      const tail = isCymbal ? 0.65 : isOpen ? 0.26 : 0.055;
      env.gain.setValueAtTime(amp * (isCymbal ? 0.35 : 0.28), time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + tail);
      noise.connect(hp);
      hp.connect(env);
      env.connect(out);
      noise.start(time);
      noise.stop(time + tail + 0.03);
      return;
    }

    if (pitch === 56) {
      // Cowbell
      const env = ctx.createGain();
      env.gain.setValueAtTime(amp * 0.4, time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 720;
      bp.connect(env);
      env.connect(out);
      [540, 800].forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = f;
        o.connect(bp);
        o.start(time);
        o.stop(time + 0.16);
      });
      return;
    }

    // Toms / Generic percussion fallback
    const baseFreq = Math.max(65, Math.min(480, 90 + (pitch - 41) * 18));
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.45, time);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, time + 0.16);
    env.gain.setValueAtTime(amp * 0.7, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);
    osc.connect(env);
    env.connect(out);
    osc.start(time);
    osc.stop(time + 0.22);
  }
}

export const midiSynth = new MidiSynthEngine();
