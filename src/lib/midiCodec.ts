import type { DrumKitId, SynthPatch } from './synthPresets';

export interface MidiNote {
  id: string;
  pitch: number; // 0..127
  startTick: number; // >= 0
  durationTicks: number; // >= 1
  velocity: number; // 1..127
}

export interface MidiTrack {
  id: string;
  name: string;
  channel: number; // 0..15 (9 = GM Percussion)
  program: number; // 0..127 (General MIDI)
  volume: number; // 0..127 (CC7)
  pan: number; // 0..127 (CC10, 64 = center)
  mute: boolean;
  solo: boolean;
  color: string;
  notes: MidiNote[];
  synthPatch?: SynthPatch;
  drumKit?: DrumKitId;
}

export interface MidiProject {
  title: string;
  bpm: number; // 40..240
  ppq: number; // ticks per quarter note (default 480)
  timeSigNum: number; // e.g. 4
  timeSigDenom: number; // e.g. 4
  totalBars: number; // 1..256
  loopEnabled: boolean;
  loopStartBar: number; // 0-indexed
  loopEndBar: number; // exclusive
  tracks: MidiTrack[];
}

export const DEFAULT_PPQ = 480;

export const TRACK_COLORS = [
  '#38bdf8', // sky
  '#34d399', // emerald
  '#fbbf24', // amber
  '#f472b6', // pink
  '#a78bfa', // violet
  '#fb7185', // rose
  '#22d3ee', // cyan
  '#f97316', // orange
];

