import * as THREE from 'three';
import {
  buildBarrelMesh,
  buildCityScanner,
  buildCombineApc,
  buildCombineBanner,
  buildCombineGunship,
  buildCombineMonitor,
  buildCrateMesh,
  buildEnergyGate,
  buildJerseyBarrier,
  buildPickupMesh,
  buildSandbagWall,
  buildStreetLamp,
  buildStrider,
  buildWreckedCar,
} from './models';
import type { ProceduralTextureSet } from './textures';
import type { SourceMapId } from './types';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface PhysicsProp {
  id: string;
  kind: 'crate' | 'barrel';
  label: string;
  mesh: THREE.Object3D;
  radius: number;
  halfH: number;
  vel: THREE.Vector3;
  mass: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  held: boolean;
  pendingExplodeAt?: number;
}

export interface WorldPickup {
  id: string;
  kind: 'medkit' | 'battery' | 'ammo';
  mesh: THREE.Group;
  baseY: number;
  active: boolean;
  respawnAt: number;
}

export interface AlarmBeacon {
  light: THREE.PointLight;
  mesh: THREE.Mesh;
  phase: number;
}

export interface BuiltMap {
  root: THREE.Group;
  colliders: ColliderBox[];
  props: PhysicsProp[];
  pickups: WorldPickup[];
  alarmBeacons: AlarmBeacon[];
  scanners: THREE.Group[];
  striders: THREE.Group[];
  gunships: Array<{
    group: THREE.Group;
    rotor: THREE.Group;
    orbitRadius: number;
    orbitHeight: number;
    speed: number;
    phase: number;
  }>;
  searchlights: THREE.Mesh[];
  citadelRings: THREE.Mesh[];
  steamPoints?: THREE.Points;
  rainPoints?: THREE.Points;
  skyUniforms: { uTime: { value: number } };
  playerSpawn: THREE.Vector3;
  enemySpawns: THREE.Vector3[];
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  halfExtent: number;
}

function buildSkyDome(
  zenithHex: number,
  horizonHex: number,
  bottomHex: number,
  cloudHex: number,
  sunHex: number,
  sunDir: THREE.Vector3,
  cloudOpacity: number
): { mesh: THREE.Mesh; uTime: { value: number } } {
  const uTime = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(zenithHex) },
      horizonColor: { value: new THREE.Color(horizonHex) },
      bottomColor: { value: new THREE.Color(bottomHex) },
      cloudColor: { value: new THREE.Color(cloudHex) },
      sunColor: { value: new THREE.Color(sunHex) },
      sunDir: { value: sunDir.clone().normalize() },
      cloudOpacity: { value: cloudOpacity },
      uTime,
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform vec3 cloudColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      uniform float cloudOpacity;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          v += amp * noise(p);
          p *= 2.03;
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(h, 0.55))
          : mix(horizonColor, bottomColor, pow(-h, 0.45));

        // Sun/Moon halo & disc
        float sDot = max(dot(dir, sunDir), 0.0);
        col += sunColor * pow(sDot, 12.0) * 0.28;
        col += sunColor * smoothstep(0.9965, 0.9985, sDot) * 1.15;

        // Procedural drifting FBM cloud layer
        if (h > 0.03) {
          vec2 uv = dir.xz / (h + 0.24) * 1.45 + vec2(uTime * 0.012, uTime * 0.007);
          float c = fbm(uv);
          float cloudMask = smoothstep(0.46, 0.78, c) * smoothstep(0.03, 0.24, h);
          col = mix(col, cloudColor, cloudMask * cloudOpacity);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(new THREE.SphereGeometry(200, 28, 18), mat), uTime };
}

function buildAmbientDust(halfExtent: number, colorHex: number, count = 140): THREE.Points {
  const positions = new Float32Array(count * 3);
  let seed = 777;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rand() * 2 - 1) * halfExtent;
    positions[i * 3 + 1] = 0.6 + rand() * 14;
    positions[i * 3 + 2] = (rand() * 2 - 1) * halfExtent;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: colorHex,
    size: 0.14,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

function addStaticBox(
  root: THREE.Group,
  colliders: ColliderBox[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  registerCollider = true
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  root.add(m);
  if (registerCollider) {
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: y,
      maxY: y + h,
      minZ: z - d / 2,
      maxZ: z + d / 2,
    });
  }
  return m;
}

function addIndustrialPipeRun(
  root: THREE.Group,
  points: THREE.Vector3[],
  radius: number,
  pipeMat: THREE.Material,
  flangeMat: THREE.Material
) {
  const curve = new THREE.CatmullRomCurve3(points);
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 10, false), pipeMat);
  pipe.castShadow = true;
  pipe.receiveShadow = true;
  root.add(pipe);
  for (let i = 1; i < points.length - 1; i++) {
    const flange = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.25, radius * 0.22, 8, 14), flangeMat);
    flange.position.copy(points[i]);
    const tangent = curve.getTangent(i / (points.length - 1));
    flange.lookAt(points[i].clone().add(tangent));
    root.add(flange);
  }
}

