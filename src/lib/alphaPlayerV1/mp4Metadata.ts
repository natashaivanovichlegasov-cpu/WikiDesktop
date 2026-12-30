/**
 * Zero-dependency ISO BMFF (MP4) metadata injector.
 * Embeds standard iTunes/QuickTime metadata tags inside `moov/udta/meta/ilst`
 * (`©cmt` Comment, `desc` Description, `©too` Encoder/Tool) so video properties
 * in Windows Explorer, macOS Finder/QuickTime, VLC, MediaInfo and ffprobe show
 * the WazzimaGiygg Alpha Player attribution phrase.
 *
 * Automatically shifts `stco`/`co64` chunk offsets inside `moov` and
 * `mfra/tfra` `moof_offset` entries when `moov` expands before `mdat`.
 */

export const WAZZIMA_MP4_METADATA_TEXT =
  "Feito com a ferramenta do ecossistema WazzimaGiygg Alpha Player. Don't Play Fool, Chronus!";

const TEXT_ENCODER = new TextEncoder();

const TYPE_MOOV = 'moov';
const TYPE_UDTA = 'udta';
const TYPE_META = 'meta';
const TYPE_HDLR = 'hdlr';
const TYPE_ILST = 'ilst';
const TYPE_DATA = 'data';
const TYPE_STCO = 'stco';
const TYPE_CO64 = 'co64';
const TYPE_MFRA = 'mfra';
const TYPE_TFRA = 'tfra';

const CONTAINER_TYPES = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'mfra']);

const ATOM_COMMENT = new Uint8Array([0xa9, 0x63, 0x6d, 0x74]); // ©cmt
const ATOM_DESC = new Uint8Array([0x64, 0x65, 0x73, 0x63]); // desc
const ATOM_TOOL = new Uint8Array([0xa9, 0x74, 0x6f, 0x6f]); // ©too

const MANAGED_ILST_KEYS = new Set([
  byteKey(ATOM_COMMENT),
  byteKey(ATOM_DESC),
  byteKey(ATOM_TOOL),
]);

function byteKey(bytes: Uint8Array): string {
  return `${bytes[0]},${bytes[1]},${bytes[2]},${bytes[3]}`;
}

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function readAsciiType(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  );
}

function readU32(view: DataView, offset: number): number {
  return view.getUint32(offset, false);
}

function writeU32(out: Uint8Array, offset: number, value: number): void {
  const v = value >>> 0;
  out[offset] = (v >>> 24) & 0xff;
  out[offset + 1] = (v >>> 16) & 0xff;
  out[offset + 2] = (v >>> 8) & 0xff;
  out[offset + 3] = v & 0xff;
}

function readU64(view: DataView, offset: number): bigint {
  return view.getBigUint64(offset, false);
}

function writeU64(view: DataView, offset: number, value: bigint): void {
  view.setBigUint64(offset, value, false);
}

interface BoxSpan {
  start: number;
  end: number;
  headerSize: number;
  type: string;
}

function readBoxHeader(bytes: Uint8Array, view: DataView, start: number, limit: number): BoxSpan | null {
  if (start + 8 > limit) return null;
  const size32 = readU32(view, start);
  const type = readAsciiType(bytes, start + 4);
  if (size32 === 1) {
    if (start + 16 > limit) return null;
    const large = readU64(view, start + 8);
    if (large < 16n) return null;
    const endBig = BigInt(start) + large;
    if (endBig > BigInt(limit)) return null;
    return { start, end: Number(endBig), headerSize: 16, type };
  }
  if (size32 === 0) {
    return { start, end: limit, headerSize: 8, type };
  }
  if (size32 < 8 || start + size32 > limit) return null;
  return { start, end: start + size32, headerSize: 8, type };
}

function listChildBoxes(bytes: Uint8Array, view: DataView, start: number, end: number): BoxSpan[] {
  const out: BoxSpan[] = [];
  let cursor = start;
  while (cursor < end) {
    const box = readBoxHeader(bytes, view, cursor, end);
    if (!box) break;
    out.push(box);
    cursor = box.end;
  }
  return out;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.byteLength;
  }
  return out;
}

