import * as THREE from 'three';
import { type InventorMaterialDef, type InventorMaterialId } from './types';

export const INVENTOR_MATERIALS: Record<InventorMaterialId, InventorMaterialDef> = {
  steel_1020: {
    id: 'steel_1020',
    name: 'Aço Carbono AISI 1020',
    shortName: 'Aço 1020',
    color: '#9aa4b2',
    metalness: 0.86,
    roughness: 0.34,
    densityGCm3: 7.87,
    yieldMPa: 350,
    thermalWmk: 51.9,
    costPerKgBRL: 14,
    brushed: true,
  },
  stainless_304: {
    id: 'stainless_304',
    name: 'Aço Inox AISI 304',
    shortName: 'Inox 304',
    color: '#cfd6de',
    metalness: 0.94,
    roughness: 0.2,
    densityGCm3: 8.0,
    yieldMPa: 215,
    thermalWmk: 16.2,
    costPerKgBRL: 38,
    brushed: true,
  },
  aluminum_6061: {
    id: 'aluminum_6061',
    name: 'Alumínio 6061-T6',
    shortName: 'Al 6061',
    color: '#d8e0e8',
    metalness: 0.82,
    roughness: 0.28,
    densityGCm3: 2.7,
    yieldMPa: 276,
    thermalWmk: 167,
    costPerKgBRL: 42,
    brushed: true,
  },
  brass_c360: {
    id: 'brass_c360',
    name: 'Latão Usinado C360',
    shortName: 'Latão C360',
    color: '#d4ab4e',
    metalness: 0.9,
    roughness: 0.24,
    densityGCm3: 8.5,
    yieldMPa: 310,
    thermalWmk: 115,
    costPerKgBRL: 72,
    brushed: true,
  },
  bronze_sae660: {
    id: 'bronze_sae660',
    name: 'Bronze Mancal SAE 660',
    shortName: 'Bronze 660',
    color: '#b87333',
    metalness: 0.89,
    roughness: 0.29,
    densityGCm3: 8.85,
    yieldMPa: 145,
    thermalWmk: 59,
    costPerKgBRL: 96,
    brushed: true,
  },
  copper: {
    id: 'copper',
    name: 'Cobre Eletrolítico C110',
    shortName: 'Cobre',
    color: '#d27c53',
    metalness: 0.92,
    roughness: 0.23,
    densityGCm3: 8.96,
    yieldMPa: 220,
    thermalWmk: 391,
    costPerKgBRL: 88,
    brushed: true,
  },
  titanium_gr5: {
    id: 'titanium_gr5',
    name: 'Titânio Grau 5 (Ti-6Al-4V)',
    shortName: 'Ti-6Al-4V',
    color: '#8e969e',
    metalness: 0.88,
    roughness: 0.3,
    densityGCm3: 4.43,
    yieldMPa: 880,
    thermalWmk: 6.7,
    costPerKgBRL: 320,
    brushed: true,
  },
  cast_iron: {
    id: 'cast_iron',
    name: 'Ferro Fundido Cinzento',
    shortName: 'Ferro Fund.',
    color: '#4c535c',
    metalness: 0.62,
    roughness: 0.68,
    densityGCm3: 7.2,
    yieldMPa: 240,
    thermalWmk: 46,
    costPerKgBRL: 11,
    brushed: false,
  },
  abs_polymer: {
    id: 'abs_polymer',
    name: 'Polímero ABS Industrial',
    shortName: 'ABS',
    color: '#e07a24',
    metalness: 0.04,
    roughness: 0.42,
    densityGCm3: 1.04,
    yieldMPa: 42,
    thermalWmk: 0.2,
    costPerKgBRL: 26,
    brushed: false,
  },
  nylon_pa12: {
    id: 'nylon_pa12',
    name: 'Nylon PA12 (Engrenagens / 3D)',
    shortName: 'Nylon PA12',
    color: '#e5e0cf',
    metalness: 0.02,
    roughness: 0.56,
    densityGCm3: 1.01,
    yieldMPa: 48,
    thermalWmk: 0.25,
    costPerKgBRL: 64,
    brushed: false,
  },
  pom_delrin: {
    id: 'pom_delrin',
    name: 'Poliacetal / Delrin (POM)',
    shortName: 'Delrin POM',
    color: '#f1efe9',
    metalness: 0.03,
    roughness: 0.32,
    densityGCm3: 1.41,
    yieldMPa: 65,
    thermalWmk: 0.31,
    costPerKgBRL: 58,
    brushed: false,
  },
  ptfe_teflon: {
    id: 'ptfe_teflon',
    name: 'PTFE / Teflon (Baixo Atrito)',
    shortName: 'PTFE',
    color: '#f5f7fa',
    metalness: 0.0,
    roughness: 0.28,
    densityGCm3: 2.16,
    yieldMPa: 23,
    thermalWmk: 0.25,
    costPerKgBRL: 165,
    brushed: false,
  },
  rubber_nbr: {
    id: 'rubber_nbr',
    name: 'Borracha Nitrílica NBR 70',
    shortName: 'NBR 70',
    color: '#1f2328',
    metalness: 0.0,
    roughness: 0.88,
    densityGCm3: 1.22,
    yieldMPa: 18,
    thermalWmk: 0.16,
    costPerKgBRL: 44,
    brushed: false,
  },
  carbon_fiber: {
    id: 'carbon_fiber',
    name: 'Compósito Fibra de Carbono',
    shortName: 'Carbono',
    color: '#252a32',
    metalness: 0.18,
    roughness: 0.36,
    densityGCm3: 1.6,
    yieldMPa: 600,
    thermalWmk: 24,
    costPerKgBRL: 240,
    brushed: false,
  },
};

