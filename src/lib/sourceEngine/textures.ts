import * as THREE from 'three';

export interface ProceduralTextureSet {
  concreteWall: THREE.CanvasTexture;
  concreteWallBump: THREE.CanvasTexture;
  concreteWallNormal: THREE.CanvasTexture;
  concreteFloor: THREE.CanvasTexture;
  concreteFloorBump: THREE.CanvasTexture;
  concreteFloorNormal: THREE.CanvasTexture;
  citadelMetal: THREE.CanvasTexture;
  citadelMetalBump: THREE.CanvasTexture;
  citadelMetalNormal: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  crateWoodBump: THREE.CanvasTexture;
  crateWoodNormal: THREE.CanvasTexture;
  barrelRed: THREE.CanvasTexture;
  barrelRedBump: THREE.CanvasTexture;
  barrelRedNormal: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  containerBlue: THREE.CanvasTexture;
  containerBlueBump: THREE.CanvasTexture;
  containerBlueNormal: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  cobbleNormal: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  brushedMetalNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  scorchDecal: THREE.CanvasTexture;
  combineScreen: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  combineArmor: THREE.CanvasTexture;
  combineArmorNormal: THREE.CanvasTexture;
  headcrabSkin: THREE.CanvasTexture;
  headcrabNormal: THREE.CanvasTexture;
  combineBanner: THREE.CanvasTexture;
  bulletHole: THREE.CanvasTexture;
  buildingFacade: THREE.CanvasTexture;
  buildingFacadeEmissive: THREE.CanvasTexture;
  energyShield: THREE.CanvasTexture;
  diamondPlate: THREE.CanvasTexture;
  diamondPlateNormal: THREE.CanvasTexture;
  zombieCoat: THREE.CanvasTexture;
  zombieCoatNormal: THREE.CanvasTexture;
  weaponCarbon: THREE.CanvasTexture;
  weaponCarbonNormal: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function makeRand(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function addGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  alpha = 0.08,
  seedInit = 42,
  speckSize = 2
) {
  const rand = makeRand(seedInit);
  const count = Math.floor((w * h) / (speckSize * speckSize * 4.5));
  for (let i = 0; i < count; i++) {
    const x = Math.floor(rand() * w);
    const y = Math.floor(rand() * h);
    const v = rand() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${(rand() * alpha).toFixed(3)})`;
    ctx.fillRect(x, y, speckSize, speckSize);
  }
}

/**
 * Generates a linear tangent-space RGB normal map from a grayscale height canvas using Sobel gradients.
 */
function buildNormalFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const [outCanvas, outCtx] = makeCanvas(w, h);
  const dst = outCtx.createImageData(w, h);
  const d = dst.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const i = (y * w + x) * 4;
      d[i] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  outCtx.putImageData(dst, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  isData = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const SZ = 512;

  // 1. Concrete City 17 panels (Albedo + Bump + Normal)
  const [c1, x1] = makeCanvas(SZ, SZ);
  const [b1, bx1] = makeCanvas(SZ, SZ);
  x1.fillStyle = '#8b9094';
  x1.fillRect(0, 0, SZ, SZ);
  bx1.fillStyle = '#909090';
  bx1.fillRect(0, 0, SZ, SZ);
  const rand1 = makeRand(101);
  for (let py = 0; py < 2; py++) {
    for (let px = 0; px < 2; px++) {
      const shade = 132 + Math.floor(rand1() * 18);
      x1.fillStyle = `rgb(${shade},${shade + 3},${shade + 6})`;
      x1.fillRect(px * 256 + 6, py * 256 + 6, 244, 244);
      const bShade = 138 + Math.floor(rand1() * 24);
      bx1.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
      bx1.fillRect(px * 256 + 6, py * 256 + 6, 244, 244);
    }
  }
  x1.strokeStyle = '#4f5459';
  x1.lineWidth = 8;
  bx1.strokeStyle = '#202020';
  bx1.lineWidth = 10;
  for (const ctx of [x1, bx1]) {
    ctx.strokeRect(4, 4, SZ - 8, SZ - 8);
    ctx.beginPath();
    ctx.moveTo(0, SZ / 2);
    ctx.lineTo(SZ, SZ / 2);
    ctx.moveTo(SZ / 2, 0);
    ctx.lineTo(SZ / 2, SZ);
    ctx.stroke();
  }
  for (const px of [34, 222, 290, 478]) {
    for (const py of [34, 222, 290, 478]) {
      x1.fillStyle = '#3f444a';
      x1.beginPath();
      x1.arc(px, py, 5, 0, Math.PI * 2);
      x1.fill();
      x1.fillStyle = 'rgba(255,255,255,0.16)';
      x1.beginPath();
      x1.arc(px + 2, py + 2, 3, 0, Math.PI * 2);
      x1.fill();
      bx1.fillStyle = '#121212';
      bx1.beginPath();
      bx1.arc(px, py, 6, 0, Math.PI * 2);
      bx1.fill();
    }
  }
  for (let i = 0; i < 28; i++) {
    const sx = rand1() * SZ;
    const sw = 3 + rand1() * 12;
    const sh = 70 + rand1() * 180;
    const sg = x1.createLinearGradient(0, 0, 0, sh);
    sg.addColorStop(0, 'rgba(38,42,46,0.28)');
    sg.addColorStop(1, 'rgba(38,42,46,0)');
    x1.fillStyle = sg;
    x1.fillRect(sx, 0, sw, sh);
  }
  const g1 = x1.createLinearGradient(0, 340, 0, SZ);
  g1.addColorStop(0, 'rgba(28,32,36,0)');
  g1.addColorStop(1, 'rgba(26,30,32,0.42)');
  x1.fillStyle = g1;
  x1.fillRect(0, 340, SZ, SZ - 340);
  x1.strokeStyle = 'rgba(42,46,50,0.45)';
  x1.lineWidth = 1.5;
  bx1.strokeStyle = '#303030';
  bx1.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    let cx = rand1() * SZ;
    let cy = rand1() * SZ;
    x1.beginPath();
    bx1.beginPath();
    x1.moveTo(cx, cy);
    bx1.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand1() - 0.5) * 44;
      cy += rand1() * 32;
      x1.lineTo(cx, cy);
      bx1.lineTo(cx, cy);
    }
    x1.stroke();
    bx1.stroke();
  }
  addGrain(x1, SZ, SZ, 0.08, 102, 2);
  addGrain(bx1, SZ, SZ, 0.14, 103, 2);
  const concreteWall = finalizeTex(c1, 2, 1, maxAnisotropy);
  const concreteWallBump = finalizeTex(b1, 2, 1, maxAnisotropy, true);
  const concreteWallNormal = buildNormalFromHeight(b1, 2.2, 2, 1, maxAnisotropy);

  // 2. Concrete Plaza floor tiles (Albedo + Bump + Normal)
  const [c2, x2] = makeCanvas(SZ, SZ);
  const [b2, bx2] = makeCanvas(SZ, SZ);
  const rand2 = makeRand(202);
  x2.fillStyle = '#3b4046';
  x2.fillRect(0, 0, SZ, SZ);
  bx2.fillStyle = '#181818';
  bx2.fillRect(0, 0, SZ, SZ);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const shade = 104 + Math.floor(rand2() * 24);
      x2.fillStyle = `rgb(${shade},${shade + 3},${shade + 6})`;
      x2.fillRect(c * 128 + 4, r * 128 + 4, 120, 120);
      x2.strokeStyle = 'rgba(255,255,255,0.09)';
      x2.lineWidth = 3;
      x2.strokeRect(c * 128 + 6, r * 128 + 6, 116, 116);
      const bShade = 152 + Math.floor(rand2() * 28);
      bx2.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
      bx2.fillRect(c * 128 + 5, r * 128 + 5, 118, 118);
    }
  }
  for (let i = 0; i < 14; i++) {
    const rx = rand2() * SZ;
    const ry = rand2() * SZ;
    const rr = 28 + rand2() * 64;
    const rg = x2.createRadialGradient(rx, ry, 2, rx, ry, rr);
    rg.addColorStop(0, 'rgba(32,35,38,0.2)');
    rg.addColorStop(1, 'rgba(32,35,38,0)');
    x2.fillStyle = rg;
    x2.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
  }
  addGrain(x2, SZ, SZ, 0.09, 203, 2);
  addGrain(bx2, SZ, SZ, 0.16, 204, 2);
  const concreteFloor = finalizeTex(c2, 10, 10, maxAnisotropy);
  const concreteFloorBump = finalizeTex(b2, 10, 10, maxAnisotropy, true);
  const concreteFloorNormal = buildNormalFromHeight(b2, 2.0, 10, 10, maxAnisotropy);

  // 3. Citadel dark brushed steel (Albedo + Bump + Normal)
  const [c3, x3] = makeCanvas(SZ, SZ);
  const [b3, bx3] = makeCanvas(SZ, SZ);
  x3.fillStyle = '#1b2432';
  x3.fillRect(0, 0, SZ, SZ);
  bx3.fillStyle = '#707070';
  bx3.fillRect(0, 0, SZ, SZ);
  for (let y = 0; y < SZ; y += 64) {
    x3.fillStyle = y % 128 === 0 ? '#243245' : '#18212e';
    x3.fillRect(0, y + 2, SZ, 60);
    bx3.fillStyle = y % 128 === 0 ? '#d8d8d8' : '#9c9c9c';
    bx3.fillRect(0, y + 3, SZ, 58);
    x3.fillStyle = 'rgba(56,189,248,0.22)';
    x3.fillRect(0, y + 2, SZ, 3);
    x3.fillStyle = '#0d1420';
    x3.fillRect(0, y, SZ, 3);
    bx3.fillStyle = '#141414';
    bx3.fillRect(0, y, SZ, 4);
  }
  for (const vx of [118, 248, 378]) {
    x3.fillStyle = '#0f172a';
    x3.fillRect(vx, 0, 18, SZ);
    x3.fillStyle = 'rgba(148,163,184,0.16)';
    x3.fillRect(vx + 2, 0, 3, SZ);
    bx3.fillStyle = '#202020';
    bx3.fillRect(vx, 0, 18, SZ);
  }
  addGrain(x3, SZ, SZ, 0.06, 303, 2);
  addGrain(bx3, SZ, SZ, 0.1, 304, 2);
  const citadelMetal = finalizeTex(c3, 2, 5, maxAnisotropy);
  const citadelMetalBump = finalizeTex(b3, 2, 5, maxAnisotropy, true);
  const citadelMetalNormal = buildNormalFromHeight(b3, 2.8, 2, 5, maxAnisotropy);

  // 4. Asphalt (Albedo + Bump)
  const [c4, x4] = makeCanvas(SZ, SZ);
  const [b4, bx4] = makeCanvas(SZ, SZ);
  x4.fillStyle = '#31363c';
  x4.fillRect(0, 0, SZ, SZ);
  bx4.fillStyle = '#808080';
  bx4.fillRect(0, 0, SZ, SZ);
  const rand4 = makeRand(404);
  for (let i = 0; i < 16; i++) {
    const rx = rand4() * SZ;
    const ry = rand4() * SZ;
    const rr = 30 + rand4() * 80;
    const g = x4.createRadialGradient(rx, ry, 2, rx, ry, rr);
    g.addColorStop(0, 'rgba(20,22,25,0.28)');
    g.addColorStop(1, 'rgba(20,22,25,0)');
    x4.fillStyle = g;
    x4.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
  }
  addGrain(x4, SZ, SZ, 0.18, 405, 2);
  addGrain(bx4, SZ, SZ, 0.32, 406, 2);
  const asphalt = finalizeTex(c4, 12, 12, maxAnisotropy);
  const asphaltBump = finalizeTex(b4, 12, 12, maxAnisotropy, true);

  // 5. Wooden Supply Crate (Albedo + Bump + Normal)
  const [c5, x5] = makeCanvas(SZ, SZ);
  const [b5, bx5] = makeCanvas(SZ, SZ);
  const rand5 = makeRand(505);
  x5.fillStyle = '#8f6539';
  x5.fillRect(0, 0, SZ, SZ);
  bx5.fillStyle = '#7c7c7c';
  bx5.fillRect(0, 0, SZ, SZ);
  for (let y = 0; y < SZ; y += 64) {
    const v = Math.floor(rand5() * 18) - 9;
    x5.fillStyle = `rgb(${144 + v},${102 + Math.floor(v * 0.7)},${58 + Math.floor(v * 0.5)})`;
    x5.fillRect(0, y + 3, SZ, 58);
    bx5.fillStyle = `rgb(${135 + v},${135 + v},${135 + v})`;
    bx5.fillRect(0, y + 3, SZ, 58);
    for (let s = 0; s < 14; s++) {
      const sy = y + 6 + rand5() * 52;
      x5.fillStyle = rand5() > 0.5 ? 'rgba(65,38,14,0.12)' : 'rgba(255,220,165,0.08)';
      x5.fillRect(0, sy, SZ, 2);
    }
    x5.fillStyle = '#472d14';
    x5.fillRect(0, y, SZ, 4);
    bx5.fillStyle = '#181818';
    bx5.fillRect(0, y, SZ, 5);
  }
  x5.strokeStyle = '#624120';
  x5.lineWidth = 34;
  x5.strokeRect(17, 17, SZ - 34, SZ - 34);
  bx5.strokeStyle = '#e8e8e8';
  bx5.lineWidth = 36;
  bx5.strokeRect(18, 18, SZ - 36, SZ - 36);
  for (const pos of [26, 256, 486]) {
    for (const q of [26, 486]) {
      x5.fillStyle = '#2c2520';
      x5.beginPath();
      x5.arc(pos, q, 4, 0, Math.PI * 2);
      x5.fill();
      x5.beginPath();
      x5.arc(q, pos, 4, 0, Math.PI * 2);
      x5.fill();
    }
  }
  x5.fillStyle = 'rgba(30,20,10,0.38)';
  x5.font = 'bold 46px monospace';
  x5.fillText('HL-17', 180, 272);
  addGrain(x5, SZ, SZ, 0.08, 506, 2);
  const crateWood = finalizeTex(c5, 1, 1, maxAnisotropy);
  const crateWoodBump = finalizeTex(b5, 1, 1, maxAnisotropy, true);
  const crateWoodNormal = buildNormalFromHeight(b5, 2.4, 1, 1, maxAnisotropy);

  // 6. Explosive Red Barrel (Albedo + Bump + Normal)
  const [c6, x6] = makeCanvas(SZ, SZ);
  const [b6, bx6] = makeCanvas(SZ, SZ);
  const bg6 = x6.createLinearGradient(0, 0, 0, SZ);
  bg6.addColorStop(0, '#7f1d1d');
  bg6.addColorStop(0.18, '#dc2626');
  bg6.addColorStop(0.5, '#b91c1c');
  bg6.addColorStop(0.84, '#991b1b');
  bg6.addColorStop(1, '#581212');
  x6.fillStyle = bg6;
  x6.fillRect(0, 0, SZ, SZ);
  bx6.fillStyle = '#808080';
  bx6.fillRect(0, 0, SZ, SZ);
  x6.fillStyle = '#facc15';
  x6.fillRect(0, 208, SZ, 86);
  x6.fillStyle = '#18181b';
  for (let x = -40; x < SZ + 60; x += 64) {
    x6.beginPath();
    x6.moveTo(x, 208);
    x6.lineTo(x + 32, 208);
    x6.lineTo(x + 4, 294);
    x6.lineTo(x - 28, 294);
    x6.closePath();
    x6.fill();
  }
  x6.fillStyle = '#f8fafc';
  x6.fillRect(0, 198, SZ, 10);
  x6.fillRect(0, 294, SZ, 10);
  for (const ry of [136, 368]) {
    x6.fillStyle = 'rgba(0,0,0,0.42)';
    x6.fillRect(0, ry - 4, SZ, 18);
    x6.fillStyle = 'rgba(255,180,180,0.22)';
    x6.fillRect(0, ry - 10, SZ, 6);
    bx6.fillStyle = '#f4f4f4';
    bx6.fillRect(0, ry - 6, SZ, 16);
  }
  const rand6 = makeRand(606);
  for (let i = 0; i < 40; i++) {
    x6.fillStyle = rand6() > 0.45 ? 'rgba(210,210,215,0.2)' : 'rgba(55,20,10,0.28)';
    x6.fillRect(rand6() * SZ, rand6() * SZ, 4 + rand6() * 22, 2 + rand6() * 4);
  }
  addGrain(x6, SZ, SZ, 0.1, 607, 2);
  addGrain(bx6, SZ, SZ, 0.12, 608, 2);
  const barrelRed = finalizeTex(c6, 1, 1, maxAnisotropy);
  const barrelRedBump = finalizeTex(b6, 1, 1, maxAnisotropy, true);
  const barrelRedNormal = buildNormalFromHeight(b6, 2.2, 1, 1, maxAnisotropy);

  // 7. Hazard stripe
  const [c7, x7] = makeCanvas(512, 128);
  x7.fillStyle = '#eab308';
  x7.fillRect(0, 0, 512, 128);
  x7.fillStyle = '#18181b';
  for (let x = -128; x < 640; x += 96) {
    x7.beginPath();
    x7.moveTo(x, 0);
    x7.lineTo(x + 48, 0);
    x7.lineTo(x - 16, 128);
    x7.lineTo(x - 64, 128);
    x7.closePath();
    x7.fill();
  }
  addGrain(x7, 512, 128, 0.1, 707, 2);
  const hazardStripe = finalizeTex(c7, 4, 1, maxAnisotropy);

  // 8. Corrugated shipping container (Albedo + Bump + Normal)
  const [c8, x8] = makeCanvas(SZ, SZ);
  const [b8, bx8] = makeCanvas(SZ, SZ);
  x8.fillStyle = '#2c4863';
  x8.fillRect(0, 0, SZ, SZ);
  bx8.fillStyle = '#606060';
  bx8.fillRect(0, 0, SZ, SZ);
  for (let x = 0; x < SZ; x += 32) {
    x8.fillStyle = 'rgba(255,255,255,0.12)';
    x8.fillRect(x, 0, 12, SZ);
    x8.fillStyle = 'rgba(0,0,0,0.28)';
    x8.fillRect(x + 14, 0, 10, SZ);
    bx8.fillStyle = '#ececec';
    bx8.fillRect(x, 0, 14, SZ);
    bx8.fillStyle = '#222222';
    bx8.fillRect(x + 16, 0, 12, SZ);
  }
  x8.strokeStyle = '#1d3247';
  x8.lineWidth = 26;
  x8.strokeRect(13, 13, SZ - 26, SZ - 26);
  bx8.strokeStyle = '#f2f2f2';
  bx8.lineWidth = 26;
  bx8.strokeRect(13, 13, SZ - 26, SZ - 26);
  const rg8 = x8.createLinearGradient(0, SZ - 68, 0, SZ);
  rg8.addColorStop(0, 'rgba(110,48,22,0)');
  rg8.addColorStop(1, 'rgba(110,48,22,0.45)');
  x8.fillStyle = rg8;
  x8.fillRect(0, SZ - 68, SZ, 68);
  addGrain(x8, SZ, SZ, 0.08, 808, 2);
  const containerBlue = finalizeTex(c8, 1, 1, maxAnisotropy);
  const containerBlueBump = finalizeTex(b8, 1, 1, maxAnisotropy, true);
  const containerBlueNormal = buildNormalFromHeight(b8, 3.0, 1, 1, maxAnisotropy);

  // 9. Cobblestone (Albedo + Bump + Normal)
  const [c9, x9] = makeCanvas(SZ, SZ);
  const [b9, bx9] = makeCanvas(SZ, SZ);
  const rand9 = makeRand(909);
  x9.fillStyle = '#26292d';
  x9.fillRect(0, 0, SZ, SZ);
  bx9.fillStyle = '#181818';
  bx9.fillRect(0, 0, SZ, SZ);
  for (let r = 0; r < 8; r++) {
    const offset = (r % 2) * 32;
    for (let c = -1; c < 9; c++) {
      const shade = 82 + Math.floor(rand9() * 38);
      x9.fillStyle = `rgb(${shade},${shade - 2},${shade - 5})`;
      const px = c * 64 + offset + 4;
      const py = r * 64 + 4;
      x9.beginPath();
      x9.roundRect(px, py, 56, 56, 10);
      x9.fill();
      const bShade = 155 + Math.floor(rand9() * 65);
      bx9.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
      bx9.beginPath();
      bx9.roundRect(px, py, 56, 56, 10);
      bx9.fill();
    }
  }
  addGrain(x9, SZ, SZ, 0.1, 910, 2);
  const cobble = finalizeTex(c9, 10, 10, maxAnisotropy);
  const cobbleBump = finalizeTex(b9, 10, 10, maxAnisotropy, true);
  const cobbleNormal = buildNormalFromHeight(b9, 3.2, 10, 10, maxAnisotropy);

  // 10. Brushed Gunmetal (Albedo + Bump + Normal)
  const [c10, x10] = makeCanvas(256, 256);
  const [b10, bx10] = makeCanvas(256, 256);
  const rand10 = makeRand(1010);
  x10.fillStyle = '#3b434d';
  x10.fillRect(0, 0, 256, 256);
  bx10.fillStyle = '#808080';
  bx10.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const a = rand10() * 0.14;
    const tone = rand10() > 0.5 ? 255 : 0;
    x10.fillStyle = `rgba(${tone},${tone},${tone},${a.toFixed(3)})`;
    x10.fillRect(0, y, 256, 1);
    const bv = 108 + Math.floor(rand10() * 40);
    bx10.fillStyle = `rgb(${bv},${bv},${bv})`;
    bx10.fillRect(0, y, 256, 1);
  }
  const brushedMetal = finalizeTex(c10, 2, 2, maxAnisotropy);
  const brushedMetalBump = finalizeTex(b10, 2, 2, maxAnisotropy, true);
  const brushedMetalNormal = buildNormalFromHeight(b10, 1.5, 2, 2, maxAnisotropy);

  // 11. Soft radial contact shadow decal
  const [c11, x11] = makeCanvas(128, 128);
  const sg11 = x11.createRadialGradient(64, 64, 6, 64, 64, 62);
  sg11.addColorStop(0, 'rgba(0,0,0,0.72)');
  sg11.addColorStop(0.5, 'rgba(0,0,0,0.34)');
  sg11.addColorStop(1, 'rgba(0,0,0,0)');
  x11.fillStyle = sg11;
  x11.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(c11);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  // 12. Explosion scorch crater decal
  const [c12, x12] = makeCanvas(256, 256);
  const sg12 = x12.createRadialGradient(128, 128, 8, 128, 128, 120);
  sg12.addColorStop(0, 'rgba(8,8,10,0.92)');
  sg12.addColorStop(0.45, 'rgba(20,18,16,0.68)');
  sg12.addColorStop(0.75, 'rgba(40,30,22,0.28)');
  sg12.addColorStop(1, 'rgba(0,0,0,0)');
  x12.fillStyle = sg12;
  x12.fillRect(0, 0, 256, 256);
  const scorchDecal = new THREE.CanvasTexture(c12);
  scorchDecal.colorSpace = THREE.SRGBColorSpace;
  scorchDecal.needsUpdate = true;

  // 13. Combine propaganda / scanner terminal monitor screen
  const [c13, x13] = makeCanvas(256, 160);
  x13.fillStyle = '#061a26';
  x13.fillRect(0, 0, 256, 160);
  x13.strokeStyle = '#38bdf8';
  x13.lineWidth = 4;
  x13.strokeRect(6, 6, 244, 148);
  x13.fillStyle = 'rgba(56,189,248,0.16)';
  for (let y = 12; y < 150; y += 8) x13.fillRect(10, y, 236, 2);
  x13.fillStyle = '#7dd3fc';
  x13.font = 'bold 20px monospace';
  x13.fillText('COMBINE OVERWATCH', 24, 48);
  x13.fillStyle = '#38bdf8';
  x13.font = '14px monospace';
  x13.fillText('SETOR 17 // ATIVO', 24, 78);
  x13.fillStyle = '#f59e0b';
  x13.fillText('ALERTA DE CONTENCAO', 24, 108);
  x13.fillRect(24, 122, 168, 12);
  const combineScreen = new THREE.CanvasTexture(c13);
  combineScreen.colorSpace = THREE.SRGBColorSpace;
  combineScreen.needsUpdate = true;

  // 14. Wet rain-puddle roughness map for plazas & asphalt (dark = glossy wet puddle, bright = matte concrete)
  const [c14, x14] = makeCanvas(512, 512);
  x14.fillStyle = '#cfcfcf';
  x14.fillRect(0, 0, 512, 512);
  const rand14 = makeRand(914);
  for (let i = 0; i < 24; i++) {
    const px = rand14() * 512;
    const py = rand14() * 512;
    const pr = 28 + rand14() * 76;
    const pg = x14.createRadialGradient(px, py, pr * 0.18, px, py, pr);
    pg.addColorStop(0, 'rgba(22,22,22,0.92)');
    pg.addColorStop(0.55, 'rgba(60,60,60,0.65)');
    pg.addColorStop(1, 'rgba(207,207,207,0)');
    x14.fillStyle = pg;
    x14.beginPath();
    x14.ellipse(px, py, pr, pr * (0.55 + rand14() * 0.45), rand14() * Math.PI, 0, Math.PI * 2);
    x14.fill();
  }
  addGrain(x14, 512, 512, 0.08, 915, 2);
  const floorRoughness = finalizeTex(c14, 14, 14, maxAnisotropy, true);

  // 15. Combine tactical hex-weave armor albedo + normal map
  const [c15, x15] = makeCanvas(256, 256);
  const [b15, bx15] = makeCanvas(256, 256);
  x15.fillStyle = '#d4dde6';
  x15.fillRect(0, 0, 256, 256);
  bx15.fillStyle = '#909090';
  bx15.fillRect(0, 0, 256, 256);
  const hexR = 12;
  for (let row = 0; row < 24; row++) {
    for (let col = 0; col < 16; col++) {
      const cx = col * hexR * 1.75 + (row % 2 ? hexR * 0.88 : 0);
      const cy = row * hexR * 1.5;
      x15.strokeStyle = 'rgba(24,36,48,0.22)';
      x15.lineWidth = 1.4;
      bx15.strokeStyle = '#383838';
      bx15.lineWidth = 2;
      for (const target of [x15, bx15]) {
        target.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const hx = cx + Math.cos(a) * (hexR * 0.88);
          const hy = cy + Math.sin(a) * (hexR * 0.88);
          if (k === 0) target.moveTo(hx, hy);
          else target.lineTo(hx, hy);
        }
        target.closePath();
        target.stroke();
      }
    }
  }
  // Panel seam lines & subtle stencil wear
  x15.strokeStyle = 'rgba(15,23,32,0.55)';
  x15.lineWidth = 3;
  x15.strokeRect(18, 18, 220, 220);
  x15.beginPath();
  x15.moveTo(18, 128);
  x15.lineTo(238, 128);
  x15.stroke();
  bx15.strokeStyle = '#202020';
  bx15.lineWidth = 4;
  bx15.strokeRect(18, 18, 220, 220);
  addGrain(x15, 256, 256, 0.09, 1515, 2);
  const combineArmor = finalizeTex(c15, 2, 2, maxAnisotropy);
  const combineArmorNormal = buildNormalFromHeight(b15, 2.2, 2, 2, maxAnisotropy);

  // 16. Headcrab organic mottled skin albedo + normal map
  const [c16, x16] = makeCanvas(256, 256);
  const [b16, bx16] = makeCanvas(256, 256);
  const hg = x16.createLinearGradient(0, 0, 0, 256);
  hg.addColorStop(0, '#c99b72');
  hg.addColorStop(0.55, '#b67858');
  hg.addColorStop(1, '#78342b');
  x16.fillStyle = hg;
  x16.fillRect(0, 0, 256, 256);
  bx16.fillStyle = '#808080';
  bx16.fillRect(0, 0, 256, 256);
  const rand16 = makeRand(1616);
  for (let i = 0; i < 140; i++) {
    const px = rand16() * 256;
    const py = rand16() * 256;
    const r = 3 + rand16() * 14;
    x16.fillStyle =
      rand16() > 0.5
        ? `rgba(110,44,32,${(0.08 + rand16() * 0.16).toFixed(3)})`
        : `rgba(225,190,155,${(0.06 + rand16() * 0.12).toFixed(3)})`;
    x16.beginPath();
    x16.ellipse(px, py, r, r * 0.7, rand16() * Math.PI, 0, Math.PI * 2);
    x16.fill();
    const bv = rand16() > 0.5 ? 168 : 66;
    bx16.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bx16.beginPath();
    bx16.arc(px, py, r * 0.65, 0, Math.PI * 2);
    bx16.fill();
  }
  addGrain(x16, 256, 256, 0.08, 1617, 2);
  const headcrabSkin = finalizeTex(c16, 1, 1, maxAnisotropy);
  const headcrabNormal = buildNormalFromHeight(b16, 2.4, 1, 1, maxAnisotropy);

  // 17. Tall Combine Overwatch vertical propaganda banner
  const [c17, x17] = makeCanvas(192, 512);
  const bg17 = x17.createLinearGradient(0, 0, 0, 512);
  bg17.addColorStop(0, '#0f2940');
  bg17.addColorStop(0.5, '#193b57');
  bg17.addColorStop(1, '#091826');
  x17.fillStyle = bg17;
  x17.fillRect(0, 0, 192, 512);
  x17.strokeStyle = '#7dd3fc';
  x17.lineWidth = 6;
  x17.strokeRect(10, 10, 172, 492);
  // Stylized angular Combine chevron emblem
  x17.strokeStyle = '#e0f2fe';
  x17.lineWidth = 10;
  x17.beginPath();
  x17.moveTo(46, 150);
  x17.lineTo(96, 86);
  x17.lineTo(146, 150);
  x17.lineTo(146, 224);
  x17.lineTo(96, 276);
  x17.lineTo(46, 224);
  x17.closePath();
  x17.stroke();
  x17.fillStyle = '#38bdf8';
  x17.beginPath();
  x17.arc(96, 178, 22, 0, Math.PI * 2);
  x17.fill();
  x17.fillStyle = '#e0f2fe';
  x17.font = 'bold 28px monospace';
  x17.fillText('C-17', 58, 345);
  x17.fillStyle = '#7dd3fc';
  x17.font = 'bold 18px monospace';
  x17.fillText('UNIAO CIVIL', 34, 385);
  x17.fillStyle = '#f59e0b';
  x17.fillRect(28, 420, 136, 10);
  addGrain(x17, 192, 512, 0.12, 1717, 2);
  const combineBanner = new THREE.CanvasTexture(c17);
  combineBanner.colorSpace = THREE.SRGBColorSpace;
  combineBanner.needsUpdate = true;

  // 18. Bullet impact hole decal
  const [c18, x18] = makeCanvas(128, 128);
  const bg18 = x18.createRadialGradient(64, 64, 3, 64, 64, 48);
  bg18.addColorStop(0, 'rgba(5,5,7,0.95)');
  bg18.addColorStop(0.28, 'rgba(32,30,28,0.8)');
  bg18.addColorStop(0.65, 'rgba(62,58,54,0.28)');
  bg18.addColorStop(1, 'rgba(0,0,0,0)');
  x18.fillStyle = bg18;
  x18.fillRect(0, 0, 128, 128);
  x18.strokeStyle = 'rgba(15,15,18,0.75)';
  x18.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.25;
    x18.beginPath();
    x18.moveTo(64 + Math.cos(a) * 8, 64 + Math.sin(a) * 8);
    x18.lineTo(64 + Math.cos(a) * 34, 64 + Math.sin(a) * 34);
    x18.stroke();
  }
  const bulletHole = new THREE.CanvasTexture(c18);
  bulletHole.colorSpace = THREE.SRGBColorSpace;
  bulletHole.needsUpdate = true;

  // 19. Brutalist City 17 apartment facade + lit window emissive mask
  const [c19, x19] = makeCanvas(256, 512);
  const [e19, ex19] = makeCanvas(256, 512);
  x19.fillStyle = '#4e555c';
  x19.fillRect(0, 0, 256, 512);
  ex19.fillStyle = '#000000';
  ex19.fillRect(0, 0, 256, 512);
  const rand19 = makeRand(1919);
  for (let row = 0; row < 10; row++) {
    const wy = 16 + row * 48;
    // Concrete floor ledge
    x19.fillStyle = '#3b4147';
    x19.fillRect(0, wy - 7, 256, 6);
    for (let col = 0; col < 5; col++) {
      const wx = 14 + col * 48;
      x19.fillStyle = '#1d2228';
      x19.fillRect(wx, wy, 32, 34);
      x19.strokeStyle = '#68717a';
      x19.lineWidth = 2;
      x19.strokeRect(wx, wy, 32, 34);
      // Random lit apartments (warm sodium yellow or cool CRT cyan)
      const litRoll = rand19();
      if (litRoll > 0.68) {
        const colHex = litRoll > 0.88 ? '#7dd3fc' : '#f5c06b';
        x19.fillStyle = colHex;
        x19.fillRect(wx + 3, wy + 3, 26, 28);
        ex19.fillStyle = colHex;
        ex19.fillRect(wx + 3, wy + 3, 26, 28);
      }
      // Subtle window mullion crossbars
      x19.fillStyle = '#2c333b';
      x19.fillRect(wx + 15, wy, 2, 34);
      x19.fillRect(wx, wy + 16, 32, 2);
      ex19.fillStyle = '#000000';
      ex19.fillRect(wx + 15, wy, 2, 34);
      ex19.fillRect(wx, wy + 16, 32, 2);
    }
  }
  addGrain(x19, 256, 512, 0.14, 1920, 2);
  const buildingFacade = finalizeTex(c19, 1, 1, maxAnisotropy);
  const buildingFacadeEmissive = finalizeTex(e19, 1, 1, maxAnisotropy);

  // 20. Combine translucent hexagonal energy barrier gate texture
  const [c20, x20] = makeCanvas(256, 256);
  x20.fillStyle = 'rgba(14,165,233,0.16)';
  x20.fillRect(0, 0, 256, 256);
  x20.strokeStyle = 'rgba(125,211,252,0.88)';
  x20.lineWidth = 2.4;
  const r20 = 18;
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 10; col++) {
      const cx = col * r20 * 1.75 + (row % 2 ? r20 * 0.88 : 0);
      const cy = row * r20 * 1.5;
      x20.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const hx = cx + Math.cos(a) * (r20 * 0.88);
        const hy = cy + Math.sin(a) * (r20 * 0.88);
        if (k === 0) x20.moveTo(hx, hy);
        else x20.lineTo(hx, hy);
      }
      x20.closePath();
      x20.stroke();
    }
  }
  const energyShield = finalizeTex(c20, 2, 1.5, maxAnisotropy);

  // 21. Industrial diamond-plate steel grating (Albedo + Normal)
  const [c21, x21] = makeCanvas(256, 256);
  const [b21, bx21] = makeCanvas(256, 256);
  x21.fillStyle = '#38414a';
  x21.fillRect(0, 0, 256, 256);
  bx21.fillStyle = '#606060';
  bx21.fillRect(0, 0, 256, 256);
  const dpStep = 32;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cx = col * dpStep + dpStep / 2;
      const cy = row * dpStep + dpStep / 2;
      const angle = (row + col) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4;
      for (const [ctx, colHex] of [
        [x21, '#687684'],
        [bx21, '#f0f0f0'],
      ] as const) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.fillStyle = colHex;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  // Grating seam lines
  x21.strokeStyle = '#1f262c';
  x21.lineWidth = 4;
  x21.strokeRect(2, 2, 252, 252);
  addGrain(x21, 256, 256, 0.1, 2121, 2);
  const diamondPlate = finalizeTex(c21, 4, 2, maxAnisotropy);
  const diamondPlateNormal = buildNormalFromHeight(b21, 3.2, 4, 2, maxAnisotropy);

  // 22. Tattered bloody citizen coat fabric for Headcrab Zombie (Albedo + Normal)
  const [c22, x22] = makeCanvas(256, 256);
  const [b22, bx22] = makeCanvas(256, 256);
  x22.fillStyle = '#3a4650';
  x22.fillRect(0, 0, 256, 256);
  bx22.fillStyle = '#808080';
  bx22.fillRect(0, 0, 256, 256);
  // Subtle fabric weave
  for (let y = 0; y < 256; y += 4) {
    x22.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    x22.fillRect(0, y, 256, 2);
    bx22.fillStyle = y % 8 === 0 ? '#969696' : '#6c6c6c';
    bx22.fillRect(0, y, 256, 2);
  }
  // Vertical grime & tattered tears
  const rand22 = makeRand(2222);
  for (let i = 0; i < 42; i++) {
    const px = rand22() * 256;
    const py = rand22() * 256;
    const r = 6 + rand22() * 26;
    const g = x22.createRadialGradient(px, py, 2, px, py, r);
    if (rand22() > 0.42) {
      g.addColorStop(0, 'rgba(98,18,18,0.82)');
      g.addColorStop(0.55, 'rgba(68,14,14,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      g.addColorStop(0, 'rgba(18,22,26,0.65)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    }
    x22.fillStyle = g;
    x22.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // Coat seam lines
  x22.strokeStyle = 'rgba(18,24,28,0.75)';
  x22.lineWidth = 3;
  x22.beginPath();
  x22.moveTo(128, 0);
  x22.lineTo(128, 256);
  x22.stroke();
  bx22.strokeStyle = '#303030';
  bx22.lineWidth = 4;
  bx22.beginPath();
  bx22.moveTo(128, 0);
  bx22.lineTo(128, 256);
  bx22.stroke();
  addGrain(x22, 256, 256, 0.14, 2223, 2);
  const zombieCoat = finalizeTex(c22, 1, 1, maxAnisotropy);
  const zombieCoatNormal = buildNormalFromHeight(b22, 2.6, 1, 1, maxAnisotropy);

  // 23. Knurled tactical carbon-fiber grip pattern (Albedo + Normal)
  const [c23, x23] = makeCanvas(128, 128);
  const [b23, bx23] = makeCanvas(128, 128);
  x23.fillStyle = '#181c22';
  x23.fillRect(0, 0, 128, 128);
  bx23.fillStyle = '#404040';
  bx23.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      x23.fillStyle = (x + y) % 16 === 0 ? '#2b323b' : '#12151a';
      x23.beginPath();
      x23.moveTo(x + 4, y + 1);
      x23.lineTo(x + 7, y + 4);
      x23.lineTo(x + 4, y + 7);
      x23.lineTo(x + 1, y + 4);
      x23.closePath();
      x23.fill();
      bx23.fillStyle = '#dadada';
      bx23.beginPath();
      bx23.moveTo(x + 4, y + 1);
      bx23.lineTo(x + 7, y + 4);
      bx23.lineTo(x + 4, y + 7);
      bx23.lineTo(x + 1, y + 4);
      bx23.closePath();
      bx23.fill();
    }
  }
  const weaponCarbon = finalizeTex(c23, 3, 3, maxAnisotropy);
  const weaponCarbonNormal = buildNormalFromHeight(b23, 2.8, 3, 3, maxAnisotropy);

  const all = [
    concreteWall,
    concreteWallBump,
    concreteWallNormal,
    concreteFloor,
    concreteFloorBump,
    concreteFloorNormal,
    citadelMetal,
    citadelMetalBump,
    citadelMetalNormal,
    asphalt,
    asphaltBump,
    crateWood,
    crateWoodBump,
    crateWoodNormal,
    barrelRed,
    barrelRedBump,
    barrelRedNormal,
    hazardStripe,
    containerBlue,
    containerBlueBump,
    containerBlueNormal,
    cobble,
    cobbleBump,
    cobbleNormal,
    brushedMetal,
    brushedMetalBump,
    brushedMetalNormal,
    contactShadow,
    scorchDecal,
    combineScreen,
    floorRoughness,
    combineArmor,
    combineArmorNormal,
    headcrabSkin,
    headcrabNormal,
    combineBanner,
    bulletHole,
    buildingFacade,
    buildingFacadeEmissive,
    energyShield,
    diamondPlate,
    diamondPlateNormal,
    zombieCoat,
    zombieCoatNormal,
    weaponCarbon,
    weaponCarbonNormal,
  ];

  return {
    concreteWall,
    concreteWallBump,
    concreteWallNormal,
    concreteFloor,
    concreteFloorBump,
    concreteFloorNormal,
    citadelMetal,
    citadelMetalBump,
    citadelMetalNormal,
    asphalt,
    asphaltBump,
    crateWood,
    crateWoodBump,
    crateWoodNormal,
    barrelRed,
    barrelRedBump,
    barrelRedNormal,
    hazardStripe,
    containerBlue,
    containerBlueBump,
    containerBlueNormal,
    cobble,
    cobbleBump,
    cobbleNormal,
    brushedMetal,
    brushedMetalBump,
    brushedMetalNormal,
    contactShadow,
    scorchDecal,
    combineScreen,
    floorRoughness,
    combineArmor,
    combineArmorNormal,
    headcrabSkin,
    headcrabNormal,
    combineBanner,
    bulletHole,
    buildingFacade,
    buildingFacadeEmissive,
    energyShield,
    diamondPlate,
    diamondPlateNormal,
    zombieCoat,
    zombieCoatNormal,
    weaponCarbon,
    weaponCarbonNormal,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