function makeBox(typeBytes: Uint8Array, payloads: Uint8Array[]): Uint8Array {
  let payloadLen = 0;
  for (const p of payloads) payloadLen += p.byteLength;
  const total = 8 + payloadLen;
  const out = new Uint8Array(total);
  writeU32(out, 0, total);
  out.set(typeBytes.subarray(0, 4), 4);
  let cursor = 8;
  for (const p of payloads) {
    out.set(p, cursor);
    cursor += p.byteLength;
  }
  return out;
}

function makeFullBox(
  typeBytes: Uint8Array,
  version: number,
  flags: number,
  payloads: Uint8Array[]
): Uint8Array {
  const vf = new Uint8Array(4);
  vf[0] = version & 0xff;
  vf[1] = (flags >>> 16) & 0xff;
  vf[2] = (flags >>> 8) & 0xff;
  vf[3] = flags & 0xff;
  return makeBox(typeBytes, [vf, ...payloads]);
}

function buildItunesTextAtom(atomType: Uint8Array, text: string): Uint8Array {
  const utf8 = TEXT_ENCODER.encode(text);
  // data FullBox: version=0, flags=1 (UTF-8 text), locale=0 (4 bytes), payload
  const locale = new Uint8Array(4);
  const dataBox = makeFullBox(asciiBytes(TYPE_DATA), 0, 1, [locale, utf8]);
  return makeBox(atomType, [dataBox]);
}

function buildMdirHdlrBox(): Uint8Array {
  // pre_defined(4) + handler_type('mdir', 4) + reserved('appl' + 8 zeros, 12) + empty name('\0', 1)
  const payload = new Uint8Array(21);
  payload.set(asciiBytes('mdir'), 4);
  payload.set(asciiBytes('appl'), 8);
  return makeFullBox(asciiBytes(TYPE_HDLR), 0, 0, [payload]);
}

function buildMetaBox(
  text: string,
  preservedIlstItems: Uint8Array[] = [],
  preservedMetaChildren: Uint8Array[] = []
): Uint8Array {
  const ourItems = [
    buildItunesTextAtom(ATOM_COMMENT, text),
    buildItunesTextAtom(ATOM_DESC, text),
    buildItunesTextAtom(ATOM_TOOL, text),
  ];
  const ilstBox = makeBox(asciiBytes(TYPE_ILST), [...preservedIlstItems, ...ourItems]);
  const hasHdlr = preservedMetaChildren.some(
    (child) => child.byteLength >= 8 && readAsciiType(child, 4) === TYPE_HDLR
  );
  const children: Uint8Array[] = [];
  if (!hasHdlr) children.push(buildMdirHdlrBox());
  children.push(...preservedMetaChildren, ilstBox);
  return makeFullBox(asciiBytes(TYPE_META), 0, 0, children);
}

function buildUpdatedUdtaBox(
  bytes: Uint8Array,
  view: DataView,
  existingUdta: BoxSpan | null,
  text: string
): Uint8Array {
  if (!existingUdta) {
    return makeBox(asciiBytes(TYPE_UDTA), [buildMetaBox(text)]);
  }

  const udtaChildren = listChildBoxes(
    bytes,
    view,
    existingUdta.start + existingUdta.headerSize,
    existingUdta.end
  );
  const keptUdtaChildren: Uint8Array[] = [];
  const preservedIlstItems: Uint8Array[] = [];
  const preservedMetaChildren: Uint8Array[] = [];
  let foundMdirMeta = false;

  for (const child of udtaChildren) {
    if (child.type === TYPE_META && !foundMdirMeta) {
      // FullBox header inside `meta` is headerSize + 4 (version/flags)
      const metaContentStart = child.start + child.headerSize + 4;
      if (metaContentStart <= child.end) {
        const metaChildren = listChildBoxes(bytes, view, metaContentStart, child.end);
        let isMdirOrEmpty = true;
        for (const mc of metaChildren) {
          if (mc.type === TYPE_HDLR && mc.start + mc.headerSize + 12 <= mc.end) {
            const hdlrType = readAsciiType(bytes, mc.start + mc.headerSize + 8);
            if (hdlrType !== 'mdir' && hdlrType !== 'mdta') {
              isMdirOrEmpty = false;
            }
          }
        }
        if (isMdirOrEmpty) {
          foundMdirMeta = true;
          for (const mc of metaChildren) {
            if (mc.type === TYPE_ILST) {
              const ilstItems = listChildBoxes(bytes, view, mc.start + mc.headerSize, mc.end);
              for (const item of ilstItems) {
                const key = byteKey(bytes.subarray(item.start + 4, item.start + 8));
                if (!MANAGED_ILST_KEYS.has(key)) {
                  preservedIlstItems.push(bytes.slice(item.start, item.end));
                }
              }
            } else {
              preservedMetaChildren.push(bytes.slice(mc.start, mc.end));
            }
          }
          continue;
        }
      }
    }
    keptUdtaChildren.push(bytes.slice(child.start, child.end));
  }

  const metaBox = buildMetaBox(text, preservedIlstItems, preservedMetaChildren);
  return makeBox(asciiBytes(TYPE_UDTA), [...keptUdtaChildren, metaBox]);
}