export const NOTE_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export const SCALE_DEFS: Record<string, { label: string; intervals: number[] }> = {
  chromatic: { label: 'Cromática', intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  major: { label: 'Maior', intervals: [0, 2, 4, 5, 7, 9, 11] },
  minor: { label: 'Menor Natural', intervals: [0, 2, 3, 5, 7, 8, 10] },
  harmonicMinor: { label: 'Menor Harmônica', intervals: [0, 2, 3, 5, 7, 8, 11] },
  pentMajor: { label: 'Pentatônica Maior', intervals: [0, 2, 4, 7, 9] },
  pentMinor: { label: 'Pentatônica Menor', intervals: [0, 3, 5, 7, 10] },
  dorian: { label: 'Dórica', intervals: [0, 2, 3, 5, 7, 9, 10] },
  mixolydian: { label: 'Mixolídia', intervals: [0, 2, 4, 5, 7, 9, 10] },
  blues: { label: 'Blues', intervals: [0, 3, 5, 6, 7, 10] },
};

export interface GmInstrument {
  program: number;
  name: string;
  family: string;
}

const GM_NAMES: string[] = [
  // 0-7 Piano
  'Piano Acústico de Cauda',
  'Piano Acústico Brilhante',
  'Piano Elétrico de Cauda',
  'Piano Honky-Tonk',
  'Piano Elétrico 1',
  'Piano Elétrico 2',
  'Cravo',
  'Clavinete',
  // 8-15 Chromatic Percussion
  'Celesta',
  'Glockenspiel',
  'Caixa de Música',
  'Vibrafone',
  'Marimba',
  'Xilofone',
  'Sinos Tubulares',
  'Dulcimer',
  // 16-23 Organ
  'Órgão Drawbar',
  'Órgão Percussivo',
  'Órgão Rock',
  'Órgão de Igreja',
  'Órgão de Palheta',
  'Acordeão',
  'Gaita',
  'Tango Acordeão',
  // 24-31 Guitar
  'Violão Nylon',
  'Violão Aço',
  'Guitarra Jazz',
  'Guitarra Limpa',
  'Guitarra Abafada',
  'Guitarra Overdrive',
  'Guitarra Distorção',
  'Harmônicos de Guitarra',
  // 32-39 Bass
  'Baixo Acústico',
  'Baixo Elétrico (Dedo)',
  'Baixo Elétrico (Palheta)',
  'Baixo Fretless',
  'Baixo Slap 1',
  'Baixo Slap 2',
  'Baixo Synth 1',
  'Baixo Synth 2',
  // 40-47 Strings
  'Violino',
  'Viola',
  'Violoncelo',
  'Contrabaixo',
  'Cordas Tremolo',
  'Cordas Pizzicato',
  'Harpa Orquestral',
  'Tímpanos',
  // 48-55 Ensemble
  'Conjunto de Cordas 1',
  'Conjunto de Cordas 2',
  'Cordas Synth 1',
  'Cordas Synth 2',
  'Coro Aahs',
  'Voz Oohs',
  'Voz Synth',
  'Hit de Orquestra',
  // 56-63 Brass
  'Trompete',
  'Trombone',
  'Tuba',
  'Trompete com Surdina',
  'Trompa',
  'Seção de Metais',
  'Metais Synth 1',
  'Metais Synth 2',
  // 64-71 Reed
  'Sax Soprano',
  'Sax Alto',
  'Sax Tenor',
  'Sax Barítono',
  'Oboé',
  'Corne Inglês',
  'Fagote',
  'Clarinete',
  // 72-79 Pipe
  'Flautim',
  'Flauta',
  'Flauta Doce',
  'Flauta Pã',
  'Garrafa Soprada',
  'Shakuhachi',
  'Assobio',
  'Ocarina',
  // 80-87 Synth Lead
  'Lead Quadrada',
  'Lead Dente-de-Serra',
  'Lead Calliope',
  'Lead Chiff',
  'Lead Charang',
  'Lead Voz',
  'Lead Quintas',
  'Lead Baixo+Solo',
  // 88-95 Synth Pad
  'Pad New Age',
  'Pad Quente',
  'Pad Polissynth',
  'Pad Coral',
  'Pad Arco',
  'Pad Metálico',
  'Pad Halo',
  'Pad Sweep',
  // 96-103 Synth FX
  'FX Chuva',
  'FX Trilha Sonora',
  'FX Cristal',
  'FX Atmosfera',
  'FX Brilho',
  'FX Goblins',
  'FX Ecos',
  'FX Ficção',
  // 104-111 Ethnic
  'Sitar',
  'Banjo',
  'Shamisen',
  'Koto',
  'Kalimba',
  'Gaita de Foles',
  'Rabeca',
  'Shanai',
  // 112-119 Percussive
  'Tinkle Bell',
  'Agogô',
  'Tambor de Aço',
  'Woodblock',
  'Tambor Taiko',
  'Tom Melódico',
  'Tambor Synth',
  'Prato Reverso',
  // 120-127 SFX
  'Traste de Guitarra',
  'Respiração',
  'Praia',
  'Pássaro',
  'Telefone',
  'Helicóptero',
  'Aplausos',
  'Tiro',
];

const GM_FAMILIES = [
  'Piano',
  'Percussão Cromática',
  'Órgão',
  'Guitarra / Violão',
  'Baixo',
  'Cordas',
  'Ensemble',
  'Metais',
  'Palhetas',
  'Sopros',
  'Synth Lead',
  'Synth Pad',
  'Efeitos Synth',
  'Étnicos',
  'Percussivos',
  'Efeitos Sonoros',
];

export const GM_INSTRUMENTS: GmInstrument[] = GM_NAMES.map((name, i) => ({
  program: i,
  name,
  family: GM_FAMILIES[Math.floor(i / 8)] ?? 'Geral',
}));

export const GM_DRUM_MAP: Record<number, string> = {
  35: 'Bombo Acústico',
  36: 'Bombo 1',
  37: 'Aro (Side Stick)',
  38: 'Caixa Acústica',
  39: 'Palmas',
  40: 'Caixa Elétrica',
  41: 'Surdo Grave',
  42: 'Chimbal Fechado',
  43: 'Surdo Agudo',
  44: 'Chimbal Pedal',
  45: 'Tom Grave',
  46: 'Chimbal Aberto',
  47: 'Tom Médio-Grave',
  48: 'Tom Médio-Agudo',
  49: 'Prato Crash 1',
  50: 'Tom Agudo',
  51: 'Prato Ride 1',
  52: 'Prato China',
  53: 'Sino do Ride',
  54: 'Pandeiro',
  55: 'Prato Splash',
  56: 'Cowbell',
  57: 'Prato Crash 2',
  59: 'Prato Ride 2',
  60: 'Bongô Agudo',
  61: 'Bongô Grave',
  64: 'Conga Grave',
  70: 'Maracas',
  75: 'Claves',
};

let noteIdSeq = 1;
export function makeMidiId(prefix: 'note' | 'trk' = 'note'): string {
  noteIdSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${noteIdSeq.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function midiPitchToName(pitch: number): string {
  const safe = Math.max(0, Math.min(127, Math.round(pitch)));
  const octave = Math.floor(safe / 12) - 1;
  return `${NOTE_NAMES[safe % 12]}${octave}`;
}

export function isBlackKey(pitch: number): boolean {
  const mod = ((pitch % 12) + 12) % 12;
  return mod === 1 || mod === 3 || mod === 6 || mod === 8 || mod === 10;
}

export function ticksPerBar(project: Pick<MidiProject, 'ppq' | 'timeSigNum' | 'timeSigDenom'>): number {
  const beatsPerBar = project.timeSigNum * (4 / Math.max(1, project.timeSigDenom));
  return Math.max(1, Math.round(project.ppq * beatsPerBar));
}

export function ticksToSeconds(ticks: number, bpm: number, ppq: number): number {
  const safeBpm = Math.max(20, Math.min(300, bpm));
  return (ticks / Math.max(1, ppq)) * (60 / safeBpm);
}

export function formatBarBeatTick(
  tick: number,
  ppq: number,
  timeSigNum: number,
  timeSigDenom: number
): string {
  const barTicks = ticksPerBar({ ppq, timeSigNum, timeSigDenom });
  const beatTicks = Math.max(1, Math.round(ppq * (4 / Math.max(1, timeSigDenom))));
  const safeTick = Math.max(0, Math.floor(tick));
  const bar = Math.floor(safeTick / barTicks) + 1;
  const remBar = safeTick % barTicks;
  const beat = Math.floor(remBar / beatTicks) + 1;
  const sub = Math.floor(((remBar % beatTicks) / beatTicks) * 4) + 1;
  return `${String(bar).padStart(2, '0')}:${beat}:${sub}`;
}

export function formatDurationClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function clampMidiByte(n: number, min = 0, max = 127): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

// ---------------------------------------------------------------------------
// Variable-Length Quantity (VLQ) helpers
// ---------------------------------------------------------------------------
function readVlq(view: DataView, pos: { i: number }, end: number): number {
  let value = 0;
  let bytesRead = 0;
  while (pos.i < end && bytesRead < 4) {
    const byte = view.getUint8(pos.i++);
    bytesRead += 1;
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) break;
  }
  return value >>> 0;
}

function writeVlq(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const bytes: number[] = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

function decodeTextBytes(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim();
  } catch {
    return Array.from(bytes)
      .map((b) => String.fromCharCode(b))
      .join('')
      .trim();
  }
}

function encodeTextBytes(text: string): number[] {
  const bytes = new TextEncoder().encode(text.slice(0, 120));
  return Array.from(bytes);
}

// ---------------------------------------------------------------------------
// SMF Parser (.mid / .midi -> MidiProject)
// ---------------------------------------------------------------------------
export function parseMidiFile(buffer: ArrayBuffer, fileName = 'Projeto MIDI'): MidiProject {
  if (buffer.byteLength < 14) {
    throw new Error('Arquivo MIDI inválido ou truncado.');
  }

  const view = new DataView(buffer);
  const headerId = readAscii(view, 0, 4);
  if (headerId !== 'MThd') {
    throw new Error('Cabeçalho MThd não encontrado. Envie um arquivo .mid ou .midi válido.');
  }

  const headerLen = view.getUint32(4, false);
  const format = view.getUint16(8, false);
  const numTracks = view.getUint16(10, false);
  const division = view.getUint16(12, false);

  // SMPTE time division fallback to 480 PPQ
  const ppq = (division & 0x8000) === 0 && division > 0 ? division : DEFAULT_PPQ;

  let bpm = 120;
  let timeSigNum = 4;
  let timeSigDenom = 4;
  let tempoSet = false;
  let timeSigSet = false;

  const parsedTracks: MidiTrack[] = [];
  let offset = 8 + headerLen;
  const maxTracks = 32;
  const maxNotesGlobal = 20_000;
  let totalNotes = 0;

  // Format 0 stores multiple channels in one track; bucket them per channel
  const format0Buckets = new Map<number, MidiTrack>();

  const ensureBucket = (ch: number, baseName: string): MidiTrack => {
    const existing = format0Buckets.get(ch);
    if (existing) return existing;
    const trk: MidiTrack = {
      id: makeMidiId('trk'),
      name: ch === 9 ? 'Bateria' : `${baseName || 'Canal'} ${ch + 1}`,
      channel: ch,
      program: 0,
      volume: 100,
      pan: 64,
      mute: false,
      solo: false,
      color: TRACK_COLORS[format0Buckets.size % TRACK_COLORS.length],
      notes: [],
    };
    format0Buckets.set(ch, trk);
    return trk;
  };

  for (let t = 0; t < numTracks && offset + 8 <= buffer.byteLength; t++) {
    const chunkId = readAscii(view, offset, 4);
    const chunkLen = view.getUint32(offset + 4, false);
    const chunkStart = offset + 8;
    const chunkEnd = Math.min(buffer.byteLength, chunkStart + chunkLen);
    offset = chunkEnd;

    if (chunkId !== 'MTrk') continue;

    const pos = { i: chunkStart };
    let tick = 0;
    let runningStatus = 0;
    let trackName = '';
    const programByCh = new Map<number, number>();
    const volByCh = new Map<number, number>();
    const panByCh = new Map<number, number>();
    const channelCounts = new Map<number, number>();
    const activeNotes = new Map<string, Array<{ startTick: number; velocity: number }>>();
    const notesWithCh: Array<{ ch: number; note: MidiNote }> = [];

    while (pos.i < chunkEnd) {
      const delta = readVlq(view, pos, chunkEnd);
      tick += delta;
      if (pos.i >= chunkEnd) break;

      let status = view.getUint8(pos.i);
      if (status < 0x80) {
        status = runningStatus;
      } else {
        pos.i += 1;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        // Meta event
        if (pos.i >= chunkEnd) break;
        const metaType = view.getUint8(pos.i++);
        const len = readVlq(view, pos, chunkEnd);
        const dataStart = pos.i;
        const dataEnd = Math.min(chunkEnd, dataStart + len);
        const dataBytes = new Uint8Array(buffer, dataStart, Math.max(0, dataEnd - dataStart));
        pos.i = dataEnd;

        if (metaType === 0x03 && !trackName) {
          trackName = decodeTextBytes(dataBytes);
        } else if (metaType === 0x51 && dataBytes.length >= 3 && !tempoSet) {
          const usPerQuarter =
            (dataBytes[0] << 16) | (dataBytes[1] << 8) | dataBytes[2];
          if (usPerQuarter > 0) {
            bpm = Math.max(40, Math.min(240, Math.round(60_000_000 / usPerQuarter)));
            tempoSet = true;
          }
        } else if (metaType === 0x58 && dataBytes.length >= 2 && !timeSigSet) {
          timeSigNum = Math.max(1, Math.min(16, dataBytes[0]));
          timeSigDenom = Math.max(1, Math.min(16, 1 << dataBytes[1]));
          timeSigSet = true;
        } else if (metaType === 0x2f) {
          break;
        }
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        // SysEx
        const len = readVlq(view, pos, chunkEnd);
        pos.i = Math.min(chunkEnd, pos.i + len);
        continue;
      }

      const type = status & 0xf0;
      const ch = status & 0x0f;

      if (type === 0xc0) {
        // Program Change (1 byte)
        if (pos.i >= chunkEnd) break;
        const prog = view.getUint8(pos.i++) & 0x7f;
        if (!programByCh.has(ch)) programByCh.set(ch, prog);
        continue;
      }
      if (type === 0xd0) {
        // Channel Pressure (1 byte)
        if (pos.i >= chunkEnd) break;
        pos.i += 1;
        continue;
      }

      // 2-byte channel messages
      if (pos.i + 1 >= chunkEnd) break;
      const d1 = view.getUint8(pos.i++) & 0x7f;
      const d2 = view.getUint8(pos.i++) & 0x7f;

      if (type === 0x90 && d2 > 0) {
        if (totalNotes >= maxNotesGlobal) continue;
        const key = `${ch}:${d1}`;
        const stack = activeNotes.get(key) ?? [];
        if (stack.length < 32) {
          stack.push({ startTick: tick, velocity: d2 });
          activeNotes.set(key, stack);
        }
        channelCounts.set(ch, (channelCounts.get(ch) ?? 0) + 1);
      } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
        const key = `${ch}:${d1}`;
        const stack = activeNotes.get(key);
        if (stack && stack.length > 0 && totalNotes < maxNotesGlobal) {
          const on = stack.shift()!;
          const dur = Math.max(Math.round(ppq / 16), tick - on.startTick);
          notesWithCh.push({
            ch,
            note: {
              id: makeMidiId('note'),
              pitch: d1,
              startTick: on.startTick,
              durationTicks: dur,
              velocity: clampMidiByte(on.velocity, 1, 127),
            },
          });
          totalNotes += 1;
        }
      } else if (type === 0xb0) {
        if (d1 === 7 && !volByCh.has(ch)) volByCh.set(ch, d2);
        if (d1 === 10 && !panByCh.has(ch)) panByCh.set(ch, d2);
      }
    }

    // Flush any hanging notes
    for (const [key, stack] of activeNotes.entries()) {
      const [chStr, pitchStr] = key.split(':');
      const ch = Number(chStr);
      const pitch = Number(pitchStr);
      for (const on of stack) {
        if (totalNotes >= maxNotesGlobal) break;
        notesWithCh.push({
          ch,
          note: {
            id: makeMidiId('note'),
            pitch,
            startTick: on.startTick,
            durationTicks: Math.max(Math.round(ppq / 4), tick - on.startTick),
            velocity: clampMidiByte(on.velocity, 1, 127),
          },
        });
        totalNotes += 1;
      }
    }

    if (notesWithCh.length === 0) continue;

    if (format === 0 && channelCounts.size > 1) {
      for (const item of notesWithCh) {
        const trk = ensureBucket(item.ch, trackName || 'Faixa');
        if (programByCh.has(item.ch)) trk.program = programByCh.get(item.ch)!;
        if (volByCh.has(item.ch)) trk.volume = volByCh.get(item.ch)!;
        if (panByCh.has(item.ch)) trk.pan = panByCh.get(item.ch)!;
        trk.notes.push(item.note);
      }
      continue;
    }

    // Dominant channel for Format 1 track
    let bestCh = notesWithCh[0].ch;
    let bestCount = -1;
    for (const [ch, cnt] of channelCounts.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        bestCh = ch;
      }
    }

    if (parsedTracks.length < maxTracks) {
      const prog = programByCh.get(bestCh) ?? 0;
      const defaultName =
        bestCh === 9
          ? 'Bateria'
          : GM_INSTRUMENTS[prog]?.name || `Faixa ${parsedTracks.length + 1}`;
      parsedTracks.push({
        id: makeMidiId('trk'),
        name: trackName || defaultName,
        channel: bestCh,
        program: prog,
        volume: volByCh.get(bestCh) ?? 100,
        pan: panByCh.get(bestCh) ?? 64,
        mute: false,
        solo: false,
        color: TRACK_COLORS[parsedTracks.length % TRACK_COLORS.length],
        notes: notesWithCh
          .map((x) => x.note)
          .sort((a, b) => a.startTick - b.startTick || a.pitch - b.pitch),
      });
    }
  }

  const finalTracks =
    format0Buckets.size > 0
      ? Array.from(format0Buckets.values())
          .slice(0, maxTracks)
          .map((trk) => ({
            ...trk,
            notes: trk.notes.sort((a, b) => a.startTick - b.startTick || a.pitch - b.pitch),
          }))
      : parsedTracks;

  if (finalTracks.length === 0) {
    finalTracks.push({
      id: makeMidiId('trk'),
      name: 'Piano Principal',
      channel: 0,
      program: 0,
      volume: 100,
      pan: 64,
      mute: false,
      solo: false,
      color: TRACK_COLORS[0],
      notes: [],
    });
  }

  const barTicks = ticksPerBar({ ppq, timeSigNum, timeSigDenom });
  let maxEndTick = barTicks * 8;
  for (const trk of finalTracks) {
    for (const n of trk.notes) {
      const end = n.startTick + n.durationTicks;
      if (end > maxEndTick) maxEndTick = end;
    }
  }
  const totalBars = Math.max(4, Math.min(256, Math.ceil(maxEndTick / barTicks)));
  const cleanTitle = fileName.replace(/\.(midi?|MID)$/i, '').trim() || 'Projeto MIDI';

  return {
    title: cleanTitle,
    bpm,
    ppq,
    timeSigNum,
    timeSigDenom,
    totalBars,
    loopEnabled: false,
    loopStartBar: 0,
    loopEndBar: Math.min(4, totalBars),
    tracks: finalTracks,
  };
}

