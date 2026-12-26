import * as THREE from 'three';

export interface ProceduralTextureSet {
  concreteWall: THREE.CanvasTexture;
  concreteFloor: THREE.CanvasTexture;
  citadelMetal: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  barrelRed: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  containerBlue: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function addGrain(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.08, seedInit = 42) {
  let seed = seedInit;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < (w * h) / 6; i++) {
    const x = Math.floor(rand() * w);
    const y = Math.floor(rand() * h);
    const v = rand() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${rand() * alpha})`;
    ctx.fillRect(x, y, 2, 2);
  }
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  anisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Concrete City 17 panels
  const [c1, x1] = makeCanvas(256, 256);
  x1.fillStyle = '#8b8f91';
  x1.fillRect(0, 0, 256, 256);
  x1.strokeStyle = '#5c6165';
  x1.lineWidth = 4;
  x1.strokeRect(2, 2, 252, 252);
  x1.strokeRect(2, 128, 252, 126);
  x1.strokeRect(128, 2, 126, 252);
  // Subtle grime gradient at bottom
  const g1 = x1.createLinearGradient(0, 180, 0, 256);
  g1.addColorStop(0, 'rgba(30,34,36,0)');
  g1.addColorStop(1, 'rgba(30,34,36,0.34)');
  x1.fillStyle = g1;
  x1.fillRect(0, 180, 256, 76);
  // Rivets / panel holes
  x1.fillStyle = '#474c50';
  for (const px of [16, 112, 144, 240]) {
    for (const py of [16, 112, 144, 240]) {
      x1.fillRect(px, py, 3, 3);
    }
  }
  addGrain(x1, 256, 256, 0.09, 101);
  const concreteWall = finalizeTex(c1, 2, 1, maxAnisotropy);

  // 2. Concrete Plaza floor tiles
  const [c2, x2] = makeCanvas(256, 256);
  x2.fillStyle = '#6f7477';
  x2.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const shade = 104 + ((r * 7 + c * 13) % 18);
      x2.fillStyle = `rgb(${shade},${shade + 3},${shade + 5})`;
      x2.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
    }
  }
  x2.strokeStyle = '#43484c';
  x2.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    x2.beginPath();
    x2.moveTo(i, 0);
    x2.lineTo(i, 256);
    x2.stroke();
    x2.beginPath();
    x2.moveTo(0, i);
    x2.lineTo(256, i);
    x2.stroke();
  }
  addGrain(x2, 256, 256, 0.1, 202);
  const concreteFloor = finalizeTex(c2, 10, 10, maxAnisotropy);

  // 3. Citadel dark brushed steel
  const [c3, x3] = makeCanvas(256, 256);
  x3.fillStyle = '#1f2937';
  x3.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    x3.fillStyle = y % 64 === 0 ? '#273446' : '#1b2431';
    x3.fillRect(0, y, 256, 30);
    x3.fillStyle = '#38bdf8';
    x3.globalAlpha = 0.08;
    x3.fillRect(0, y, 256, 2);
    x3.globalAlpha = 1;
  }
  x3.fillStyle = '#0f172a';
  x3.fillRect(120, 0, 16, 256);
  addGrain(x3, 256, 256, 0.06, 303);
  const citadelMetal = finalizeTex(c3, 2, 6, maxAnisotropy);

  // 4. Asphalt
  const [c4, x4] = makeCanvas(256, 256);
  x4.fillStyle = '#34383d';
  x4.fillRect(0, 0, 256, 256);
  addGrain(x4, 256, 256, 0.16, 404);
  const asphalt = finalizeTex(c4, 12, 12, maxAnisotropy);

  // 5. Wooden Supply Crate (HL2 iconic X brace)
  const [c5, x5] = makeCanvas(256, 256);
  x5.fillStyle = '#9c7244';
  x5.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    x5.fillStyle = y % 64 === 0 ? 'rgba(60,38,16,0.12)' : 'rgba(255,220,170,0.08)';
    x5.fillRect(0, y, 256, 30);
    x5.fillStyle = '#5c3f21';
    x5.fillRect(0, y, 256, 2);
  }
  x5.strokeStyle = '#6f4c28';
  x5.lineWidth = 22;
  x5.strokeRect(11, 11, 234, 234);
  x5.beginPath();
  x5.moveTo(22, 22);
  x5.lineTo(234, 234);
  x5.moveTo(234, 22);
  x5.lineTo(22, 234);
  x5.stroke();
  addGrain(x5, 256, 256, 0.08, 505);
  const crateWood = finalizeTex(c5, 1, 1, maxAnisotropy);

  // 6. Explosive Red Barrel
  const [c6, x6] = makeCanvas(256, 256);
  x6.fillStyle = '#991b1b';
  x6.fillRect(0, 0, 256, 256);
  x6.fillStyle = '#dc2626';
  x6.fillRect(0, 40, 256, 176);
  // White/yellow warning band
  x6.fillStyle = '#fbbf24';
  x6.fillRect(0, 108, 256, 40);
  x6.fillStyle = '#1c1917';
  for (let x = -20; x < 280; x += 36) {
    x6.beginPath();
    x6.moveTo(x, 108);
    x6.lineTo(x + 18, 108);
    x6.lineTo(x + 4, 148);
    x6.lineTo(x - 14, 148);
    x6.closePath();
    x6.fill();
  }
  // Ribs
  x6.fillStyle = 'rgba(0,0,0,0.35)';
  x6.fillRect(0, 62, 256, 8);
  x6.fillRect(0, 186, 256, 8);
  addGrain(x6, 256, 256, 0.1, 606);
  const barrelRed = finalizeTex(c6, 1, 1, maxAnisotropy);

  // 7. Hazard stripe
  const [c7, x7] = makeCanvas(256, 64);
  x7.fillStyle = '#eab308';
  x7.fillRect(0, 0, 256, 64);
  x7.fillStyle = '#18181b';
  for (let x = -64; x < 320; x += 48) {
    x7.beginPath();
    x7.moveTo(x, 0);
    x7.lineTo(x + 24, 0);
    x7.lineTo(x - 8, 64);
    x7.lineTo(x - 32, 64);
    x7.closePath();
    x7.fill();
  }
  const hazardStripe = finalizeTex(c7, 4, 1, maxAnisotropy);

  // 8. Industrial shipping container
  const [c8, x8] = makeCanvas(256, 256);
  x8.fillStyle = '#334e68';
  x8.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 24) {
    x8.fillStyle = 'rgba(255,255,255,0.09)';
    x8.fillRect(x, 0, 8, 256);
    x8.fillStyle = 'rgba(0,0,0,0.22)';
    x8.fillRect(x + 10, 0, 6, 256);
  }
  x8.strokeStyle = '#243b53';
  x8.lineWidth = 14;
  x8.strokeRect(7, 7, 242, 242);
  addGrain(x8, 256, 256, 0.08, 808);
  const containerBlue = finalizeTex(c8, 1, 1, maxAnisotropy);

  // 9. Cobblestone
  const [c9, x9] = makeCanvas(256, 256);
  x9.fillStyle = '#474c52';
  x9.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const offset = (r % 2) * 16;
    for (let c = -1; c < 9; c++) {
      const shade = 92 + ((r * 11 + c * 17) & 31);
      x9.fillStyle = `rgb(${shade},${shade - 2},${shade - 5})`;
      x9.fillRect(c * 32 + offset + 2, r * 32 + 2, 28, 28);
    }
  }
  addGrain(x9, 256, 256, 0.1, 909);
  const cobble = finalizeTex(c9, 10, 10, maxAnisotropy);

  const all = [
    concreteWall,
    concreteFloor,
    citadelMetal,
    asphalt,
    crateWood,
    barrelRed,
    hazardStripe,
    containerBlue,
    cobble,
  ];

  return {
    concreteWall,
    concreteFloor,
    citadelMetal,
    asphalt,
    crateWood,
    barrelRed,
    hazardStripe,
    containerBlue,
    cobble,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
