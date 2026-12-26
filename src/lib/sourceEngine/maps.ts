import * as THREE from 'three';
import { buildBarrelMesh, buildCrateMesh, buildPickupMesh, buildStreetLamp } from './models';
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
  alive: boolean;
  held: boolean;
}

export interface WorldPickup {
  id: string;
  kind: 'medkit' | 'battery' | 'ammo';
  mesh: THREE.Group;
  baseY: number;
  active: boolean;
  respawnAt: number;
}

export interface BuiltMap {
  root: THREE.Group;
  colliders: ColliderBox[];
  props: PhysicsProp[];
  pickups: WorldPickup[];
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

function addStaticBox(
  root: THREE.Group,
  colliders: ColliderBox[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number, // bottom Y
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

export function buildSourceMap(mapId: SourceMapId, tex: ProceduralTextureSet): BuiltMap {
  const root = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const props: PhysicsProp[] = [];
  const pickups: WorldPickup[] = [];
  const halfExtent = 34;

  const wallMat = new THREE.MeshStandardMaterial({ map: tex.concreteWall, roughness: 0.88, metalness: 0.05 });
  const floorMat = new THREE.MeshStandardMaterial({
    map: mapId === 'canal_sector' ? tex.asphalt : mapId === 'arena_dm' ? tex.cobble : tex.concreteFloor,
    roughness: 0.9,
    metalness: 0.04,
  });
  const citadelMat = new THREE.MeshStandardMaterial({
    map: tex.citadelMetal,
    roughness: 0.28,
    metalness: 0.82,
  });
  const containerMat = new THREE.MeshStandardMaterial({
    map: tex.containerBlue,
    roughness: 0.55,
    metalness: 0.6,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: tex.hazardStripe,
    roughness: 0.72,
    metalness: 0.15,
  });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x26313c, roughness: 0.42, metalness: 0.78 });

  // Ground extending far past the playable zone (seamless fog fade-off)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), floorMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  // Subtle boundary curb + fences around playable sector
  const wallH = mapId === 'c17_plaza' ? 4.4 : 4.8;
  addStaticBox(root, colliders, halfExtent * 2, wallH, 1.2, 0, 0, -halfExtent, wallMat);
  addStaticBox(root, colliders, halfExtent * 2, wallH, 1.2, 0, 0, halfExtent, wallMat);
  addStaticBox(root, colliders, 1.2, wallH, halfExtent * 2, -halfExtent, 0, 0, wallMat);
  addStaticBox(root, colliders, 1.2, wallH, halfExtent * 2, halfExtent, 0, 0, wallMat);

  let propIdx = 0;
  let pkIdx = 0;

  // Map-specific architecture & skyline
  if (mapId === 'c17_plaza') {
    // Iconic towering Combine Citadel spire beyond the north wall
    const spireBase = new THREE.Mesh(new THREE.BoxGeometry(16, 130, 14), citadelMat);
    spireBase.position.set(0, 65, -78);
    const spireWingL = new THREE.Mesh(new THREE.BoxGeometry(6, 92, 8), citadelMat);
    spireWingL.position.set(-12, 46, -74);
    const spireWingR = spireWingL.clone();
    spireWingR.position.x = 12;
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.6, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 3.0 })
    );
    beacon.position.set(0, 138, -78);
    root.add(spireBase, spireWingL, spireWingR, beacon);

    // Distant city block silhouettes
    for (const [bx, bz, bh, bw] of [
      [-48, -56, 26, 18],
      [48, -56, 30, 20],
      [-58, -14, 22, 16],
      [58, -8, 24, 18],
      [-46, 52, 20, 22],
      [48, 52, 24, 16],
    ]) {
      addStaticBox(root, colliders, bw, bh, 14, bx, 0, bz, wallMat, false);
    }

    // Central plaza monument plinth
    addStaticBox(root, colliders, 6, 1.1, 6, 0, 0, -4, wallMat);
    addStaticBox(root, colliders, 2.2, 5.2, 2.2, 0, 1.1, -4, citadelMat);

    // Concrete Combine barricades & cover
    addStaticBox(root, colliders, 5.5, 1.5, 0.9, -11, 0, 6, wallMat);
    addStaticBox(root, colliders, 5.5, 0.3, 0.94, -11, 1.5, 6, hazardMat, false);
    addStaticBox(root, colliders, 5.5, 1.5, 0.9, 11, 0, 6, wallMat);
    addStaticBox(root, colliders, 5.5, 0.3, 0.94, 11, 1.5, 6, hazardMat, false);
    addStaticBox(root, colliders, 8, 3.6, 4.5, -18, 0, -14, wallMat);
    addStaticBox(root, colliders, 8, 3.6, 4.5, 18, 0, -14, wallMat);
    addStaticBox(root, colliders, 4, 2.4, 8, -22, 0, 12, containerMat);
    addStaticBox(root, colliders, 4, 2.4, 8, 22, 0, 14, containerMat);

    // Lamps
    for (const [lx, lz] of [
      [-14, -18], [14, -18], [-14, 18], [14, 18],
    ]) {
      const lamp = buildStreetLamp(false);
      lamp.position.set(lx, 0, lz);
      root.add(lamp);
    }

    // Physics props
    for (const [px, pz, k] of [
      [-4, 8, 'crate'], [-2.7, 8.2, 'crate'], [4.2, 6, 'barrel'],
      [-11, -10, 'barrel'], [11, -10, 'barrel'], [0, -12, 'crate'],
      [-18, 4, 'barrel'], [18, 4, 'crate'], [8, -20, 'barrel'], [-8, -20, 'crate'],
    ] as Array<[number, number, 'crate' | 'barrel']>) {
      addProp(root, props, tex, k, px, 0, pz, propIdx++);
    }

    // Pickups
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
      fogColor: 0x9aaec0,
      fogDensity: 0.0115,
      keyColor: 0xfff1d6,
      keyIntensity: 1.65,
      hemiSky: 0xb7cde0,
      hemiGround: 0x5c5b55,
      hemiIntensity: 0.85,
      halfExtent,
    };
  }

  if (mapId === 'canal_sector') {
    // Shipping container corridors & raised central steel bridge
    addStaticBox(root, colliders, 7.5, 2.8, 3.0, -14, 0, -8, containerMat);
    addStaticBox(root, colliders, 7.5, 2.8, 3.0, 14, 0, -8, containerMat);
    addStaticBox(root, colliders, 3.0, 2.8, 8.0, -14, 0, 10, containerMat);
    addStaticBox(root, colliders, 3.0, 2.8, 8.0, 14, 0, 10, containerMat);
    addStaticBox(root, colliders, 12, 0.5, 4.5, 0, 2.4, -14, darkSteel);
    addStaticBox(root, colliders, 1.4, 2.4, 4.5, -5.5, 0, -14, darkSteel);
    addStaticBox(root, colliders, 1.4, 2.4, 4.5, 5.5, 0, -14, darkSteel);
    // Hazard stripes along canal
    addStaticBox(root, colliders, halfExtent * 1.8, 0.28, 1.2, 0, 0, -1, hazardMat);

    // Industrial silos in background
    for (const sx of [-28, -16, 18, 28]) {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 24, 16), citadelMat);
      silo.position.set(sx, 12, -52);
      root.add(silo);
    }

    for (const [lx, lz] of [
      [-10, -22], [10, -22], [-22, 12], [22, 12],
    ]) {
      const lamp = buildStreetLamp(false);
      lamp.position.set(lx, 0, lz);
      root.add(lamp);
    }

    for (const [px, pz, k] of [
      [-6, 4, 'barrel'], [6, 4, 'barrel'], [-4, -4, 'crate'], [4, -4, 'crate'],
      [0, -9, 'barrel'], [-20, -18, 'barrel'], [20, -18, 'crate'], [0, 12, 'crate'],
    ] as Array<[number, number, 'crate' | 'barrel']>) {
      addProp(root, props, tex, k, px, 0, pz, propIdx++);
    }

    addPickup(root, pickups, 'ammo', -8, 0, 18, pkIdx++);
    addPickup(root, pickups, 'battery', 8, 0, 18, pkIdx++);
    addPickup(root, pickups, 'medkit', 0, 0, -24, pkIdx++);
    addPickup(root, pickups, 'ammo', 22, 0, 0, pkIdx++);

    return {
      root,
      colliders,
      props,
      pickups,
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
      fogColor: 0x7b8f9c,
      fogDensity: 0.013,
      keyColor: 0xffe4bc,
      keyIntensity: 1.5,
      hemiSky: 0x9cb3c4,
      hemiGround: 0x45494e,
      hemiIntensity: 0.78,
      halfExtent,
    };
  }

  // arena_dm (Ravenholm twilight survival)
  addStaticBox(root, colliders, 5, 4.2, 5, 0, 0, 0, wallMat);
  for (const [cx, cz] of [
    [-16, -16], [16, -16], [-16, 16], [16, 16],
  ]) {
    addStaticBox(root, colliders, 3.6, 3.2, 3.6, cx, 0, cz, darkSteel);
    const lamp = buildStreetLamp(true);
    lamp.position.set(cx * 0.72, 0, cz * 0.72);
    root.add(lamp);
    const pl = new THREE.PointLight(0xffb454, 14, 24, 1.6);
    pl.position.set(cx * 0.72 + 0.85, 5.7, cz * 0.72);
    root.add(pl);
  }
  for (const [px, pz, k] of [
    [-7, 0, 'barrel'], [7, 0, 'barrel'], [0, -8, 'barrel'], [0, 8, 'crate'],
    [-10, 10, 'crate'], [10, -10, 'crate'], [-10, -10, 'barrel'], [10, 10, 'barrel'],
  ] as Array<[number, number, 'crate' | 'barrel']>) {
    addProp(root, props, tex, k, px, 0, pz, propIdx++);
  }
  addPickup(root, pickups, 'medkit', -24, 0, 0, pkIdx++);
  addPickup(root, pickups, 'battery', 24, 0, 0, pkIdx++);
  addPickup(root, pickups, 'ammo', 0, 0, -24, pkIdx++);
  addPickup(root, pickups, 'ammo', 0, 0, 24, pkIdx++);

  return {
    root,
    colliders,
    props,
    pickups,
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
    fogColor: 0x16202c,
    fogDensity: 0.0175,
    keyColor: 0x9ec5f0,
    keyIntensity: 0.95,
    hemiSky: 0x415a77,
    hemiGround: 0x241d17,
    hemiIntensity: 0.55,
    halfExtent,
  };
}