// ---------------------------------------------------------------------------
// SMF Encoder (MidiProject -> Format 1 .mid Uint8Array)
// ---------------------------------------------------------------------------
function makeChunk(id: string, data: number[]): number[] {
  const len = data.length;
  return [
    id.charCodeAt(0),
    id.charCodeAt(1),
    id.charCodeAt(2),
    id.charCodeAt(3),
    (len >>> 24) & 0xff,
    (len >>> 16) & 0xff,
    (len >>> 8) & 0xff,
    len & 0xff,
    ...data,
  ];
}

export function encodeMidiFile(project: MidiProject): Uint8Array {
  const ppq = Math.max(96, Math.min(1920, Math.round(project.ppq || DEFAULT_PPQ)));
  const bpm = Math.max(40, Math.min(240, Math.round(project.bpm || 120)));
  const usPerQuarter = Math.round(60_000_000 / bpm);
  const denomPower = Math.max(0, Math.min(6, Math.round(Math.log2(Math.max(1, project.timeSigDenom)))));
  const numTracks = 1 + project.tracks.length;

  // Header chunk (Format 1)
  const headerData = [
    0x00, 0x01, // Format 1
    (numTracks >>> 8) & 0xff,
    numTracks & 0xff,
    (ppq >>> 8) & 0xff,
    ppq & 0xff,
  ];
  const out: number[] = [...makeChunk('MThd', headerData)];

  // Track 0: Conductor (Title, TimeSig, Tempo)
  const titleBytes = encodeTextBytes(project.title || 'Projeto MIDI');
  const conductor: number[] = [
    ...writeVlq(0),
    0xff,
    0x03,
    ...writeVlq(titleBytes.length),
    ...titleBytes,
    ...writeVlq(0),
    0xff,
    0x58,
    0x04,
    clampMidiByte(project.timeSigNum, 1, 16),
    denomPower,
    24,
    8,
    ...writeVlq(0),
    0xff,
    0x51,
    0x03,
    (usPerQuarter >>> 16) & 0xff,
    (usPerQuarter >>> 8) & 0xff,
    usPerQuarter & 0xff,
    ...writeVlq(0),
    0xff,
    0x2f,
    0x00,
  ];
  out.push(...makeChunk('MTrk', conductor));

  // Track 1..N
  for (const trk of project.tracks) {
    const ch = clampMidiByte(trk.channel, 0, 15);
    const nameBytes = encodeTextBytes(trk.name || 'Faixa');
    const data: number[] = [
      ...writeVlq(0),
      0xff,
      0x03,
      ...writeVlq(nameBytes.length),
      ...nameBytes,
    ];

    if (ch !== 9) {
      data.push(...writeVlq(0), 0xc0 | ch, clampMidiByte(trk.program, 0, 127));
    }
    data.push(...writeVlq(0), 0xb0 | ch, 7, clampMidiByte(trk.volume, 0, 127));
    data.push(...writeVlq(0), 0xb0 | ch, 10, clampMidiByte(trk.pan, 0, 127));

    interface TimedEvent {
      tick: number;
      order: number; // 0 = noteOff, 1 = noteOn
      bytes: number[];
    }
    const events: TimedEvent[] = [];
    for (const n of trk.notes) {
      const start = Math.max(0, Math.round(n.startTick));
      const end = Math.max(start + 1, Math.round(start + n.durationTicks));
      const pitch = clampMidiByte(n.pitch, 0, 127);
      const vel = clampMidiByte(n.velocity, 1, 127);
      events.push({ tick: start, order: 1, bytes: [0x90 | ch, pitch, vel] });
      events.push({ tick: end, order: 0, bytes: [0x80 | ch, pitch, 0] });
    }
    events.sort((a, b) => a.tick - b.tick || a.order - b.order);

    let lastTick = 0;
    for (const ev of events) {
      const delta = Math.max(0, ev.tick - lastTick);
      data.push(...writeVlq(delta), ...ev.bytes);
      lastTick = ev.tick;
    }

    data.push(...writeVlq(0), 0xff, 0x2f, 0x00);
    out.push(...makeChunk('MTrk', data));
  }

  return new Uint8Array(out);
}

