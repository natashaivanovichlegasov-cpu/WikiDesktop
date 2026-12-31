import { describe, expect, it } from 'vitest';
import {
  BSP_HEADER_SIZE,
  BSP_LUMPS,
  VBSP_MAGIC,
  buildDemoBsp,
  extractPakFileEntry,
  formatBspBytes,
  parseBsp,
  parseEntityLump,
} from '../src/lib/bspsrc/bspParser';
import { DEFAULT_BSPSRC_OPTIONS, decompileBspToVmf } from '../src/lib/bspsrc/vmfDecompiler';

describe('BSPSRC — VBSP parser & VMF decompiler', () => {
  it('parses the generated demo VBSP v20 map with brushes, entities, props and pakfile', () => {
    const bytes = buildDemoBsp();
    const bsp = parseBsp(bytes, 'wazzima_demo.bsp');

    expect(bsp.version).toBe(20);
    expect(bsp.fileName).toBe('wazzima_demo.bsp');
    expect(bsp.entities).toHaveLength(6);
    expect(bsp.brushes).toHaveLength(2);
    expect(bsp.brushSides).toHaveLength(12);
    expect(bsp.planes).toHaveLength(12);
    expect(bsp.texData).toHaveLength(3);
    expect(bsp.texInfo).toHaveLength(3);
    expect(bsp.models).toHaveLength(3);
    expect(bsp.staticPropModels).toEqual(['models/props_c17/oildrum001.mdl']);
    expect(bsp.staticProps).toHaveLength(1);
    expect(bsp.staticProps[0].origin).toEqual([-120, -80, 0]);
    expect(bsp.pakEntries).toHaveLength(2);
    expect(bsp.protectionAlerts).toHaveLength(0);
  });

  it('extracts an uncompressed STORE file from the embedded pakfile ZIP', () => {
    const bytes = buildDemoBsp();
    const bsp = parseBsp(bytes, 'wazzima_demo.bsp');
    const vmtEntry = bsp.pakEntries.find((e) => e.name === 'materials/custom/demo_wall.vmt');

    expect(vmtEntry).toBeDefined();
    expect(bsp.pakFileBytes).not.toBeNull();

    const extracted = extractPakFileEntry(bsp.pakFileBytes!, vmtEntry!);
    expect(extracted).not.toBeNull();

    const text = new TextDecoder().decode(extracted!);
    expect(text).toContain('LightmappedGeneric');
    expect(text).toContain('brick/brickwall003a');
  });

  it('decompiles VBSP v20 into valid Hammer .vmf text with solids, entities, I/O and static props', () => {
    const bsp = parseBsp(buildDemoBsp(), 'wazzima_demo.bsp');
    const result = decompileBspToVmf(bsp, DEFAULT_BSPSRC_OPTIONS);

    expect(result.stats.worldBrushesWritten).toBe(2);
    expect(result.stats.pointEntitiesWritten).toBe(3);
    expect(result.stats.brushEntitiesWritten).toBe(2);
    expect(result.stats.staticPropsWritten).toBe(1);
    expect(result.stats.outputsWritten).toBe(1);

    expect(result.vmf).toContain('world');
    expect(result.vmf).toContain('solid');
    expect(result.vmf).toContain('side');
    expect(result.vmf).toContain('"plane"');
    expect(result.vmf).toContain('"uaxis"');
    expect(result.vmf).toContain('"vaxis"');
    expect(result.vmf).toContain('"classname" "func_button"');
    expect(result.vmf).toContain('connections');
    expect(result.vmf).toContain('"OnPressed"');
    expect(result.vmf).toContain('"classname" "prop_static"');
    expect(result.vmf).toContain('"model" "models/props_c17/oildrum001.mdl"');
  });

  it('respects decompiler options to omit static props and outputs', () => {
    const bsp = parseBsp(buildDemoBsp(), 'wazzima_demo.bsp');
    const result = decompileBspToVmf(bsp, {
      ...DEFAULT_BSPSRC_OPTIONS,
      writeStaticProps: false,
      writeOutputs: false,
      writePointEntities: false,
    });

    expect(result.stats.staticPropsWritten).toBe(0);
    expect(result.stats.outputsWritten).toBe(0);
    expect(result.stats.pointEntitiesWritten).toBe(0);
    expect(result.vmf).not.toContain('"classname" "prop_static"');
    expect(result.vmf).not.toContain('connections');
  });

  it('detects anti-decompilation flags and info_no_decomp entity', () => {
    const entText = [
      '{',
      '"classname" "worldspawn"',
      '"no_decomp" "1"',
      '}',
      '{',
      '"classname" "info_no_decomp"',
      '"origin" "0 0 0"',
      '}',
      '',
    ].join('\n');
    const entBytes = new TextEncoder().encode(entText + '\0');

    const buf = new Uint8Array(BSP_HEADER_SIZE + entBytes.byteLength);
    const dv = new DataView(buf.buffer);
    dv.setUint32(0, VBSP_MAGIC, true);
    dv.setInt32(4, 20, true);
    const lumpBase = 8 + BSP_LUMPS.ENTITIES * 16;
    dv.setInt32(lumpBase, BSP_HEADER_SIZE, true);
    dv.setInt32(lumpBase + 4, entBytes.byteLength, true);
    buf.set(entBytes, BSP_HEADER_SIZE);

    const parsed = parseBsp(buf, 'protected.bsp');
    const codes = parsed.protectionAlerts.map((a) => a.code);
    expect(codes).toContain('ANTI_DECOMP_FLAG');
    expect(codes).toContain('INFO_NO_DECOMP');
    expect(codes).toContain('EMPTY_BRUSHES');
  });

  it('rejects truncated or non-VBSP buffers', () => {
    expect(() => parseBsp(new Uint8Array(128), 'short.bsp')).toThrow();

    const invalid = new Uint8Array(BSP_HEADER_SIZE);
    new DataView(invalid.buffer).setUint32(0, 0x12345678, true);
    expect(() => parseBsp(invalid, 'invalid.bsp')).toThrow();
  });

  it('parses entity keyvalues and Source ESC-delimited outputs', () => {
    const ents = parseEntityLump(
      '{"classname" "trigger_once"\n"OnStartTouch" "door\x1bOpen\x1b\x1b0.5\x1b1"}\n'
    );
    expect(ents).toHaveLength(1);
    expect(ents[0].classname).toBe('trigger_once');
    expect(ents[0].outputs).toEqual([
      {
        name: 'OnStartTouch',
        value: 'door,Open,,0.5,1',
      },
    ]);
    expect(formatBspBytes(512)).toBe('512 B');
    expect(formatBspBytes(2048)).toBe('2.0 KB');
  });
});