function patchOffsetsInBox(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number,
  thresholdOffset: number,
  delta: number
): boolean {
  if (delta <= 0) return true;
  const children = listChildBoxes(bytes, view, start, end);
  for (const box of children) {
    if (box.type === TYPE_STCO) {
      const base = box.start + box.headerSize;
      if (base + 8 > box.end) continue;
      const entryCount = readU32(view, base + 4);
      let pos = base + 8;
      for (let i = 0; i < entryCount && pos + 4 <= box.end; i++, pos += 4) {
        const val = readU32(view, pos);
        if (val >= thresholdOffset) {
          const next = val + delta;
          if (next > 0xffffffff) return false;
          view.setUint32(pos, next, false);
        }
      }
    } else if (box.type === TYPE_CO64) {
      const base = box.start + box.headerSize;
      if (base + 8 > box.end) continue;
      const entryCount = readU32(view, base + 4);
      const thr = BigInt(thresholdOffset);
      const del = BigInt(delta);
      let pos = base + 8;
      for (let i = 0; i < entryCount && pos + 8 <= box.end; i++, pos += 8) {
        const val = readU64(view, pos);
        if (val >= thr) {
          writeU64(view, pos, val + del);
        }
      }
    } else if (box.type === TYPE_TFRA) {
      const base = box.start + box.headerSize;
      if (base + 16 > box.end) continue;
      const version = bytes[base];
      const lengthSizes = readU32(view, base + 8);
      const trafLen = ((lengthSizes >>> 4) & 3) + 1;
      const trunLen = ((lengthSizes >>> 2) & 3) + 1;
      const sampleLen = (lengthSizes & 3) + 1;
      const tailLen = trafLen + trunLen + sampleLen;
      const entryCount = readU32(view, base + 12);
      const thr = BigInt(thresholdOffset);
      const del = BigInt(delta);
      let pos = base + 16;
      for (let i = 0; i < entryCount; i++) {
        if (version === 1) {
          if (pos + 16 + tailLen > box.end) break;
          const moofOffset = readU64(view, pos + 8);
          if (moofOffset >= thr) {
            writeU64(view, pos + 8, moofOffset + del);
          }
          pos += 16 + tailLen;
        } else {
          if (pos + 8 + tailLen > box.end) break;
          const moofOffset = readU32(view, pos + 4);
          if (moofOffset >= thresholdOffset) {
            const next = moofOffset + delta;
            if (next > 0xffffffff) return false;
            view.setUint32(pos + 4, next, false);
          }
          pos += 8 + tailLen;
        }
      }
    } else if (CONTAINER_TYPES.has(box.type)) {
      if (!patchOffsetsInBox(bytes, view, box.start + box.headerSize, box.end, thresholdOffset, delta)) {
        return false;
      }
    }
  }
  return true;
}

export interface InjectMp4Result {
  bytes: Uint8Array;
  injected: boolean;
  /** Original end offset of `moov` before expansion (used for streaming patchers). */
  oldMoovEnd: number;
  /** Byte count added to `moov` (`0` when not injected). */
  delta: number;
}

/**
 * Injects WazzimaGiygg MP4 metadata (`©cmt`, `desc`, `©too`) into an MP4 byte array.
 * If the buffer is not a valid MP4 or cannot be safely patched, returns the original bytes.
 */