// ---------------------------------------------------------------------------
// Built-in Demo Projects & Empty Project Factory
// ---------------------------------------------------------------------------
function makeNote(
  pitch: number,
  startBeats: number,
  durBeats: number,
  velocity = 96,
  ppq = DEFAULT_PPQ
): MidiNote {
  return {
    id: makeMidiId('note'),
    pitch: clampMidiByte(pitch, 0, 127),
    startTick: Math.round(startBeats * ppq),
    durationTicks: Math.max(30, Math.round(durBeats * ppq)),
    velocity: clampMidiByte(velocity, 1, 127),
  };
}

export function createEmptyProject(): MidiProject {
  return {
    title: 'Nova Composição',
    bpm: 120,
    ppq: DEFAULT_PPQ,
    timeSigNum: 4,
    timeSigDenom: 4,
    totalBars: 8,
    loopEnabled: false,
    loopStartBar: 0,
    loopEndBar: 4,
    tracks: [
      {
        id: makeMidiId('trk'),
        name: 'Piano Principal',
        channel: 0,
        program: 0,
        volume: 100,
        pan: 64,
        mute: false,
        solo: false,
        color: TRACK_COLORS[0],
        notes: [],
      },
      {
        id: makeMidiId('trk'),
        name: 'Baixo Elétrico',
        channel: 1,
        program: 33,
        volume: 92,
        pan: 64,
        mute: false,
        solo: false,
        color: TRACK_COLORS[1],
        notes: [],
      },
      {
        id: makeMidiId('trk'),
        name: 'Bateria',
        channel: 9,
        program: 0,
        volume: 96,
        pan: 64,
        mute: false,
        solo: false,
        color: TRACK_COLORS[2],
        notes: [],
      },
    ],
  };
}

