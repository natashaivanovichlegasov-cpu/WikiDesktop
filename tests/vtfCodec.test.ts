import { describe, expect, it } from 'vitest';
import {
  analyzeRgbaAlpha,
  bleedAlphaColors,
  buildDiffHeatmapRgba,
  computeAverageReflectivity,
  computeImageByteSize,
  computeImageQualityMetrics,
  computeMipmapCount,
  createZipArchive,
  decodeVtf,
  encodePixels,
  encodeVtf,
  generateVmtContent,
  getVtfFormatLabel,
  isPowerOfTwo,
  nearestPowerOfTwo,
  normalizeNormalMapRgba,
  normalizeVmtTexturePath,
  runVtfDiagnostics,
  verifyVtfBinary,
  VTF_DEFAULT_SPRAY_FLAGS,
  VTF_FLAGS,
  VtfImageFormat,
} from '../src/lib/vtf/vtfCodec';
import {
  generateGmodAddonJson,
  generateL4d2AddonInfoTxt,
  getSourceGameProfile,
  hexToSourceColor2,
  SOURCE_GAME_PROFILES,
} from '../src/lib/vtf/sourceGames';

function makeSolidGradientRgba(width: number, height: number, alpha = 255): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      out[i] = Math.round((x / Math.max(1, width - 1)) * 255);
      out[i + 1] = Math.round((y / Math.max(1, height - 1)) * 255);
      out[i + 2] = 128;
      out[i + 3] = alpha;
    }
  }
  return out;
}