export function injectMp4MetadataDetailed(
  input: Uint8Array,
  text: string = WAZZIMA_MP4_METADATA_TEXT
): InjectMp4Result {
  const safeText = text.trim();
  if (!safeText || input.byteLength < 16) {
    return { bytes: input, injected: false, oldMoovEnd: 0, delta: 0 };
  }

  try {
    const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
    const topBoxes = listChildBoxes(input, view, 0, input.byteLength);
    const moov = topBoxes.find((b) => b.type === TYPE_MOOV);
    if (!moov || moov.headerSize !== 8) {
      return { bytes: input, injected: false, oldMoovEnd: 0, delta: 0 };
    }

    const moovChildren = listChildBoxes(input, view, moov.start + moov.headerSize, moov.end);
    const existingUdta = moovChildren.find((c) => c.type === TYPE_UDTA) ?? null;

    const newMoovParts: Uint8Array[] = [];
    for (const child of moovChildren) {
      if (child.type === TYPE_UDTA) continue;
      newMoovParts.push(input.slice(child.start, child.end));
    }
    newMoovParts.push(buildUpdatedUdtaBox(input, view, existingUdta, safeText));

    const newMoov = makeBox(asciiBytes(TYPE_MOOV), newMoovParts);
    const oldMoovSize = moov.end - moov.start;
    const delta = newMoov.byteLength - oldMoovSize;

    // Make sure newMoov fits in 32-bit size box (always true in practice)
    if (newMoov.byteLength > 0xffffffff) {
      return { bytes: input, injected: false, oldMoovEnd: 0, delta: 0 };
    }

    const before = input.subarray(0, moov.start);
    const after = input.subarray(moov.end);
    const out = concatBytes([before, newMoov, after]);
    const outView = new DataView(out.buffer, out.byteOffset, out.byteLength);

    if (delta !== 0) {
      const ok = patchOffsetsInBox(out, outView, 0, out.byteLength, moov.end, delta);
      if (!ok) {
        return { bytes: input, injected: false, oldMoovEnd: 0, delta: 0 };
      }
    }

    return { bytes: out, injected: true, oldMoovEnd: moov.end, delta };
  } catch {
    return { bytes: input, injected: false, oldMoovEnd: 0, delta: 0 };
  }
}

export function injectMp4Metadata(
  input: Uint8Array,
  text: string = WAZZIMA_MP4_METADATA_TEXT
): Uint8Array {
  return injectMp4MetadataDetailed(input, text).bytes;
}

/**
 * Convenience wrapper for MP4 `Blob`s (e.g. MediaRecorder native MP4 or assembled fMP4).
 */
export async function injectMp4MetadataIntoBlob(
  blob: Blob,
  text: string = WAZZIMA_MP4_METADATA_TEXT
): Promise<Blob> {
  if (!blob || blob.size < 16) return blob;
  try {
    const buffer = await blob.arrayBuffer();
    const res = injectMp4MetadataDetailed(new Uint8Array(buffer), text);
    if (!res.injected) return blob;
    const safeBytes = res.bytes.slice();
    return new Blob([safeBytes], { type: blob.type || 'video/mp4' });
  } catch {
    return blob;
  }
}

/**
 * Streaming patcher for direct-to-disk fragmented MP4 exports (`StreamTarget`).
 * Expands `moov` in the opening chunk (position === 0), shifts every subsequent
 * chunk write position by `+delta`, and updates `mfra/tfra` offsets if `mfra`
 * appears within a chunk.
 */
export class FragmentedMp4StreamMetadataPatcher {
  private readonly text: string;
  private initialized = false;
  private oldMoovEnd = 0;
  private delta = 0;
  private mfraBuffer: Uint8Array | null = null;
  private mfraStartPos = 0;
  private mfraExpectedSize = 0;

  constructor(text: string = WAZZIMA_MP4_METADATA_TEXT) {
    this.text = text;
  }