export function createNocturneDemo(): MidiProject {
  const piano: MidiNote[] = [
    // Bar 1-2: Am7
    makeNote(57, 0, 2, 74), makeNote(60, 0, 2, 72), makeNote(64, 0, 2, 76), makeNote(67, 0, 2, 70),
    makeNote(72, 0.5, 0.5, 84), makeNote(71, 1, 0.5, 78), makeNote(69, 1.5, 1, 86),
    makeNote(64, 2.5, 0.5, 72), makeNote(67, 3, 1, 80),
    // Bar 2: Fmaj7
    makeNote(53, 4, 2, 72), makeNote(57, 4, 2, 70), makeNote(60, 4, 2, 74), makeNote(64, 4, 2, 72),
    makeNote(69, 4.5, 0.75, 88), makeNote(67, 5.5, 0.5, 78), makeNote(65, 6, 1.5, 82),
    // Bar 3: Dm7 -> G7
    makeNote(50, 8, 2, 74), makeNote(57, 8, 2, 72), makeNote(62, 8, 2, 76),
    makeNote(69, 8.25, 0.75, 86), makeNote(72, 9, 1, 90),
    makeNote(55, 10, 2, 76), makeNote(59, 10, 2, 74), makeNote(62, 10, 2, 78),
    makeNote(71, 10.5, 0.75, 84), makeNote(67, 11.25, 0.75, 80),
    // Bar 4: Cmaj7 -> Em
    makeNote(48, 12, 2, 76), makeNote(55, 12, 2, 72), makeNote(60, 12, 2, 78), makeNote(64, 12, 2, 76),
    makeNote(72, 12, 1.5, 92), makeNote(71, 13.5, 0.5, 80),
    makeNote(69, 14, 1, 84), makeNote(67, 15, 1, 76),
    // Repeat variation bars 5-8
    makeNote(57, 16, 4, 74), makeNote(60, 16, 4, 72), makeNote(64, 16, 4, 74),
    makeNote(76, 16, 1, 96), makeNote(74, 17, 0.5, 84), makeNote(72, 17.5, 0.5, 82),
    makeNote(69, 18, 1.5, 90), makeNote(72, 19.5, 0.5, 78),
    makeNote(53, 20, 4, 72), makeNote(57, 20, 4, 70), makeNote(60, 20, 4, 74),
    makeNote(74, 20, 1, 92), makeNote(72, 21, 1, 86), makeNote(69, 22, 1.5, 88),
    makeNote(50, 24, 2, 74), makeNote(55, 26, 2, 76),
    makeNote(69, 24, 0.75, 84), makeNote(71, 25, 0.75, 86), makeNote(72, 26, 0.75, 90), makeNote(74, 27, 1, 94),
    makeNote(48, 28, 4, 78), makeNote(55, 28, 4, 74), makeNote(60, 28, 4, 78), makeNote(64, 28, 4, 76),
    makeNote(72, 28, 3.5, 90),
  ];

  const strings: MidiNote[] = [
    makeNote(64, 0, 4, 58), makeNote(69, 0, 4, 54),
    makeNote(65, 4, 4, 56), makeNote(69, 4, 4, 52),
    makeNote(62, 8, 2, 56), makeNote(67, 10, 2, 58),
    makeNote(64, 12, 4, 60),
    makeNote(64, 16, 4, 60), makeNote(72, 16, 4, 56),
    makeNote(65, 20, 4, 58), makeNote(69, 20, 4, 54),
    makeNote(62, 24, 2, 58), makeNote(67, 26, 2, 60),
    makeNote(64, 28, 4, 62), makeNote(67, 28, 4, 56),
  ];

  const bass: MidiNote[] = [
    makeNote(45, 0, 1.5, 92), makeNote(45, 2, 1.5, 84),
    makeNote(41, 4, 1.5, 92), makeNote(41, 6, 1.5, 82),
    makeNote(38, 8, 1.5, 92), makeNote(43, 10, 1.5, 90),
    makeNote(36, 12, 1.5, 96), makeNote(40, 14, 1.5, 84),
    makeNote(45, 16, 1.5, 92), makeNote(45, 18, 1.5, 84),
    makeNote(41, 20, 1.5, 92), makeNote(41, 22, 1.5, 82),
    makeNote(38, 24, 1.5, 92), makeNote(43, 26, 1.5, 90),
    makeNote(36, 28, 3.5, 96),
  ];

  const drums: MidiNote[] = [];
  for (let bar = 0; bar < 8; bar++) {
    const b = bar * 4;
    drums.push(makeNote(36, b + 0, 0.25, 98));
    drums.push(makeNote(36, b + 2.5, 0.25, 82));
    drums.push(makeNote(38, b + 1, 0.25, 84));
    drums.push(makeNote(38, b + 3, 0.25, 88));
    for (let s = 0; s < 8; s++) {
      drums.push(makeNote(42, b + s * 0.5, 0.15, s % 2 === 0 ? 74 : 52));
    }
    if (bar === 0 || bar === 4) {
      drums.push(makeNote(49, b, 0.5, 76));
    }
  }

  return {
    title: 'Noturno em Lá Menor',
    bpm: 92,
    ppq: DEFAULT_PPQ,
    timeSigNum: 4,
    timeSigDenom: 4,
    totalBars: 8,
    loopEnabled: true,
    loopStartBar: 0,
    loopEndBar: 8,
    tracks: [
      {
        id: makeMidiId('trk'),
        name: 'Piano Principal',
        channel: 0,
        program: 0,
        volume: 102,
        pan: 58,
        mute: false,
        solo: false,
        color: TRACK_COLORS[0],
        notes: piano,
      },
      {
        id: makeMidiId('trk'),
        name: 'Cordas Ambiente',
        channel: 1,
        program: 48,
        volume: 74,
        pan: 74,
        mute: false,
        solo: false,
        color: TRACK_COLORS[4],
        notes: strings,
      },
      {
        id: makeMidiId('trk'),
        name: 'Baixo Elétrico',
        channel: 2,
        program: 33,
        volume: 92,
        pan: 64,
        mute: false,
        solo: false,
        color: TRACK_COLORS[1],
        notes: bass,
      },
      {
        id: makeMidiId('trk'),
        name: 'Bateria Lo-Fi',
        channel: 9,
        program: 0,
        volume: 86,
        pan: 64,
        mute: false,
        solo: false,
        color: TRACK_COLORS[2],
        notes: drums,
      },
    ],
  };
}