describe('vtfCodec', () => {
  it('computes power-of-two dimensions and mipmap counts accurately', () => {
    expect(isPowerOfTwo(512)).toBe(true);
    expect(isPowerOfTwo(300)).toBe(false);
    expect(nearestPowerOfTwo(300)).toBe(256);
    expect(nearestPowerOfTwo(400)).toBe(512);
    expect(computeMipmapCount(16, 16)).toBe(5);
    expect(computeMipmapCount(64, 32)).toBe(7);
    expect(computeImageByteSize(16, 16, VtfImageFormat.DXT1)).toBe(128);
    expect(computeImageByteSize(16, 16, VtfImageFormat.DXT5)).toBe(256);
    expect(computeImageByteSize(16, 16, VtfImageFormat.RGBA8888)).toBe(1024);
  });

  it('round-trips RGBA8888 VTF v7.4 losslessly including mipmaps and resources', () => {
    const base = makeSolidGradientRgba(32, 32, 210);
    const bytes = encodeVtf({
      version: '7.4',
      width: 32,
      height: 32,
      format: VtfImageFormat.RGBA8888,
      flags: VTF_DEFAULT_SPRAY_FLAGS,
      frames: [{ rgba: base }],
      generateMipmaps: true,
      includeLowRes: true,
    });

    const decoded = decodeVtf(bytes);
    expect(decoded.header.versionString).toBe('7.4');
    expect(decoded.header.width).toBe(32);
    expect(decoded.header.height).toBe(32);
    expect(decoded.header.highResFormat).toBe(VtfImageFormat.RGBA8888);
    expect(decoded.header.mipmapCount).toBe(6);
    expect(decoded.header.resources.map((r) => r.tag)).toEqual(['LOW_RES', 'HIGH_RES']);
    expect(decoded.lowResRgba).not.toBeNull();
    expect(decoded.mips[0].frames[0]).toEqual(base);
    expect(decoded.warnings).toEqual([]);
  });

  it('encodes and decodes DXT1, DXT3, and DXT5 with preserved alpha behavior', () => {
    const base = makeSolidGradientRgba(16, 16, 180);
    // Punch a transparent corner pixel
    base[3] = 0;

    for (const fmt of [VtfImageFormat.DXT1, VtfImageFormat.DXT3, VtfImageFormat.DXT5]) {
      const encoded = encodeVtf({
        version: '7.4',
        width: 16,
        height: 16,
        format: fmt,
        flags: VTF_FLAGS.CLAMPS | VTF_FLAGS.CLAMPT | VTF_FLAGS.EIGHTBITALPHA,
        frames: [{ rgba: base }],
        generateMipmaps: false,
      });
      const decoded = decodeVtf(encoded);
      expect(decoded.header.highResFormat).toBe(fmt);
      expect(decoded.mips[0].frames[0].length).toBe(16 * 16 * 4);
      if (fmt === VtfImageFormat.DXT5 || fmt === VtfImageFormat.DXT3) {
        expect(decoded.mips[0].frames[0][3]).toBeLessThan(20);
        // Opaque-ish interior pixel stays translucent around 180
        const midAlpha = decoded.mips[0].frames[0][(8 * 16 + 8) * 4 + 3];
        expect(midAlpha).toBeGreaterThan(150);
        expect(midAlpha).toBeLessThan(210);
      }
    }
  });

  it('supports fading sprays (custom mipmap overrides) and multi-frame animations', () => {
    const frame0 = new Uint8ClampedArray(16 * 16 * 4);
    const frame1 = new Uint8ClampedArray(16 * 16 * 4);
    const mip1Override = new Uint8ClampedArray(8 * 8 * 4);
    for (let i = 0; i < frame0.length; i += 4) {
      frame0[i] = 255;
      frame0[i + 3] = 255;
      frame1[i + 2] = 255;
      frame1[i + 3] = 255;
    }
    for (let i = 0; i < mip1Override.length; i += 4) {
      mip1Override[i + 1] = 255; // pure green at mip level 1
      mip1Override[i + 3] = 255;
    }

    const bytes = encodeVtf({
      version: '7.2',
      width: 16,
      height: 16,
      format: VtfImageFormat.RGBA8888,
      flags: VTF_FLAGS.CLAMPS | VTF_FLAGS.CLAMPT,
      frames: [
        { rgba: frame0, mipOverrides: { 1: mip1Override } },
        { rgba: frame1 },
      ],
      generateMipmaps: true,
      firstFrame: 1,
    });

    const decoded = decodeVtf(bytes);
    expect(decoded.header.versionString).toBe('7.2');
    expect(decoded.header.frames).toBe(2);
    expect(decoded.header.firstFrame).toBe(1);
    expect(decoded.mips[0].frames[0][0]).toBe(255); // frame 0 red
    expect(decoded.mips[0].frames[1][2]).toBe(255); // frame 1 blue
    expect(decoded.mips[1].frames[0][1]).toBe(255); // frame 0 mip 1 green override!
    expect(decoded.mips[1].frames[0][0]).toBe(0);
  });

  it('rejects invalid signatures and truncated buffers safely', () => {
    expect(() => decodeVtf(new Uint8Array(10))).toThrow();
    const bad = new Uint8Array(80);
    bad[0] = 0x50; // P
    bad[1] = 0x4e; // N
    bad[2] = 0x47; // G
    expect(() => decodeVtf(bad)).toThrow();
  });

  it('generates reflectivity and valid VMT shader scripts', () => {
    const white = new Uint8ClampedArray([255, 255, 255, 255]);
    expect(computeAverageReflectivity(white)).toEqual([1, 1, 1]);

    const vmt = generateVmtContent({
      shader: 'UnlitGeneric',
      texturePath: 'materials\\vgui/logos/spray.vtf',
      translucent: true,
      alphaTest: false,
      noCull: true,
      noDecal: false,
      ignoreZ: false,
      additive: false,
      surfaceProp: 'metal',
    });
    expect(vmt).toContain('"UnlitGeneric"');
    expect(vmt).toContain('"$basetexture" "vgui/logos/spray"');
    expect(vmt).toContain('"$translucent" "1"');
    expect(vmt).toContain('"$nocull" "1"');
    expect(vmt).toContain('"$surfaceprop" "metal"');
  });

  it('defaults to VTF v7.2 (no resource table) and normalizes TF2 alpha/mip flags', () => {
    const translucent = makeSolidGradientRgba(16, 16, 128);
    const dxt5Bytes = encodeVtf({
      width: 16,
      height: 16,
      format: VtfImageFormat.DXT5,
      // Deliberately omit EIGHTBITALPHA and pass NOMIP to test sync
      flags: VTF_FLAGS.CLAMPS | VTF_FLAGS.CLAMPT | VTF_FLAGS.NOMIP,
      frames: [{ rgba: translucent }],
      generateMipmaps: false,
    });
    const decoded = decodeVtf(dxt5Bytes);
    expect(decoded.header.versionString).toBe('7.2');
    expect(decoded.header.headerSize).toBe(80);
    expect(decoded.header.numResources).toBe(0);
    expect(decoded.header.mipmapCount).toBe(1);
    expect((decoded.header.flags & VTF_FLAGS.NOMIP) !== 0).toBe(true);
    expect((decoded.header.flags & VTF_FLAGS.EIGHTBITALPHA) !== 0).toBe(true);

    // Switching to opaque DXT1 with stale alpha flags should clear them
    const opaqueBytes = encodeVtf({
      width: 16,
      height: 16,
      format: VtfImageFormat.DXT1,
      flags: VTF_FLAGS.EIGHTBITALPHA | VTF_FLAGS.ONEBITALPHA | VTF_FLAGS.NOMIP,
      frames: [{ rgba: makeSolidGradientRgba(16, 16, 255) }],
      generateMipmaps: true,
    });
    const decodedOpaque = decodeVtf(opaqueBytes);
    expect((decodedOpaque.header.flags & VTF_FLAGS.EIGHTBITALPHA) === 0).toBe(true);
    expect((decodedOpaque.header.flags & VTF_FLAGS.ONEBITALPHA) === 0).toBe(true);
    expect((decodedOpaque.header.flags & VTF_FLAGS.NOMIP) === 0).toBe(true);
  });

  it('serializes DXT1_ONEBITALPHA as format DXT1 (13) + ONEBITALPHA flag for TF2/VTFLib compatibility', () => {
    const rgba = makeSolidGradientRgba(16, 16, 255);
    // Transparent corner pixel
    rgba[3] = 0;

    const bytes = encodeVtf({
      width: 16,
      height: 16,
      format: VtfImageFormat.DXT1_ONEBITALPHA,
      flags: VTF_FLAGS.CLAMPS | VTF_FLAGS.CLAMPT | VTF_FLAGS.EIGHTBITALPHA,
      frames: [{ rgba }],
      generateMipmaps: false,
    });

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getInt32(0x34, true)).toBe(VtfImageFormat.DXT1);

    const decoded = decodeVtf(bytes);
    expect(decoded.header.highResFormat).toBe(VtfImageFormat.DXT1);
    expect((decoded.header.flags & VTF_FLAGS.ONEBITALPHA) !== 0).toBe(true);
    expect((decoded.header.flags & VTF_FLAGS.EIGHTBITALPHA) === 0).toBe(true);
    expect(decoded.mips[0].frames[0][3]).toBe(0);
    expect(decoded.mips[0].frames[0][(8 * 16 + 8) * 4 + 3]).toBe(255);
  });

  it('throws explicitly on empty frames, mismatched pixel buffers, or unsupported write formats', () => {
    expect(() =>
      encodeVtf({
        width: 16,
        height: 16,
        format: VtfImageFormat.RGBA8888,
        flags: 0,
        frames: [],
      })
    ).toThrow();

    expect(() =>
      encodeVtf({
        width: 16,
        height: 16,
        format: VtfImageFormat.RGBA8888,
        flags: 0,
        frames: [{ rgba: new Uint8ClampedArray(4) }],
      })
    ).toThrow();

    expect(() =>
      encodePixels(new Uint8ClampedArray(16 * 16 * 4), 16, 16, VtfImageFormat.ARGB8888)
    ).toThrow();
  });

  it('decodes extra Source/TF2 formats and ignores inline or out-of-bounds resource entries', () => {
    const width = 16;
    const height = 16;
    const buildV72 = (fmt: VtfImageFormat, pixelBytes: Uint8Array): Uint8Array => {
      const out = new Uint8Array(80 + pixelBytes.byteLength);
      const view = new DataView(out.buffer);
      out.set([0x56, 0x54, 0x46, 0x00], 0);
      view.setUint32(0x04, 7, true);
      view.setUint32(0x08, 2, true);
      view.setUint32(0x0c, 80, true);
      view.setUint16(0x10, width, true);
      view.setUint16(0x12, height, true);
      view.setUint32(0x14, VTF_FLAGS.NOMIP, true);
      view.setUint16(0x18, 1, true);
      view.setInt32(0x34, fmt, true);
      view.setUint8(0x38, 1);
      view.setInt32(0x39, VtfImageFormat.NONE, true);
      view.setUint16(0x3f, 1, true);
      out.set(pixelBytes, 80);
      return out;
    };

    // ARGB8888: A=128, R=255, G=64, B=32
    const argb = new Uint8Array(width * height * 4);
    for (let i = 0; i < argb.length; i += 4) {
      argb[i] = 128;
      argb[i + 1] = 255;
      argb[i + 2] = 64;
      argb[i + 3] = 32;
    }
    const decArgb = decodeVtf(buildV72(VtfImageFormat.ARGB8888, argb));
    expect(Array.from(decArgb.mips[0].frames[0].slice(0, 4))).toEqual([255, 64, 32, 128]);
    expect(getVtfFormatLabel(VtfImageFormat.ARGB8888)).toBe('ARGB8888');

    // BGR565: pure red (b=0, g=0, r=31 -> value 0x001f)
    const bgr565 = new Uint8Array(width * height * 2);
    for (let i = 0; i < bgr565.length; i += 2) {
      bgr565[i] = 0x1f;
      bgr565[i + 1] = 0x00;
    }
    const decBgr565 = decodeVtf(buildV72(VtfImageFormat.BGR565, bgr565));
    expect(decBgr565.mips[0].frames[0][0]).toBe(255);
    expect(decBgr565.mips[0].frames[0][2]).toBe(0);

    // BGRA4444: A=0xf, R=0xf, G=0x0, B=0x0 -> 0xff00
    const bgra4444 = new Uint8Array(width * height * 2);
    for (let i = 0; i < bgra4444.length; i += 2) {
      bgra4444[i] = 0x00;
      bgra4444[i + 1] = 0xff;
    }
    const decBgra4444 = decodeVtf(buildV72(VtfImageFormat.BGRA4444, bgra4444));
    expect(Array.from(decBgra4444.mips[0].frames[0].slice(0, 4))).toEqual([255, 0, 0, 255]);

    // BGRA5551: A=1, R=31, G=0, B=0 -> 0xfc00
    const bgra5551 = new Uint8Array(width * height * 2);
    for (let i = 0; i < bgra5551.length; i += 2) {
      bgra5551[i] = 0x00;
      bgra5551[i + 1] = 0xfc;
    }
    const decBgra5551 = decodeVtf(buildV72(VtfImageFormat.BGRA5551, bgra5551));
    expect(Array.from(decBgra5551.mips[0].frames[0].slice(0, 4))).toEqual([255, 0, 0, 255]);

    // RGB888_BLUESCREEN & BGR888_BLUESCREEN key pure blue (0,0,255) to alpha 0
    const rgbBs = new Uint8Array(width * height * 3);
    rgbBs[0] = 0;
    rgbBs[1] = 0;
    rgbBs[2] = 255;
    rgbBs[3] = 200;
    rgbBs[4] = 100;
    rgbBs[5] = 50;
    const decRgbBs = decodeVtf(buildV72(VtfImageFormat.RGB888_BLUESCREEN, rgbBs));
    expect(decRgbBs.mips[0].frames[0][3]).toBe(0);
    expect(decRgbBs.mips[0].frames[0][7]).toBe(255);

    const bgrBs = new Uint8Array(width * height * 3);
    bgrBs[0] = 255;
    bgrBs[1] = 0;
    bgrBs[2] = 0;
    const decBgrBs = decodeVtf(buildV72(VtfImageFormat.BGR888_BLUESCREEN, bgrBs));
    expect(decBgrBs.mips[0].frames[0][3]).toBe(0);

    // Inline resource entry (flags & 0x02) + out-of-bounds HIGH_RES must fall back safely
    const v73 = new Uint8Array(88 + width * height * 4);
    const v73View = new DataView(v73.buffer);
    v73.set([0x56, 0x54, 0x46, 0x00], 0);
    v73View.setUint32(0x04, 7, true);
    v73View.setUint32(0x08, 3, true);
    v73View.setUint32(0x0c, 88, true);
    v73View.setUint16(0x10, width, true);
    v73View.setUint16(0x12, height, true);
    v73View.setUint32(0x14, VTF_FLAGS.NOMIP, true);
    v73View.setUint16(0x18, 1, true);
    v73View.setInt32(0x34, VtfImageFormat.RGBA8888, true);
    v73View.setUint8(0x38, 1);
    v73View.setInt32(0x39, VtfImageFormat.NONE, true);
    v73View.setUint16(0x3f, 1, true);
    v73View.setUint32(0x44, 1, true);
    // HIGH_RES tag with inline flag 0x02 and bogus offset
    v73[0x50] = 0x30;
    v73[0x53] = 0x02;
    v73View.setUint32(0x54, 0xdeadbeef, true);
    v73[88] = 42;
    v73[89] = 100;
    v73[90] = 200;
    v73[91] = 255;
    const decV73 = decodeVtf(v73);
    expect(Array.from(decV73.mips[0].frames[0].slice(0, 4))).toEqual([42, 100, 200, 255]);
  });

  it('analyzes alpha modes, normalizes VMT paths, and emits AnimatedTexture proxies', () => {
    const opaque = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
    expect(analyzeRgbaAlpha(opaque).mode).toBe('opaque');

    const binary = new Uint8ClampedArray([10, 20, 30, 0, 40, 50, 60, 255]);
    expect(analyzeRgbaAlpha(binary).mode).toBe('binary');

    const smooth = new Uint8ClampedArray([10, 20, 30, 128, 40, 50, 60, 255]);
    expect(analyzeRgbaAlpha(smooth).mode).toBe('smooth');

    const blank = new Uint8ClampedArray([0, 0, 0, 0, 255, 255, 255, 0]);
    expect(analyzeRgbaAlpha(blank).allBlank).toBe(true);

    const white = new Uint8ClampedArray([255, 255, 255, 255, 254, 254, 254, 255]);
    expect(analyzeRgbaAlpha(white).allWhite).toBe(true);

    expect(normalizeVmtTexturePath('D:\\TF2\\tf\\materials\\wzzm\\meu_spray.vtf')).toBe(
      'wzzm/meu_spray'
    );

    const animVmt = generateVmtContent({
      shader: 'LightmappedGeneric',
      texturePath: 'wzzm/animado',
      translucent: false,
      alphaTest: false,
      noCull: false,
      noDecal: false,
      ignoreZ: false,
      additive: false,
      animatedFrameCount: 4,
      animatedFps: 12,
    });
    expect(animVmt).toContain('"AnimatedTexture"');
    expect(animVmt).toContain('"animatedTextureFrameRate" "12"');
  });

  it('flags Hammer/TF2 mismatch issues in diagnostics and returns ok when clean', () => {
    const opaqueStats = analyzeRgbaAlpha(new Uint8ClampedArray([100, 120, 140, 255]));
    const broken = runVtfDiagnostics({
      fileName: 'meu_spray',
      width: 512,
      height: 512,
      format: VtfImageFormat.DXT1,
      version: '7.4',
      flags: VTF_FLAGS.NOMIP | VTF_FLAGS.TRILINEAR,
      frameCount: 2,
      generateMipmaps: false,
      estimatedBytes: 100000,
      vmtShader: 'LightmappedGeneric',
      vmtPath: 'vgui/logos/outro_nome',
      vmtTranslucent: true,
      vmtAlphaTest: true,
      includeAnimatedProxy: false,
      alphaStats: opaqueStats,
    });
    const ids = broken.map((i) => i.id);
    expect(ids).toContain('vmt-name-mismatch');
    expect(ids).toContain('unneeded-translucent');
    expect(ids).toContain('alpha-flag-conflict');
    expect(ids).toContain('nomip-trilinear');
    expect(ids).toContain('anim-no-proxy');
    expect(ids).toContain('version-compat');

    const clean = runVtfDiagnostics({
      fileName: 'parede_wzzm',
      width: 512,
      height: 512,
      format: VtfImageFormat.DXT1,
      version: '7.2',
      flags: VTF_FLAGS.TRILINEAR | VTF_FLAGS.SRGB,
      frameCount: 1,
      generateMipmaps: true,
      estimatedBytes: 174900,
      vmtShader: 'LightmappedGeneric',
      vmtPath: 'wzzm/parede_wzzm',
      vmtTranslucent: false,
      vmtAlphaTest: false,
      includeAnimatedProxy: false,
      alphaStats: opaqueStats,
    });
    expect(clean).toHaveLength(1);
    expect(clean[0].severity).toBe('ok');
  });

  it('builds a valid uncompressed ZIP bundle containing VTF and VMT entries', () => {
    const vtfData = new Uint8Array([0x56, 0x54, 0x46, 0x00, 0x07]);
    const vmtData = new TextEncoder().encode('"LightmappedGeneric"\n{\n}\n');
    const zip = createZipArchive([
      { name: 'materials/wzzm/teste.vtf', data: vtfData },
      { name: 'materials/wzzm/teste.vmt', data: vmtData },
    ]);
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50); // PK\x03\x04
    expect(view.getUint32(zip.byteLength - 22, true)).toBe(0x06054b50); // PK\x05\x06
    expect(view.getUint16(zip.byteLength - 14, true)).toBe(2); // total entries
    expect(view.getUint16(zip.byteLength - 12, true)).toBe(2);
    // Check payload text is present verbatim in STORE archive
    expect(new TextDecoder().decode(zip)).toContain('materials/wzzm/teste.vtf');
    expect(new TextDecoder().decode(zip)).toContain('materials/wzzm/teste.vmt');
  });

  it('provides valid Source Engine game profiles and addon metadata helpers', () => {
    expect(SOURCE_GAME_PROFILES.length).toBeGreaterThanOrEqual(12);
    const universal = getSourceGameProfile('universal');
    expect(universal.recommendedVersion).toBe('7.2');
    expect(universal.supportedVersions).toEqual(['7.1', '7.2']);

    const gmod = getSourceGameProfile('gmod');
    expect(gmod.addonFormat).toBe('gmod-json');
    expect(gmod.supportedVersions).toContain('7.5');

    const l4d2 = getSourceGameProfile('l4d2');
    expect(l4d2.addonFormat).toBe('l4d2-txt');
    expect(l4d2.recommendedVersion).toBe('7.5');

    const portal2 = getSourceGameProfile('portal2');
    expect(portal2.supportsNoPortal).toBe(true);

    const gmodJson = JSON.parse(generateGmodAddonJson('Meu "Addon" Source'));
    expect(gmodJson.title).toBe("Meu 'Addon' Source");
    expect(gmodJson.type).toBe('effects');
    expect(Array.isArray(gmodJson.tags)).toBe(true);

    const l4d2Txt = generateL4d2AddonInfoTxt('Parede Custom', 'Textura para "L4D2"');
    expect(l4d2Txt).toContain('"AddonInfo"');
    expect(l4d2Txt).toContain('addontitle\t\t"Parede Custom"');
    expect(l4d2Txt).toContain('addonDescription\t"Textura para \'L4D2\'"');
    expect(l4d2Txt).toContain('addonContent_Skin\t1');

    expect(hexToSourceColor2('#ff8000')).toBe('{1.00 0.50 0.00}');
    expect(hexToSourceColor2('invalid')).toBeNull();
  });

  it('emits extended VMT shader parameters and TextureScroll alongside AnimatedTexture', () => {
    const vmt = generateVmtContent({
      shader: 'VertexLitGeneric',
      texturePath: 'materials/models/custom/prop.vtf',
      bumpMapPath: 'materials/models/custom/prop_normal.vtf',
      translucent: false,
      alphaTest: true,
      alphaTestReference: 0.35,
      noCull: true,
      noDecal: false,
      decal: true,
      model: true,
      ignoreZ: false,
      additive: false,
      selfIllum: true,
      envMap: true,
      noPortal: true,
      phong: true,
      phongExponent: 32,
      phongBoost: 1.5,
      color2: '{1.00 0.50 0.25}',
      surfaceProp: 'metal',
      keywords: 'custom, prop, "source"',
      animatedFrameCount: 4,
      animatedFps: 8,
      scrollRate: 0.25,
      scrollAngle: 90,
    });

    expect(vmt).toContain('"VertexLitGeneric"');
    expect(vmt).toContain('"$basetexture" "models/custom/prop"');
    expect(vmt).toContain('"$bumpmap" "models/custom/prop_normal"');
    expect(vmt).toContain('"$alphatest" "1"');
    expect(vmt).toContain('"$alphatestreference" "0.35"');
    expect(vmt).toContain('"$decal" "1"');
    expect(vmt).toContain('"$model" "1"');
    expect(vmt).toContain('"$selfillum" "1"');
    expect(vmt).toContain('"$envmap" "env_cubemap"');
    expect(vmt).toContain('"%noportal" "1"');
    expect(vmt).toContain('"$phong" "1"');
    expect(vmt).toContain('"$phongexponent" "32"');
    expect(vmt).toContain('"$phongboost" "1.5"');
    expect(vmt).toContain('"$color2" "{1.00 0.50 0.25}"');
    expect(vmt).toContain('"%keywords" "custom, prop, source"');
    expect(vmt).toContain('"AnimatedTexture"');
    expect(vmt).toContain('"TextureScroll"');
    expect(vmt).toContain('"textureScrollRate" "0.25"');
    expect(vmt).toContain('"textureScrollAngle" "90"');
  });

  it('validates multi-game Source constraints accurately in diagnostics', () => {
    const opaqueStats = analyzeRgbaAlpha(new Uint8ClampedArray([100, 120, 140, 255]));
    const universal = getSourceGameProfile('universal');
    const gmod = getSourceGameProfile('gmod');
    const l4d2 = getSourceGameProfile('l4d2');

    const universalIssues = runVtfDiagnostics({
      fileName: 'prop_grande',
      width: 2048,
      height: 2048,
      format: VtfImageFormat.DXT1,
      version: '7.5',
      flags: VTF_FLAGS.SRGB,
      frameCount: 1,
      generateMipmaps: true,
      estimatedBytes: 2 * 1024 * 1024,
      vmtShader: 'LightmappedGeneric',
      vmtPath: 'custom/prop_grande',
      vmtTranslucent: false,
      vmtAlphaTest: false,
      vmtPhong: true,
      vmtModel: true,
      vmtNoPortal: true,
      includeAnimatedProxy: false,
      alphaStats: opaqueStats,
      gameName: universal.shortName,
      recommendedVersion: universal.recommendedVersion,
      supportedVersions: universal.supportedVersions,
      maxRecommendedDim: universal.maxRecommendedDim,
      sprayLimitBytes: universal.sprayLimitBytes,
      supportsNoPortal: Boolean(universal.supportsNoPortal),
    });

    const ids = universalIssues.map((i) => i.id);
    expect(ids).toContain('dim-over-limit');
    expect(ids).toContain('phong-shader');
    expect(ids).toContain('model-shader');
    expect(ids).toContain('noportal-game');
    expect(ids).toContain('version-compat');

    const gmodClean = runVtfDiagnostics({
      fileName: 'prop_gmod',
      width: 2048,
      height: 2048,
      format: VtfImageFormat.DXT1,
      version: '7.4',
      flags: VTF_FLAGS.SRGB,
      frameCount: 1,
      generateMipmaps: true,
      estimatedBytes: 2 * 1024 * 1024,
      vmtShader: 'VertexLitGeneric',
      vmtPath: 'models/custom/prop_gmod',
      vmtTranslucent: false,
      vmtAlphaTest: false,
      vmtPhong: true,
      vmtModel: true,
      includeAnimatedProxy: false,
      alphaStats: opaqueStats,
      gameName: gmod.shortName,
      recommendedVersion: gmod.recommendedVersion,
      supportedVersions: gmod.supportedVersions,
      maxRecommendedDim: gmod.maxRecommendedDim,
      sprayLimitBytes: gmod.sprayLimitBytes,
      supportsNoPortal: Boolean(gmod.supportsNoPortal),
    });
    expect(gmodClean).toHaveLength(1);
    expect(gmodClean[0].severity).toBe('ok');

    const l4d2Clean = runVtfDiagnostics({
      fileName: 'parede_l4d2',
      width: 1024,
      height: 1024,
      format: VtfImageFormat.DXT1,
      version: '7.5',
      flags: VTF_FLAGS.SRGB,
      frameCount: 1,
      generateMipmaps: true,
      estimatedBytes: 700 * 1024,
      vmtShader: 'LightmappedGeneric',
      vmtPath: 'custom/parede_l4d2',
      vmtTranslucent: false,
      vmtAlphaTest: false,
      includeAnimatedProxy: false,
      alphaStats: opaqueStats,
      gameName: l4d2.shortName,
      recommendedVersion: l4d2.recommendedVersion,
      supportedVersions: l4d2.supportedVersions,
      maxRecommendedDim: l4d2.maxRecommendedDim,
      sprayLimitBytes: l4d2.sprayLimitBytes,
      supportsNoPortal: Boolean(l4d2.supportsNoPortal),
    });
    expect(l4d2Clean).toHaveLength(1);
    expect(l4d2Clean[0].severity).toBe('ok');
  });

  it('bleeds RGB into transparent pixels without modifying alpha or visible colors', () => {
    // 4x1 strip: [red opaque, transparent black, transparent black, transparent black]
    const strip = new Uint8ClampedArray([
      240, 20, 40, 255,
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
    const bled = bleedAlphaColors(strip, 4, 1, 2);
    // Visible pixel untouched
    expect(Array.from(bled.slice(0, 4))).toEqual([240, 20, 40, 255]);
    // Adjacent transparent pixels received RGB bleed while keeping alpha 0
    expect(Array.from(bled.slice(4, 8))).toEqual([240, 20, 40, 0]);
    expect(Array.from(bled.slice(8, 12))).toEqual([240, 20, 40, 0]);
    // 4th pixel wasn't reached in 2 passes
    expect(Array.from(bled.slice(12, 16))).toEqual([0, 0, 0, 0]);
  });

  it('renormalizes normal-map vectors to unit length after downsampling', () => {
    // Shrunk vector (192, 128, 192) -> (~+0.5, 0, +0.5), length ~0.707
    const unnorm = new Uint8ClampedArray([192, 128, 192, 200]);
    const norm = normalizeNormalMapRgba(unnorm);
    const nx = norm[0] / 127.5 - 1;
    const ny = norm[1] / 127.5 - 1;
    const nz = norm[2] / 127.5 - 1;
    expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1.0, 1);
    expect(norm[3]).toBe(200); // alpha channel preserved
  });

  it('preserves red/blue edges in PCA DXT1 and avoids transparent RGB pollution in DXT5', () => {
    // 16x16 pure red left half, pure blue right half
    const redBlue = new Uint8ClampedArray(16 * 16 * 4);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const i = (y * 16 + x) * 4;
        if (x % 4 < 2) {
          redBlue[i] = 255;
        } else {
          redBlue[i + 2] = 255;
        }
        redBlue[i + 3] = 255;
      }
    }
    const dxt1 = encodeVtf({
      width: 16,
      height: 16,
      format: VtfImageFormat.DXT1,
      flags: 0,
      frames: [{ rgba: redBlue }],
      generateMipmaps: false,
    });
    const decodedRb = decodeVtf(dxt1).mips[0].frames[0];
    const rbMetrics = computeImageQualityMetrics(redBlue, decodedRb);
    expect(rbMetrics.psnrDb).toBeGreaterThan(35);
    expect(rbMetrics.maxChannelError).toBeLessThan(16);

    // DXT5 block with bright yellow visible pixels and garbage black alpha=0 pixels
    const sprite = new Uint8ClampedArray(16 * 16 * 4);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const i = (y * 16 + x) * 4;
        if (x % 4 < 2) {
          sprite[i] = 250;
          sprite[i + 1] = 240;
          sprite[i + 2] = 40;
          sprite[i + 3] = 255;
        } else {
          sprite[i] = 0;
          sprite[i + 1] = 0;
          sprite[i + 2] = 0;
          sprite[i + 3] = 0;
        }
      }
    }
    const dxt5 = encodeVtf({
      width: 16,
      height: 16,
      format: VtfImageFormat.DXT5,
      flags: VTF_FLAGS.EIGHTBITALPHA,
      frames: [{ rgba: sprite }],
      generateMipmaps: false,
      bleedAlpha: true,
    });
    const decodedSprite = decodeVtf(dxt5).mips[0].frames[0];
    const spriteMetrics = computeImageQualityMetrics(sprite, decodedSprite);
    expect(spriteMetrics.psnrDb).toBeGreaterThan(35);
  });

  it('computes PSNR quality metrics, builds diff heatmaps, and strictly verifies VTF binaries', () => {
    const base = makeSolidGradientRgba(16, 16, 255);
    const exact = computeImageQualityMetrics(base, base);
    expect(exact.psnrDb).toBe(Infinity);
    expect(exact.rating).toBe('excellent');

    const altered = new Uint8ClampedArray(base);
    altered[0] = Math.min(255, altered[0] + 80);
    const diffMap = buildDiffHeatmapRgba(base, altered, 4);
    expect(diffMap.length).toBe(base.length);
    expect(diffMap[0]).toBeGreaterThan(100); // hotspot highlighted in red/yellow

    const validBytes = encodeVtf({
      version: '7.2',
      width: 16,
      height: 16,
      format: VtfImageFormat.RGBA8888,
      flags: VTF_FLAGS.SRGB,
      frames: [{ rgba: base }],
      generateMipmaps: true,
    });
    const okCheck = verifyVtfBinary(validBytes, { width: 16, height: 16, frames: 1, version: '7.2' });
    expect(okCheck.ok).toBe(true);
    expect(okCheck.errors).toEqual([]);

    const mismatchCheck = verifyVtfBinary(validBytes, { width: 32, height: 16, frames: 2, version: '7.4' });
    expect(mismatchCheck.ok).toBe(false);
    expect(mismatchCheck.errors.length).toBe(3);

    const truncated = validBytes.slice(0, validBytes.byteLength - 20);
    const truncCheck = verifyVtfBinary(truncated);
    expect(truncCheck.ok).toBe(false);
    expect(truncCheck.errors.some((e) => e.includes('truncado'))).toBe(true);

    const blankFrame = new Uint8ClampedArray(16 * 16 * 4); // all alpha 0
    const blankBytes = encodeVtf({
      version: '7.2',
      width: 16,
      height: 16,
      format: VtfImageFormat.RGBA8888,
      flags: VTF_FLAGS.EIGHTBITALPHA,
      frames: [{ rgba: blankFrame }],
      generateMipmaps: false,
    });
    const blankCheck = verifyVtfBinary(blankBytes, { rejectAllBlank: true });
    expect(blankCheck.ok).toBe(false);
    expect(blankCheck.errors.some((e) => e.includes('transparentes'))).toBe(true);
  });
});