function addProp(
  root: THREE.Group,
  props: PhysicsProp[],
  tex: ProceduralTextureSet,
  kind: 'crate' | 'barrel',
  x: number,
  y: number,
  z: number,
  idx: number
) {
  if (kind === 'barrel') {
    const mesh = buildBarrelMesh(tex);
    mesh.position.set(x, y, z);
    root.add(mesh);
    props.push({
      id: `barrel-${idx}`,
      kind: 'barrel',
      label: 'Barril Explosivo',
      mesh,
      radius: 0.44,
      halfH: 0.56,
      vel: new THREE.Vector3(),
      mass: 2.2,
      hp: 30,
      maxHp: 30,
      alive: true,
      held: false,
    });
  } else {
    const mesh = buildCrateMesh(tex, 1.04);
    mesh.position.set(x, y + 0.52, z);
    root.add(mesh);
    props.push({
      id: `crate-${idx}`,
      kind: 'crate',
      label: 'Caixa de Madeira',
      mesh,
      radius: 0.56,
      halfH: 0.52,
      vel: new THREE.Vector3(),
      mass: 1.5,
      hp: 65,
      maxHp: 65,
      alive: true,
      held: false,
    });
  }
}

function addPickup(
  root: THREE.Group,
  pickups: WorldPickup[],
  kind: 'medkit' | 'battery' | 'ammo',
  x: number,
  y: number,
  z: number,
  idx: number
) {
  const mesh = buildPickupMesh(kind);
  mesh.position.set(x, y + 0.6, z);
  root.add(mesh);
  pickups.push({
    id: `pk-${idx}`,
    kind,
    mesh,
    baseY: y + 0.6,
    active: true,
    respawnAt: 0,
  });
}

function addStepRamp(
  root: THREE.Group,
  colliders: ColliderBox[],
  x: number,
  zStart: number,
  zDir: number,
  width: number,
  totalHeight: number,
  steps: number,
  stepDepth: number,
  mat: THREE.Material
) {
  for (let i = 0; i < steps; i++) {
    const h = ((i + 1) / steps) * totalHeight;
    const z = zStart + zDir * (i * stepDepth + stepDepth / 2);
    addStaticBox(root, colliders, width, h, stepDepth, x, 0, z, mat);
  }
}

function addCatenaryCable(
  root: THREE.Group,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  sag: number,
  mat: THREE.Material
) {
  const mid = p1.clone().lerp(p2, 0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.042, 6, false), mat);
  root.add(mesh);
}

function buildRainLayer(halfExtent: number, count = 420): THREE.Points {
  const positions = new Float32Array(count * 3);
  let seed = 2048;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rand() * 2 - 1) * halfExtent;
    positions[i * 3 + 1] = rand() * 22;
    positions[i * 3 + 2] = (rand() * 2 - 1) * halfExtent;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xcbe3f8,
    size: 0.16,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

function addRubbleField(root: THREE.Group, halfExtent: number, count = 64): void {
  const geo = new THREE.DodecahedronGeometry(0.18, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x6b727a,
    roughness: 0.94,
    metalness: 0.06,
  });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let seed = 31337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const rx = (rand() * 2 - 1) * (halfExtent - 3);
    const rz = (rand() * 2 - 1) * (halfExtent - 3);
    const sx = 0.7 + rand() * 1.1;
    const sy = 0.35 + rand() * 0.5;
    const sz = 0.7 + rand() * 1.1;
    dummy.position.set(rx, sy * 0.1, rz);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI, rand() * 0.5);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    const shade = 0.42 + rand() * 0.25;
    c.setRGB(shade, shade, shade + 0.02);
    inst.setColorAt(i, c);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  inst.receiveShadow = true;
  root.add(inst);
}

