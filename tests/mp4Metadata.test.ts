import { describe, expect, it } from 'vitest';
import {
  FragmentedMp4StreamMetadataPatcher,
  injectMp4MetadataDetailed,
  WAZZIMA_MP4_METADATA_TEXT,
} from '../src/lib/alphaPlayerV1/mp4Metadata';

function makeBox(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, out.byteLength, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.byteLength;
  }
  return out;
}

function buildMinimalMp4(): { mp4: Uint8Array; initialChunkOffset: number; stcoBoxOffsetInMoov: number } {
  const ftyp = makeBox('ftyp', new Uint8Array([0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]));
  const mvhd = makeBox('mvhd', new Uint8Array(16));
  // stco FullBox: version/flags (4) + entry_count (4) + 1 offset entry (4)
  const stcoPayload = new Uint8Array(12);
  const stbl = makeBox('stbl', makeBox('stco', stcoPayload));
  const minf = makeBox('minf', stbl);
  const mdia = makeBox('mdia', minf);
  const trak = makeBox('trak', mdia);
  const moov = makeBox('moov', concat([mvhd, trak]));
  const mdat = makeBox('mdat', new Uint8Array([1, 2, 3, 4]));
  const mp4 = concat([ftyp, moov, mdat]);

  const initialChunkOffset = ftyp.byteLength + moov.byteLength + 8;
  // Locate 'stco' offset inside moov
  let stcoIdx = -1;
  for (let i = 0; i < mp4.byteLength - 4; i++) {
    if (
      mp4[i] === 0x73 && // s
      mp4[i + 1] === 0x74 && // t
      mp4[i + 2] === 0x63 && // c
      mp4[i + 3] === 0x6f // o
    ) {
      stcoIdx = i;
      break;
    }
  }
  const view = new DataView(mp4.buffer);
  view.setUint32(stcoIdx + 8, 1, false); // entry_count = 1
  view.setUint32(stcoIdx + 12, initialChunkOffset, false);

  return { mp4, initialChunkOffset, stcoBoxOffsetInMoov: stcoIdx };
}

describe('mp4Metadata injector', () => {
  it('leaves non-MP4 buffers untouched', () => {
    const junk = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
    const res = injectMp4MetadataDetailed(junk);
    expect(res.injected).toBe(false);
    expect(res.delta).toBe(0);
    expect(res.bytes).toBe(junk);
  });

  it('injects WazzimaGiygg metadata inside moov and shifts stco offsets by delta', () => {
    const { mp4, initialChunkOffset, stcoBoxOffsetInMoov } = buildMinimalMp4();
    const res = injectMp4MetadataDetailed(mp4);

    expect(res.injected).toBe(true);
    expect(res.delta).toBeGreaterThan(0);

    const decoded = new TextDecoder().decode(res.bytes);
    expect(decoded).toContain(WAZZIMA_MP4_METADATA_TEXT);
    expect(decoded).toContain('udta');
    expect(decoded).toContain('ilst');

    // Because `udta` is appended after `trak`, stco remains at the same byte index
    const view = new DataView(res.bytes.buffer, res.bytes.byteOffset, res.bytes.byteLength);
    const updatedOffset = view.getUint32(stcoBoxOffsetInMoov + 12, false);
    expect(updatedOffset).toBe(initialChunkOffset + res.delta);
  });

  it('shifts subsequent chunk positions in FragmentedMp4StreamMetadataPatcher', () => {
    const { mp4 } = buildMinimalMp4();
    const patcher = new FragmentedMp4StreamMetadataPatcher();
    const first = patcher.transform(mp4, 0);
    expect(first).toHaveLength(1);
    const delta = first[0].data.byteLength - mp4.byteLength;
    expect(delta).toBeGreaterThan(0);

    const tail = new Uint8Array([9, 9, 9, 9]);
    const second = patcher.transform(tail, mp4.byteLength);
    expect(second).toHaveLength(1);
    expect(second[0].position).toBe(mp4.byteLength + delta);
    expect(patcher.flush()).toEqual([]);
  });
});