export function createSynthwaveDemo(): MidiProject {
  const arpPattern = [57, 60, 64, 69, 64, 60, 69, 64];
  const roots = [45, 41, 36, 43];
  const lead: MidiNote[] = [];
  const bass: MidiNote[] = [];
  const pad: MidiNote[] = [];
  const drums: MidiNote[] = [];

  for (let bar = 0; bar < 4; bar++) {
    const b = bar * 4;
    const root = roots[bar];
    const chord =
      bar === 0 ? [57, 60, 64] : bar === 1 ? [53, 57, 60] : bar === 2 ? [48, 52, 55] : [55, 59, 62];
    for (const p of chord) {
      pad.push(makeNote(p, b, 3.9, 68));
    }
    for (let s = 0; s < 8; s++) {
      bass.push(makeNote(root - 12, b + s * 0.5, 0.35, s % 2 === 0 ? 104 : 88));
      const arpOffset = bar === 0 ? 0 : bar === 1 ? -4 : bar === 2 ? -9 : -2;
      lead.push(makeNote(arpPattern[s] + arpOffset, b + s * 0.5, 0.32, s % 2 === 0 ? 96 : 80));
    }
    for (let k = 0; k < 4; k++) {
      drums.push(makeNote(36, b + k, 0.25, 110));
    }
    drums.push(makeNote(38, b + 1, 0.25, 102));
    drums.push(makeNote(38, b + 3, 0.25, 104));
    drums.push(makeNote(39, b + 1, 0.2, 76));
    drums.push(makeNote(39, b + 3, 0.2, 76));
    for (let h = 0; h < 8; h++) {
      drums.push(makeNote(h % 2 === 1 ? 46 : 42, b + h * 0.5, 0.15, h % 2 === 1 ? 78 : 62));
    }
  }

  return {
    title: 'Pulso Sintético',
    bpm: 118,
    ppq: DEFAULT_PPQ,
    timeSigNum: 4,
    timeSigDenom: 4,
    totalBars: 4,
    loopEnabled: true,
    loopStartBar: 0,
    loopEndBar: 4,
    tracks: [
      {
        id: makeMidiId('trk'),
        name: 'Lead Arpeggio',
        channel: 0,
        program: 81,
        volume: 86,
        pan: 54,
        mute: false,
        solo: false,
        color: TRACK_COLORS[3],
        notes: lead,
      },
      {
        id: makeMidiId('trk'),
        name: 'Pad Analógico',
        channel: 1,
        program: 89,
        volume: 74,
        pan: 74,
        mute: false,
        solo: false,
        color: TRACK_COLORS[4],
        notes: pad,
      },
      {
        id: makeMidiId('trk'),
        name: 'Baixo Synth',
        channel: 2,
        program: 38,
        volume: 98,
        pan: 64,
        mute: false,
        solo: false,
        color: TRACK_COLORS[6],
        notes: bass,
      },
      {
        id: makeMidiId('trk'),
        name: 'Bateria Eletrônica',
        channel: 9,
        program: 0,
        volume: 98,
        pan: 64,
        mute: false,
        solo: false,
        color: TRACK_COLORS[2],
        notes: drums,
      },
    ],
  };
}

