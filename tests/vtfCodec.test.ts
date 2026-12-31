import { describe, expect, it } from 'vitest';
import {
  computeAverageReflectivity,
  computeImageByteSize,
  computeMipmapCount,
  decodeVtf,
  encodeVtf,
  generateVmtContent,
  isPowerOfTwo,
  nearestPowerOfTwo,
  VTF_DEFAULT_SPRAY_FLAGS,
  VTF_FLAGS,
  VtfImageFormat,
} from '../src/lib/vtf/vtfCodec';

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
    expect(vmt).toContain('"$basetexture"\t"vgui/logos/spray"');
    expect(vmt).toContain('"$translucent"\t1');
    expect(vmt).toContain('"$nocull"\t1');
    expect(vmt).toContain('"$surfaceprop"\t"metal"');
  });
});