  transform(chunk: Uint8Array, position: number): Array<{ data: Uint8Array; position: number }> {
    // 1) Opening chunk containing ftyp + moov
    if (!this.initialized && position === 0) {
      this.initialized = true;
      const res = injectMp4MetadataDetailed(chunk, this.text);
      if (res.injected && res.delta > 0) {
        this.oldMoovEnd = res.oldMoovEnd;
        this.delta = res.delta;
        return [{ data: res.bytes, position: 0 }];
      }
      return [{ data: chunk, position: 0 }];
    }

    if (this.delta === 0) {
      return [{ data: chunk, position }];
    }

    const shiftedPos = position >= this.oldMoovEnd ? position + this.delta : position;

    // 2) Continue buffering a split `mfra` box if started in a previous chunk
    if (this.mfraBuffer) {
      const combined = concatBytes([this.mfraBuffer, chunk]);
      if (combined.byteLength >= this.mfraExpectedSize) {
        const mfraSlice = combined.slice(0, this.mfraExpectedSize);
        const mfraView = new DataView(mfraSlice.buffer, mfraSlice.byteOffset, mfraSlice.byteLength);
        patchOffsetsInBox(mfraSlice, mfraView, 0, mfraSlice.byteLength, this.oldMoovEnd, this.delta);
        const writes: Array<{ data: Uint8Array; position: number }> = [
          { data: mfraSlice, position: this.mfraStartPos },
        ];
        if (combined.byteLength > this.mfraExpectedSize) {
          writes.push({
            data: combined.subarray(this.mfraExpectedSize),
            position: this.mfraStartPos + this.mfraExpectedSize,
          });
        }
        this.mfraBuffer = null;
        this.mfraExpectedSize = 0;
        return writes;
      }
      this.mfraBuffer = combined;
      return [];
    }

    // 3) Check if an `mfra` box starts inside this chunk (only ever happens at finalization)
    const mfraIdx = findTopLevelMfraOffset(chunk);
    if (mfraIdx >= 0 && mfraIdx + 8 <= chunk.byteLength) {
      const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
      const mfraSize = readU32(view, mfraIdx);
      if (mfraSize >= 8 && mfraIdx + mfraSize <= chunk.byteLength) {
        const patched = chunk.slice();
        const patchedView = new DataView(patched.buffer, patched.byteOffset, patched.byteLength);
        patchOffsetsInBox(
          patched,
          patchedView,
          mfraIdx,
          mfraIdx + mfraSize,
          this.oldMoovEnd,
          this.delta
        );
        return [{ data: patched, position: shiftedPos }];
      }
      if (mfraSize >= 8 && mfraSize <= 16 * 1024 * 1024) {
        const writes: Array<{ data: Uint8Array; position: number }> = [];
        if (mfraIdx > 0) {
          writes.push({ data: chunk.subarray(0, mfraIdx), position: shiftedPos });
        }
        this.mfraBuffer = chunk.slice(mfraIdx);
        this.mfraStartPos = shiftedPos + mfraIdx;
        this.mfraExpectedSize = mfraSize;
        return writes;
      }
    }

    return [{ data: chunk, position: shiftedPos }];
  }

  flush(): Array<{ data: Uint8Array; position: number }> {
    if (!this.mfraBuffer) return [];
    const leftover = this.mfraBuffer;
    const pos = this.mfraStartPos;
    this.mfraBuffer = null;
    this.mfraExpectedSize = 0;
    return [{ data: leftover, position: pos }];
  }
}

function findTopLevelMfraOffset(chunk: Uint8Array): number {
  if (chunk.byteLength < 8) return -1;
  // Fast scan for 'mfra' preceded by a plausible box size (8..16MB)
  for (let i = 4; i + 4 <= chunk.byteLength; i++) {
    if (
      chunk[i] === 0x6d && // m
      chunk[i + 1] === 0x66 && // f
      chunk[i + 2] === 0x72 && // r
      chunk[i + 3] === 0x61 // a
    ) {
      const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
      const size = readU32(view, i - 4);
      if (size >= 16 && size <= 16 * 1024 * 1024) {
        // Verify next box inside mfra starts with 'tfra' or 'mfro'
        if (i + 12 <= chunk.byteLength) {
          const inner = readAsciiType(chunk, i + 8);
          if (inner === TYPE_TFRA || inner === 'mfro') {
            return i - 4;
          }
        }
      }
    }
  }
  return -1;
}