export function createBaroqueDemo(): MidiProject {
  const melody: MidiNote[] = [
    makeNote(74, 0, 0.5, 92), makeNote(72, 0.5, 0.5, 84), makeNote(71, 1, 0.5, 86), makeNote(69, 1.5, 0.5, 82),
    makeNote(67, 2, 1, 90), makeNote(71, 3, 1, 88),
    makeNote(72, 4, 0.5, 92), makeNote(74, 4.5, 0.5, 86), makeNote(76, 5, 1, 94), makeNote(74, 6, 1, 88), makeNote(72, 7, 1, 82),
    makeNote(71, 8, 1, 90), makeNote(69, 9, 0.5, 84), makeNote(67, 9.5, 0.5, 82), makeNote(66, 10, 1, 88), makeNote(69, 11, 1, 86),
    makeNote(67, 12, 3.5, 94),
  ];
  const cello: MidiNote[] = [
    makeNote(55, 0, 2, 86), makeNote(59, 2, 2, 84),
    makeNote(60, 4, 2, 88), makeNote(57, 6, 2, 82),
    makeNote(55, 8, 2, 86), makeNote(50, 10, 2, 88),
    makeNote(55, 12, 3.5, 92),
  ];
  const harpsichord: MidiNote[] = [
    makeNote(67, 0, 0.5, 72), makeNote(71, 0.5, 0.5, 68), makeNote(67, 1, 0.5, 72), makeNote(71, 1.5, 0.5, 68),
    makeNote(62, 2, 0.5, 72), makeNote(67, 2.5, 0.5, 68), makeNote(71, 3, 0.5, 72), makeNote(67, 3.5, 0.5, 68),
    makeNote(64, 4, 0.5, 74), makeNote(67, 4.5, 0.5, 68), makeNote(72, 5, 0.5, 74), makeNote(67, 5.5, 0.5, 68),
    makeNote(62, 6, 0.5, 72), makeNote(66, 6.5, 0.5, 68), makeNote(69, 7, 0.5, 72), makeNote(66, 7.5, 0.5, 68),
    makeNote(67, 8, 0.5, 72), makeNote(71, 8.5, 0.5, 68), makeNote(64, 9, 0.5, 72), makeNote(69, 9.5, 0.5, 68),
    makeNote(62, 10, 0.5, 74), makeNote(66, 10.5, 0.5, 68), makeNote(69, 11, 0.5, 74), makeNote(66, 11.5, 0.5, 68),
    makeNote(55, 12, 3.5, 78), makeNote(59, 12, 3.5, 74), makeNote(62, 12, 3.5, 74), makeNote(67, 12, 3.5, 78),
  ];

  return {
    title: 'Estudo Clássico em Sol',
    bpm: 108,
    ppq: DEFAULT_PPQ,
    timeSigNum: 4,
    timeSigDenom: 4,
    totalBars: 4,
    loopEnabled: true,
    loopStartBar: 0,
    loopEndBar: 4,
    tracks: [
      {
        id: makeMidiId('trk'),
        name: 'Flauta',
        channel: 0,
        program: 73,
        volume: 94,
        pan: 56,
        mute: false,
        solo: false,
        color: TRACK_COLORS[0],
        notes: melody,
      },
      {
        id: makeMidiId('trk'),
        name: 'Cravo',
        channel: 1,
        program: 6,
        volume: 82,
        pan: 72,
        mute: false,
        solo: false,
        color: TRACK_COLORS[2],
        notes: harpsichord,
      },
      {
        id: makeMidiId('trk'),
        name: 'Violoncelo',
        channel: 2,
        program: 42,
        volume: 90,
        pan: 64,
        mute: false,
        solo: false,
        color: TRACK_COLORS[1],
        notes: cello,
      },
    ],
  };
}

export const DEMO_PROJECTS: Array<{ id: string; label: string; create: () => MidiProject }> = [
  { id: 'nocturne', label: 'Noturno em Lá Menor (4 faixas)', create: createNocturneDemo },
  { id: 'synthwave', label: 'Pulso Sintético (4 faixas)', create: createSynthwaveDemo },
  { id: 'baroque', label: 'Estudo Clássico em Sol (3 faixas)', create: createBaroqueDemo },
];