function buildSteamLayer(centers: THREE.Vector3[], count = 90): THREE.Points {
  const positions = new Float32Array(count * 3);
  let seed = 4242;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const ctr = centers[i % centers.length];
    positions[i * 3] = ctr.x + (rand() - 0.5) * 3.0;
    positions[i * 3 + 1] = ctr.y + rand() * 5.2;
    positions[i * 3 + 2] = ctr.z + (rand() - 0.5) * 3.0;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xd9e4ec,
    size: 0.75,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

export function buildSourceMap(mapId: SourceMapId, tex: ProceduralTextureSet): BuiltMap {
  const root = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const props: PhysicsProp[] = [];
  const pickups: WorldPickup[] = [];
  const alarmBeacons: AlarmBeacon[] = [];
  const scanners: THREE.Group[] = [];
  const striders: THREE.Group[] = [];
  const gunships: BuiltMap['gunships'] = [];
  const searchlights: THREE.Mesh[] = [];
  const citadelRings: THREE.Mesh[] = [];
  let steamPoints: THREE.Points | undefined;
  let rainPoints: THREE.Points | undefined;
  const halfExtent = 34;

  const wallMat = new THREE.MeshStandardMaterial({
    map: tex.concreteWall,
    normalMap: tex.concreteWallNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.88,
    metalness: 0.06,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map:
      mapId === 'canal_sector'
        ? tex.asphalt
        : mapId === 'arena_dm'
        ? tex.cobble
        : tex.concreteFloor,
    normalMap:
      mapId === 'canal_sector'
        ? tex.concreteFloorNormal
        : mapId === 'arena_dm'
        ? tex.cobbleNormal
        : tex.concreteFloorNormal,
    normalScale:
      mapId === 'arena_dm' ? new THREE.Vector2(1.05, 1.05) : new THREE.Vector2(0.65, 0.65),
    bumpMap: mapId === 'canal_sector' ? tex.asphaltBump : undefined,
    bumpScale: 0.04,
    roughnessMap: tex.floorRoughness,
    roughness: 0.94,
    metalness: 0.16,
    envMapIntensity: 1.35,
  });
  const citadelMat = new THREE.MeshPhysicalMaterial({
    map: tex.citadelMetal,
    normalMap: tex.citadelMetalNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.24,
    metalness: 0.88,
    clearcoat: 0.44,
    envMapIntensity: 1.25,
  });
  const containerMat = new THREE.MeshStandardMaterial({
    map: tex.containerBlue,
    normalMap: tex.containerBlueNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.5,
    metalness: 0.65,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: tex.hazardStripe,
    roughness: 0.72,
    metalness: 0.16,
  });
  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x26313c,
    normalMap: tex.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.34,
    metalness: 0.85,
    envMapIntensity: 1.2,
  });
  const gratingMat = new THREE.MeshStandardMaterial({
    map: tex.diamondPlate,
    normalMap: tex.diamondPlateNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.42,
    metalness: 0.78,
    envMapIntensity: 1.2,
  });
  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0x52606d,
    normalMap: tex.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.38,
    metalness: 0.82,
  });
  const buildingMat = new THREE.MeshStandardMaterial({
    map: tex.buildingFacade,
    emissiveMap: tex.buildingFacadeEmissive,
    emissive: 0xffffff,
    emissiveIntensity: 0.9,
    roughness: 0.9,
    metalness: 0.08,
  });

  // Seamless wide ground plane fading cleanly into distance fog
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), floorMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  const wallH = mapId === 'c17_plaza' ? 4.6 : 5.2;
  addStaticBox(root, colliders, halfExtent * 2, wallH, 1.2, 0, 0, -halfExtent, wallMat);
  addStaticBox(root, colliders, halfExtent * 2, wallH, 1.2, 0, 0, halfExtent, wallMat);
  addStaticBox(root, colliders, 1.2, wallH, halfExtent * 2, -halfExtent, 0, 0, wallMat);
  addStaticBox(root, colliders, 1.2, wallH, halfExtent * 2, halfExtent, 0, 0, wallMat);
  addStaticBox(root, colliders, halfExtent * 2 + 0.4, 0.3, 1.6, 0, wallH, -halfExtent, darkSteel, false);
  addStaticBox(root, colliders, halfExtent * 2 + 0.4, 0.3, 1.6, 0, wallH, halfExtent, darkSteel, false);
  addStaticBox(root, colliders, 1.6, 0.3, halfExtent * 2 + 0.4, -halfExtent, wallH, 0, darkSteel, false);
  addStaticBox(root, colliders, 1.6, 0.3, halfExtent * 2 + 0.4, halfExtent, wallH, 0, darkSteel, false);

  for (let p = -24; p <= 24; p += 12) {
    addStaticBox(root, colliders, 1.4, wallH, 1.8, p, 0, -halfExtent + 0.4, darkSteel, false);
    addStaticBox(root, colliders, 1.4, wallH, 1.8, p, 0, halfExtent - 0.4, darkSteel, false);
    addStaticBox(root, colliders, 1.8, wallH, 1.4, -halfExtent + 0.4, 0, p, darkSteel, false);
    addStaticBox(root, colliders, 1.8, wallH, 1.4, halfExtent - 0.4, 0, p, darkSteel, false);
  }

  addRubbleField(root, halfExtent, 72);

  let propIdx = 0;
  let pkIdx = 0;

  // 1. Cidade 17 — Praça da Cidadela
  if (mapId === 'c17_plaza') {
    const sky = buildSkyDome(
      0x41607c,
      0xadc0cf,
      0x5c646c,
      0xe4ecf2,
      0xfff0cc,
      new THREE.Vector3(0.45, 0.52, -0.7),
      0.56
    );
    root.add(sky.mesh);
    root.add(buildAmbientDust(halfExtent - 2, 0xe2e8f0, 120));

    // Towering sculpted Combine Citadel with glowing cyan ribs
    const spireBase = new THREE.Mesh(new THREE.BoxGeometry(16, 134, 14), citadelMat);
    spireBase.position.set(0, 67, -80);
    const spireCore = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 138, 15.2),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 2.6 })
    );
    spireCore.position.set(0, 69, -80);
    const spireWingL = new THREE.Mesh(new THREE.BoxGeometry(6, 98, 8), citadelMat);
    spireWingL.position.set(-13, 49, -76);
    const spireWingR = spireWingL.clone();
    spireWingR.position.x = 13;
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 1.8, 22, 12),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x0ea5e9, emissiveIntensity: 4.0 })
    );
    beacon.position.set(0, 142, -80);
    root.add(spireBase, spireCore, spireWingL, spireWingR, beacon);

    // Pulsing cyan Combine Citadel energy rings
    for (const ry of [38, 66, 94]) {
      const cRing = new THREE.Mesh(
        new THREE.TorusGeometry(12.2, 0.65, 8, 28),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      cRing.rotation.x = Math.PI / 2;
      cRing.position.set(0, ry, -80);
      root.add(cRing);
      citadelRings.push(cRing);
    }
    // Sweeping dramatic anti-air searchlight beams rising behind City 17 skyline
    for (const sx of [-28, 28]) {
      const slGeo = new THREE.ConeGeometry(8.5, 95, 16, 1, true);
      slGeo.translate(0, 47.5, 0);
      const sl = new THREE.Mesh(
        slGeo,
        new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.055,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      sl.position.set(sx, 0, -68);
      sl.rotation.z = sx < 0 ? -0.24 : 0.24;
      root.add(sl);
      searchlights.push(sl);
    }

    for (const [bx, bz, bh, bw] of [
      [-48, -56, 30, 18],
      [48, -56, 36, 20],
      [-58, -14, 24, 16],
      [58, -8, 28, 18],
      [-46, 52, 22, 22],
      [48, 52, 26, 16],
    ]) {
      addStaticBox(root, colliders, bw, bh, 14, bx, 0, bz, buildingMat, false);
    }

    // Towering Combine Strider stalking in the City 17 mist beside the Citadel
    const strider = buildStrider(tex);
    strider.position.set(27, 0, -56);
    strider.rotation.y = -0.35;
    root.add(strider);
    striders.push(strider);

    // Shimmering cyan Combine forcefield barrier gates flanking the north plaza
    for (const gx of [-22, 22]) {
      const gate = buildEnergyGate(tex, 7.6, 4.2);
      gate.position.set(gx, 0, -33.0);
      root.add(gate);
    }

    // Central plaza monument plinth + Combine Overwatch monitor wall
    addStaticBox(root, colliders, 6.4, 1.1, 6.4, 0, 0, -4, wallMat);
    addStaticBox(root, colliders, 2.2, 5.4, 2.2, 0, 1.1, -4, citadelMat);
    const plinthRing = new THREE.Mesh(
      new THREE.BoxGeometry(2.45, 0.25, 2.45),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.8 })
    );
    plinthRing.position.set(0, 6.2, -4);
    root.add(plinthRing);
    const monCenter = buildCombineMonitor(tex, 3.8, 2.2);
    monCenter.position.set(0, 3.2, -33.2);
    root.add(monCenter);
    const monSide = buildCombineMonitor(tex, 2.8, 1.7);
    monSide.position.set(-18, 2.5, -11.6);
    root.add(monSide);
    const monSideR = monSide.clone();
    monSideR.position.x = 18;
    root.add(monSideR);

    // Sculpted extruded Jersey Barriers (with matching Colliders)
    for (const jx of [-11, 11]) {
      const barrier = buildJerseyBarrier(tex, 5.5);
      barrier.position.set(jx, 0, 6);
      root.add(barrier);
      colliders.push({
        minX: jx - 2.75,
        maxX: jx + 2.75,
        minY: 0,
        maxY: 1.73,
        minZ: 6 - 0.5,
        maxZ: 6 + 0.5,
      });
    }

    // Iconic Combine APC armored vehicle parked as cover
    const apc = buildCombineApc(tex);
    apc.position.set(-11, 0, -1);
    apc.rotation.y = 0.22;
    root.add(apc);
    colliders.push({
      minX: -12.6,
      maxX: -9.4,
      minY: 0,
      maxY: 2.45,
      minZ: -3.8,
      maxZ: 1.8,
    });

    addStaticBox(root, colliders, 8, 3.6, 4.5, -18, 0, -14, wallMat);
    addStaticBox(root, colliders, 8, 3.6, 4.5, 18, 0, -14, wallMat);
    addStaticBox(root, colliders, 4, 2.4, 8, -22, 0, 12, containerMat);
    addStaticBox(root, colliders, 4, 2.4, 8, 22, 0, 14, containerMat);

    for (const [lx, lz] of [
      [-14, -18],
      [14, -18],
      [-14, 18],
      [14, 18],
    ]) {
      const lamp = buildStreetLamp(false, tex);
      lamp.position.set(lx, 0, lz);
      root.add(lamp);
    }

    // Hanging City 17 Combine Overwatch propaganda banners & catenary power wires
    for (const bx of [-12, 12]) {
      const banner = buildCombineBanner(tex, 2.2, 5.4);
      banner.position.set(bx, 3.0, -33.2);
      root.add(banner);
    }
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x11161d, roughness: 0.7, metalness: 0.5 });
    addCatenaryCable(root, new THREE.Vector3(-33, 5.0, -18), new THREE.Vector3(-14, 6.2, -18), 1.4, cableMat);
    addCatenaryCable(root, new THREE.Vector3(14, 6.2, -18), new THREE.Vector3(33, 5.0, -18), 1.4, cableMat);
    addCatenaryCable(root, new THREE.Vector3(-14, 6.2, -18), new THREE.Vector3(14, 6.2, -18), 2.1, cableMat);

    // Ambient patrolling Combine City Scanner drone + circling Synth Gunship
    const scanner = buildCityScanner(tex);
    scanner.position.set(0, 12.5, -8);
    root.add(scanner);
    scanners.push(scanner);

    const gs1 = buildCombineGunship(tex);
    gs1.group.position.set(22, 21, -22);
    root.add(gs1.group);
    gunships.push({ group: gs1.group, rotor: gs1.rotor, orbitRadius: 34, orbitHeight: 22, speed: 0.22, phase: 0 });

    // Abandoned civilian sedan wreck & sandbag emplacement for environmental storytelling
    const car1 = buildWreckedCar(tex, 0x5c4a38);
    car1.position.set(12, 0, -2);
    car1.rotation.y = -0.45;
    root.add(car1);
    colliders.push({
      minX: 10.6,
      maxX: 13.4,
      minY: 0,
      maxY: 1.5,
      minZ: -4.2,
      maxZ: 0.2,
    });
    const sb1 = buildSandbagWall(tex, 5, 3);
    sb1.position.set(0, 0, 16);
    root.add(sb1);
    colliders.push({
      minX: -1.7,
      maxX: 1.7,
      minY: 0,
      maxY: 0.85,
      minZ: 15.75,
      maxZ: 16.25,
    });

    for (const [px, pz, k] of [
      [-4, 8, 'crate'],
      [-2.7, 8.2, 'crate'],
      [4.2, 6, 'barrel'],
      [-11, -10, 'barrel'],
      [11, -10, 'barrel'],
      [0, -12, 'crate'],
      [-18, 4, 'barrel'],
      [18, 4, 'crate'],
      [8, -20, 'barrel'],
      [-8, -20, 'crate'],
    ] as Array<[number, number, 'crate' | 'barrel']>) {
      addProp(root, props, tex, k, px, 0, pz, propIdx++);
    }

    addPickup(root, pickups, 'medkit', -15, 0, 20, pkIdx++);
    addPickup(root, pickups, 'battery', 15, 0, 20, pkIdx++);
    addPickup(root, pickups, 'ammo', 0, 0, 12, pkIdx++);
    addPickup(root, pickups, 'medkit', -24, 0, -24, pkIdx++);
    addPickup(root, pickups, 'ammo', 24, 0, -24, pkIdx++);

    return {
      root,
      colliders,
      props,
      pickups,
      alarmBeacons,
      scanners,
      striders,
      gunships,
      searchlights,
      citadelRings,
      skyUniforms: { uTime: sky.uTime },
      playerSpawn: new THREE.Vector3(0, 1.72, 24),
      enemySpawns: [
        new THREE.Vector3(-16, 0, -22),
        new THREE.Vector3(16, 0, -22),
        new THREE.Vector3(0, 0, -26),
        new THREE.Vector3(-24, 0, -2),
        new THREE.Vector3(24, 0, -2),
        new THREE.Vector3(10, 0, -16),
      ],
      skyColor: 0x9aaec0,
      fogColor: 0xa2b4c2,
      fogDensity: 0.0108,
      keyColor: 0xfff0d4,
      keyIntensity: 1.78,
      hemiSky: 0xc2d6e6,
      hemiGround: 0x5c5b55,
      hemiIntensity: 0.88,
      halfExtent,
    };
  }

  // 2. Canal Industrial — Rota 17
  if (mapId === 'canal_sector') {
    const sky = buildSkyDome(
      0x344a59,
      0x90a3ad,
      0x3b4045,
      0xc9d6de,
      0xffe4bc,
      new THREE.Vector3(-0.55, 0.44, -0.7),
      0.62
    );
    root.add(sky.mesh);
    root.add(buildAmbientDust(halfExtent - 2, 0xd1d5db, 110));

    addStaticBox(root, colliders, 7.5, 2.8, 3.0, -14, 0, -8, containerMat);
    addStaticBox(root, colliders, 7.5, 2.8, 3.0, 14, 0, -8, containerMat);
    addStaticBox(root, colliders, 3.0, 2.8, 8.0, -14, 0, 10, containerMat);
    addStaticBox(root, colliders, 3.0, 2.8, 8.0, 14, 0, 10, containerMat);
    addStaticBox(root, colliders, 12, 0.5, 4.5, 0, 2.2, -14, gratingMat);
    addStaticBox(root, colliders, 1.4, 2.2, 4.5, -5.5, 0, -14, darkSteel);
    addStaticBox(root, colliders, 1.4, 2.2, 4.5, 5.5, 0, -14, darkSteel);
    addStaticBox(root, colliders, 12, 0.14, 0.14, 0, 3.55, -16.1, hazardMat, false);
    addStaticBox(root, colliders, 3.8, 0.14, 0.14, -4.1, 3.55, -11.9, hazardMat, false);
    addStaticBox(root, colliders, 3.8, 0.14, 0.14, 4.1, 3.55, -11.9, hazardMat, false);
    addStepRamp(root, colliders, 0, -11.75, 1, 3.4, 2.2, 5, 0.85, hazardMat);
    addStepRamp(root, colliders, 0, -16.25, -1, 3.4, 2.2, 5, 0.85, hazardMat);

    addStaticBox(root, colliders, halfExtent * 1.8, 0.28, 1.2, 0, 0, -1, hazardMat);

    // Combine APC near the canal crossing
    const apc = buildCombineApc(tex);
    apc.position.set(16, 0, 2);
    apc.rotation.y = -0.35;
    root.add(apc);
    colliders.push({
      minX: 14.2,
      maxX: 17.8,
      minY: 0,
      maxY: 2.45,
      minZ: -0.9,
      maxZ: 4.9,
    });

    // Overhead industrial flanged pipe runs along perimeter walls
    addIndustrialPipeRun(
      root,
      [
        new THREE.Vector3(-33, 3.8, -28),
        new THREE.Vector3(-22, 3.8, -28),
        new THREE.Vector3(-22, 3.8, -33),
      ],
      0.34,
      pipeMat,
      darkSteel
    );
    addIndustrialPipeRun(
      root,
      [
        new THREE.Vector3(33, 3.8, -26),
        new THREE.Vector3(22, 3.8, -26),
        new THREE.Vector3(22, 4.2, -16),
      ],
      0.34,
      pipeMat,
      darkSteel
    );

    const canalMon = buildCombineMonitor(tex, 3.2, 1.9);
    canalMon.position.set(0, 3.3, -33.2);
    root.add(canalMon);

    for (const sx of [-28, -16, 18, 28]) {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 26, 20), citadelMat);
      silo.position.set(sx, 13, -52);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(4.8, 3.2, 20), darkSteel);
      cap.position.set(sx, 27.6, -52);
      root.add(silo, cap);
    }

    for (const [lx, lz] of [
      [-10, -22],
      [10, -22],
      [-22, 12],
      [22, 12],
    ]) {
      const lamp = buildStreetLamp(false, tex);
      lamp.position.set(lx, 0, lz);
      root.add(lamp);
    }

    for (const [px, pz, k] of [
      [-6, 4, 'barrel'],
      [6, 4, 'barrel'],
      [-4, -4, 'crate'],
      [4, -4, 'crate'],
      [0, -9, 'barrel'],
      [-20, -18, 'barrel'],
      [20, -18, 'crate'],
      [0, 12, 'crate'],
    ] as Array<[number, number, 'crate' | 'barrel']>) {
      addProp(root, props, tex, k, px, 0, pz, propIdx++);
    }

    addPickup(root, pickups, 'ammo', -8, 0, 18, pkIdx++);
    addPickup(root, pickups, 'battery', 8, 0, 18, pkIdx++);
    addPickup(root, pickups, 'medkit', 0, 2.7, -14, pkIdx++);
    addPickup(root, pickups, 'ammo', 22, 0, 0, pkIdx++);

    // Moody rain streaks + patrolling City Scanner + overhead cables
    rainPoints = buildRainLayer(halfExtent, 420);
    root.add(rainPoints);
    const canalScanner = buildCityScanner(tex);
    canalScanner.position.set(-8, 12, -10);
    root.add(canalScanner);
    scanners.push(canalScanner);
    const cableMatC = new THREE.MeshStandardMaterial({ color: 0x11161d, roughness: 0.7, metalness: 0.5 });
    addCatenaryCable(root, new THREE.Vector3(-33, 5.2, -8), new THREE.Vector3(33, 5.2, -8), 2.8, cableMatC);
    const bCanal = buildCombineBanner(tex, 2.1, 5.0);
    bCanal.position.set(-12, 3.0, -33.2);
    root.add(bCanal);

    const gsCanal = buildCombineGunship(tex);
    gsCanal.group.position.set(-20, 24, -18);
    root.add(gsCanal.group);
    gunships.push({ group: gsCanal.group, rotor: gsCanal.rotor, orbitRadius: 30, orbitHeight: 23, speed: -0.26, phase: 2.1 });

    const carCanal = buildWreckedCar(tex, 0x3b4d47);
    carCanal.position.set(-17, 0, 2);
    carCanal.rotation.y = 0.58;
    root.add(carCanal);
    colliders.push({
      minX: -18.5,
      maxX: -15.5,
      minY: 0,
      maxY: 1.5,
      minZ: -0.2,
      maxZ: 4.2,
    });
    steamPoints = buildSteamLayer([new THREE.Vector3(-22, 0.2, -26), new THREE.Vector3(22, 0.2, -26)], 85);
    root.add(steamPoints);

    return {
      root,
      colliders,
      props,
      pickups,
      alarmBeacons,
      scanners,
      striders,
      gunships,
      searchlights,
      citadelRings,
      steamPoints,
      rainPoints,
      skyUniforms: { uTime: sky.uTime },
      playerSpawn: new THREE.Vector3(0, 1.72, 26),
      enemySpawns: [
        new THREE.Vector3(-22, 0, -22),
        new THREE.Vector3(22, 0, -22),
        new THREE.Vector3(0, 0, -25),
        new THREE.Vector3(-24, 0, 6),
        new THREE.Vector3(24, 0, 6),
        new THREE.Vector3(0, 0, -6),
      ],
      skyColor: 0x7b8f9c,
      fogColor: 0x8598a4,
      fogDensity: 0.0122,
      keyColor: 0xffe4bc,
      keyIntensity: 1.65,
      hemiSky: 0x9cb3c4,
      hemiGround: 0x45494e,
      hemiIntensity: 0.82,
      halfExtent,
    };
  }

  // 3. Nova Prospekt — Bloco B
  if (mapId === 'nova_prospekt') {
    const sky = buildSkyDome(
      0x141822,
      0x413530,
      0x1a1c20,
      0x4e4340,
      0xffb464,
      new THREE.Vector3(0.35, 0.25, -0.9),
      0.52
    );
    root.add(sky.mesh);
    root.add(buildAmbientDust(halfExtent - 2, 0xfbbf24, 130));

    const barMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.88 });

    for (const side of [-1, 1]) {
      addStaticBox(root, colliders, 8, 4.8, 4.2, side * 16, 0, -14, wallMat);
      addStaticBox(root, colliders, 8, 4.8, 4.2, side * 16, 0, 4, wallMat);
      for (let i = -2; i <= 2; i++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.8, 8), barMat);
        bar.position.set(side * 10.5, 2.4, -5 + i * 1.4);
        root.add(bar);
      }
      addStaticBox(root, colliders, 0.4, 0.3, 8.2, side * 10.5, 4.5, -5, darkSteel, false);
      const beaconMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 3.8 })
      );
      beaconMesh.position.set(side * 12, 5.15, 4);
      root.add(beaconMesh);
      const beaconLight = new THREE.PointLight(0xf59e0b, 18, 24, 1.5);
      beaconLight.position.set(side * 11, 4.9, 4);
      root.add(beaconLight);
      alarmBeacons.push({ light: beaconLight, mesh: beaconMesh, phase: side > 0 ? Math.PI : 0 });

      addIndustrialPipeRun(
        root,
        [
          new THREE.Vector3(side * 33, 4.1, -18),
          new THREE.Vector3(side * 22, 4.1, -18),
          new THREE.Vector3(side * 16, 4.1, -14),
        ],
        0.28,
        pipeMat,
        darkSteel
      );
    }

    const npMon = buildCombineMonitor(tex, 3.0, 1.8);
    npMon.position.set(0, 2.75, -5.65);
    npMon.rotation.y = Math.PI;
    root.add(npMon);

    addStaticBox(root, colliders, 7.5, 1.4, 1.2, 0, 0, -5, hazardMat);
    addStaticBox(root, colliders, 1.2, 3.8, 6.2, -5.2, 0, -5, darkSteel);
    addStaticBox(root, colliders, 1.2, 3.8, 6.2, 5.2, 0, -5, darkSteel);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(14, 30, 12), darkSteel);
    tower.position.set(0, 15, -46);
    root.add(tower);
    const towerWindow = new THREE.Mesh(
      new THREE.BoxGeometry(10, 2.2, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 3.0 })
    );
    towerWindow.position.set(0, 22, -39.8);
    root.add(towerWindow);

    for (const [px, pz, k] of [
      [-2.2, 6, 'barrel'],
      [-1.0, 6.4, 'barrel'],
      [3.5, 8, 'crate'],
      [-8, -16, 'barrel'],
      [8, -16, 'barrel'],
      [0, -18, 'barrel'],
      [-20, 12, 'crate'],
      [20, 12, 'crate'],
      [-16, -24, 'barrel'],
      [16, -24, 'barrel'],
    ] as Array<[number, number, 'crate' | 'barrel']>) {
      addProp(root, props, tex, k, px, 0, pz, propIdx++);
    }

    addPickup(root, pickups, 'medkit', -12, 0, 18, pkIdx++);
    addPickup(root, pickups, 'battery', 12, 0, 18, pkIdx++);
    addPickup(root, pickups, 'ammo', 0, 0, 14, pkIdx++);
    addPickup(root, pickups, 'ammo', 0, 0, -24, pkIdx++);
    addPickup(root, pickups, 'medkit', -24, 0, -5, pkIdx++);
    addPickup(root, pickups, 'battery', 24, 0, -5, pkIdx++);

    for (const bx of [-16, 16]) {
      const bNp = buildCombineBanner(tex, 2.0, 4.8);
      bNp.position.set(bx, 2.9, -33.2);
      root.add(bNp);
    }

    steamPoints = buildSteamLayer(
      [new THREE.Vector3(-18, 0.2, -16), new THREE.Vector3(18, 0.2, -16), new THREE.Vector3(0, 0.2, -14)],
      95
    );
    root.add(steamPoints);
    for (const sx of [-9, 9]) {
      const sb = buildSandbagWall(tex, 4, 3);
      sb.position.set(sx, 0, 12);
      root.add(sb);
    }

    return {
      root,
      colliders,
      props,
      pickups,
      alarmBeacons,
      scanners,
      striders,
      gunships,
      searchlights,
      citadelRings,
      steamPoints,
      skyUniforms: { uTime: sky.uTime },
      playerSpawn: new THREE.Vector3(0, 1.72, 24),
      enemySpawns: [
        new THREE.Vector3(-22, 0, -22),
        new THREE.Vector3(22, 0, -22),
        new THREE.Vector3(0, 0, -26),
        new THREE.Vector3(-24, 0, -5),
        new THREE.Vector3(24, 0, -5),
        new THREE.Vector3(0, 0, -14),
      ],
      skyColor: 0x262930,
      fogColor: 0x2c2b2c,
      fogDensity: 0.0148,
      keyColor: 0xffd2a1,
      keyIntensity: 1.28,
      hemiSky: 0x5c6f82,
      hemiGround: 0x2d241c,
      hemiIntensity: 0.7,
      halfExtent,
    };
  }

  // 4. arena_dm (Ravenholm moonlit survival)
  const sky = buildSkyDome(
    0x09101c,
    0x203148,
    0x0e131b,
    0x2e435d,
    0xdcebfa,
    new THREE.Vector3(-0.48, 0.56, -0.7),
    0.48
  );
  root.add(sky.mesh);
  root.add(buildAmbientDust(halfExtent - 2, 0x9ec5f0, 130));

  addStaticBox(root, colliders, 5, 4.2, 5, 0, 0, 0, wallMat);
  for (const [cx, cz] of [
    [-16, -16],
    [16, -16],
    [-16, 16],
    [16, 16],
  ]) {
    addStaticBox(root, colliders, 3.6, 3.2, 3.6, cx, 0, cz, darkSteel);
    const lamp = buildStreetLamp(true, tex);
    lamp.position.set(cx * 0.72, 0, cz * 0.72);
    root.add(lamp);
    const pl = new THREE.PointLight(0xffb454, 18, 26, 1.5);
    pl.position.set(cx * 0.72 + 1.0, 5.7, cz * 0.72);
    root.add(pl);
  }
  for (const [px, pz, k] of [
    [-7, 0, 'barrel'],
    [7, 0, 'barrel'],
    [0, -8, 'barrel'],
    [0, 8, 'crate'],
    [-10, 10, 'crate'],
    [10, -10, 'crate'],
    [-10, -10, 'barrel'],
    [10, 10, 'barrel'],
  ] as Array<[number, number, 'crate' | 'barrel']>) {
    addProp(root, props, tex, k, px, 0, pz, propIdx++);
  }
  addPickup(root, pickups, 'medkit', -24, 0, 0, pkIdx++);
  addPickup(root, pickups, 'battery', 24, 0, 0, pkIdx++);
  addPickup(root, pickups, 'ammo', 0, 0, -24, pkIdx++);
  addPickup(root, pickups, 'ammo', 0, 0, 24, pkIdx++);

  rainPoints = buildRainLayer(halfExtent, 460);
  root.add(rainPoints);
  const ravenScanner = buildCityScanner(tex);
  ravenScanner.position.set(6, 11.5, -6);
  root.add(ravenScanner);
  scanners.push(ravenScanner);

  for (const [sx, sz] of [
    [-8, 12],
    [8, -12],
  ]) {
    const sb = buildSandbagWall(tex, 4, 2);
    sb.position.set(sx, 0, sz);
    root.add(sb);
  }

  return {
    root,
    colliders,
    props,
    pickups,
    alarmBeacons,
    scanners,
    striders,
    gunships,
    searchlights,
    citadelRings,
    rainPoints,
    skyUniforms: { uTime: sky.uTime },
    playerSpawn: new THREE.Vector3(0, 1.72, 22),
    enemySpawns: [
      new THREE.Vector3(-24, 0, -24),
      new THREE.Vector3(24, 0, -24),
      new THREE.Vector3(-24, 0, 24),
      new THREE.Vector3(24, 0, 24),
      new THREE.Vector3(0, 0, -28),
      new THREE.Vector3(-28, 0, 0),
    ],
    skyColor: 0x16202c,
    fogColor: 0x1a2535,
    fogDensity: 0.016,
    keyColor: 0x9ec5f0,
    keyIntensity: 1.08,
    hemiSky: 0x4b688a,
    hemiGround: 0x241d17,
    hemiIntensity: 0.64,
    halfExtent,
  };
}