export const INVENTOR_MATERIAL_LIST: ReadonlyArray<InventorMaterialDef> = Object.values(INVENTOR_MATERIALS);

let cachedBrushedTex: THREE.CanvasTexture | null = null;
let cachedCastBumpTex: THREE.CanvasTexture | null = null;

/** Generate a zero-dependency procedural brushed-metal bump map */
export function getBrushedMetalBumpTexture(): THREE.CanvasTexture {
  if (cachedBrushedTex) return cachedBrushedTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 1) {
      const shade = 112 + Math.floor(Math.sin(y * 1.9) * 14 + ((y * 37) % 19));
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedBrushedTex = tex;
  return tex;
}

/** Generate a zero-dependency micro-grain bump map for cast iron / polymers */
export function getCastGrainBumpTexture(): THREE.CanvasTexture {
  if (cachedCastBumpTex) return cachedCastBumpTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const px = i / 4;
      const v = 108 + ((Math.imul(px + 17, 2654435761) >>> 24) & 31);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  cachedCastBumpTex = tex;
  return tex;
}

export function createPartStandardMaterial(
  matId: InventorMaterialId,
  colorOverride?: string,
  opts?: { wireframe?: boolean; xray?: boolean; selected?: boolean; clippingPlanes?: THREE.Plane[] }
): THREE.MeshStandardMaterial {
  const def = INVENTOR_MATERIALS[matId] ?? INVENTOR_MATERIALS.steel_1020;
  const baseColor = new THREE.Color(colorOverride || def.color);
  const isXray = Boolean(opts?.xray);

  const mat = new THREE.MeshStandardMaterial({
    color: baseColor,
    metalness: isXray ? 0.1 : def.metalness,
    roughness: isXray ? 0.45 : def.roughness,
    wireframe: Boolean(opts?.wireframe),
    transparent: isXray,
    opacity: isXray ? 0.28 : 1,
    depthWrite: !isXray,
    clippingPlanes: opts?.clippingPlanes ?? [],
    clipShadows: true,
    side: THREE.DoubleSide,
  });

  if (typeof document !== 'undefined' && !opts?.wireframe && !isXray) {
    mat.bumpMap = def.brushed ? getBrushedMetalBumpTexture() : getCastGrainBumpTexture();
    mat.bumpScale = def.brushed ? 0.18 : 0.45;
  }

  if (opts?.selected) {
    mat.emissive = new THREE.Color('#0ea5e9');
    mat.emissiveIntensity = 0.22;
  }

  return mat;
}
