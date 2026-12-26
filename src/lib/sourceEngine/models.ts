import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type { WeaponId } from './types';

export interface WeaponViewmodelBundle {
  root: THREE.Group;
  models: Record<WeaponId, THREE.Group>;
  muzzlePoint: THREE.Object3D;
  gravGlow: THREE.Mesh;
}

/**
 * Composite 1st-person viewmodels (4-9 distinct parts each, varied roughness/metalness).
 */
export function buildWeaponViewmodels(): WeaponViewmodelBundle {
  const root = new THREE.Group();

  // Shared materials
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3f4750, roughness: 0.3, metalness: 0.88 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e2329, roughness: 0.42, metalness: 0.82 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88, metalness: 0.08 });
  const redSteel = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38, metalness: 0.72 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.32, metalness: 0.65 });
  const amberGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0xff8800,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.1,
  });

  // 1. Crowbar (iconic red shaft with curved hook ends)
  const crowbar = new THREE.Group();
  const cbShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 10), redSteel);
  cbShaft.position.set(0.28, -0.24, -0.44);
  cbShaft.rotation.set(0.45, -0.1, 0.18);
  const cbHook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 12, Math.PI * 1.15), steelMat);
  cbHook.position.set(0.22, 0.04, -0.58);
  cbHook.rotation.set(0.4, Math.PI * 0.5, 0.2);
  const cbTip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.08, 0.014), steelMat);
  cbTip.position.set(0.35, -0.52, -0.3);
  cbTip.rotation.set(0.45, 0, 0.18);
  crowbar.add(cbShaft, cbHook, cbTip);

  // 2. 9mm USP Pistol
  const pistol = new THREE.Group();
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.062, 0.26), steelMat);
  pSlide.position.set(0.23, -0.17, -0.44);
  const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.04, 0.23), darkMetal);
  pFrame.position.set(0.23, -0.21, -0.42);
  const pBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.08, 10), darkMetal);
  pBarrel.rotation.x = Math.PI / 2;
  pBarrel.position.set(0.23, -0.165, -0.59);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.13, 0.065), gripMat);
  pGrip.position.set(0.23, -0.27, -0.34);
  pGrip.rotation.x = 0.22;
  const pSight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.016), amberGlowMat);
  pSight.position.set(0.23, -0.135, -0.55);
  pistol.add(pSlide, pFrame, pBarrel, pGrip, pSight);

  // 3. MP7 SMG
  const smg = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.11, 0.38), darkMetal);
  sBody.position.set(0.24, -0.2, -0.48);
  const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.02, 0.3), steelMat);
  sRail.position.set(0.24, -0.135, -0.47);
  const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 10), steelMat);
  sBarrel.rotation.x = Math.PI / 2;
  sBarrel.position.set(0.24, -0.19, -0.71);
  const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.14, 0.06), gripMat);
  sGrip.position.set(0.24, -0.29, -0.39);
  sGrip.rotation.x = 0.18;
  const sFore = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.1, 0.04), gripMat);
  sFore.position.set(0.24, -0.27, -0.62);
  const sSight = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.05), darkMetal);
  sSight.position.set(0.24, -0.115, -0.43);
  const sDot = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), amberGlowMat);
  sDot.position.set(0.24, -0.115, -0.45);
  smg.add(sBody, sRail, sBarrel, sGrip, sFore, sSight, sDot);

  // 4. Gravity Gun (Zero-Point Energy Field Manipulator)
  const gravitygun = new THREE.Group();
  const gCoreBody = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.088, 0.34, 12), orangeMat);
  gCoreBody.rotation.x = Math.PI / 2;
  gCoreBody.position.set(0.27, -0.23, -0.46);
  const gCollar = new THREE.Mesh(new THREE.TorusGeometry(0.086, 0.016, 8, 18), darkMetal);
  gCollar.position.set(0.27, -0.23, -0.61);
  const gravGlow = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), amberGlowMat);
  gravGlow.position.set(0.27, -0.23, -0.67);
  gravitygun.add(gCoreBody, gCollar, gravGlow);
  // 3 iconic claw prongs
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, 0.22), steelMat);
    prong.position.set(
      0.27 + Math.cos(angle) * 0.085,
      -0.23 + Math.sin(angle) * 0.085,
      -0.71
    );
    prong.rotation.z = angle;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.02, 0.07), darkMetal);
    tip.position.set(
      0.27 + Math.cos(angle) * 0.068,
      -0.23 + Math.sin(angle) * 0.068,
      -0.81
    );
    tip.rotation.z = angle;
    gravitygun.add(prong, tip);
  }
  const gGrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.07), gripMat);
  gGrip.position.set(0.27, -0.34, -0.36);
  gGrip.rotation.x = 0.2;
  gravitygun.add(gGrip);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0.24, -0.17, -0.78);
  root.add(crowbar, pistol, smg, gravitygun, muzzlePoint);

  return {
    root,
    models: { crowbar, pistol, smg, gravitygun },
    muzzlePoint,
    gravGlow,
  };
}

/**
 * Combine Metrocop / Soldier (composite grounded Group, pivot at y = 0).
 */
export function buildCombineModel(): { group: THREE.Group; muzzle: THREE.Vector3; eyeGlow: THREE.Mesh } {
  const group = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x2f3b46, roughness: 0.55, metalness: 0.45 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.9, metalness: 0.05 });
  const helmMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.35, metalness: 0.5 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.5 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.3, metalness: 0.85 });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.78, 0.22), clothMat);
  leftLeg.position.set(-0.14, 0.39, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.78, 0.22), clothMat);
  rightLeg.position.set(0.14, 0.39, 0);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.32), armorMat);
  torso.position.set(0, 1.12, 0);
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.44, 0.36), clothMat);
  vest.position.set(0, 1.16, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), helmMat);
  head.position.set(0, 1.66, 0);
  const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.16, 8), gunMat);
  mask.rotation.x = Math.PI / 2;
  mask.position.set(0, 1.6, 0.14);
  const eyeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.08), eyeMat);
  eyeGlow.position.set(0, 1.68, 0.17);
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.16), armorMat);
  leftArm.position.set(-0.36, 1.12, 0.08);
  leftArm.rotation.x = -0.5;
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.16), armorMat);
  rightArm.position.set(0.36, 1.12, 0.12);
  rightArm.rotation.x = -1.2;
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.72), gunMat);
  rifle.position.set(0.32, 1.18, 0.45);

  group.add(leftLeg, rightLeg, torso, vest, head, mask, eyeGlow, leftArm, rightArm, rifle);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group, muzzle: new THREE.Vector3(0.32, 1.18, 0.8), eyeGlow };
}

/**
 * Headcrab alien jumper (grounded at y = 0).
 */
export function buildHeadcrabModel(): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xb99272, roughness: 0.72, metalness: 0.05 });
  const underMat = new THREE.MeshStandardMaterial({ color: 0x7a3e3a, roughness: 0.65, metalness: 0.08 });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), bodyMat);
  shell.scale.set(1.0, 0.72, 1.2);
  shell.position.set(0, 0.28, 0);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.34), underMat);
  belly.position.set(0, 0.18, 0.04);
  group.add(shell, belly);
  const legOffsets: Array<[number, number, number]> = [
    [-0.26, 0.18, 0.22],
    [0.26, 0.18, 0.22],
    [-0.28, 0.16, -0.22],
    [0.28, 0.16, -0.22],
  ];
  legOffsets.forEach(([x, y, z]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.09), bodyMat);
    leg.position.set(x, y, z);
    leg.rotation.z = x < 0 ? 0.35 : -0.35;
    leg.rotation.x = z > 0 ? -0.3 : 0.3;
    group.add(leg);
  });
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return group;
}

/**
 * Combine Sentry Turret (tripod + chassis + red laser eye).
 */
export function buildTurretModel(): { group: THREE.Group; eyeMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xdbe2e8, roughness: 0.32, metalness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.8 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 3.0 });

  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 1.05, 8), darkMat);
    leg.position.set(Math.sin(a) * 0.28, 0.48, Math.cos(a) * 0.28);
    leg.rotation.z = -Math.sin(a) * 0.35;
    leg.rotation.x = Math.cos(a) * 0.35;
    group.add(leg);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.72, 10), darkMat);
  stem.position.set(0, 0.88, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.52), whiteMat);
  head.position.set(0, 1.32, 0.06);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), darkMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 1.24, 0.42);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), eyeMat);
  eye.position.set(0, 1.38, 0.33);
  group.add(stem, head, barrel, eye);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group, eyeMat };
}

export function buildBarrelMesh(tex: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 1.12, 16),
    new THREE.MeshStandardMaterial({ map: tex.barrelRed, roughness: 0.48, metalness: 0.6 })
  );
  body.position.y = 0.56;
  const rimTop = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.025, 6, 18),
    new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.4, metalness: 0.85 })
  );
  rimTop.rotation.x = Math.PI / 2;
  rimTop.position.y = 1.12;
  const rimBot = rimTop.clone();
  rimBot.position.y = 0.02;
  g.add(body, rimTop, rimBot);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export function buildCrateMesh(tex: ProceduralTextureSet, size = 1.0): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(size, size, size),
    new THREE.MeshStandardMaterial({ map: tex.crateWood, roughness: 0.85, metalness: 0.04 })
  );
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function buildPickupMesh(kind: 'medkit' | 'battery' | 'ammo'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'medkit') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.38, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 })
    );
    const crossV = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.22, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.6 })
    );
    const crossH = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.09, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.6 })
    );
    g.add(box, crossV, crossH);
  } else if (kind === 'battery') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.5, 10),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 1.2, roughness: 0.25, metalness: 0.6 })
    );
    const capTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.07, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.85 })
    );
    capTop.position.y = 0.25;
    const capBot = capTop.clone();
    capBot.position.y = -0.25;
    g.add(body, capTop, capBot);
  } else {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.3, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.55, metalness: 0.4 })
    );
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.07, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.4 })
    );
    g.add(box, stripe);
  }
  g.position.y = 0.55;
  return g;
}

export function buildStreetLamp(isNight = false): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.5, metalness: 0.75 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 8), poleMat);
  pole.position.y = 3.1;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), poleMat);
  arm.position.set(0.5, 6.1, 0);
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.12, 0.22),
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: isNight ? 0xf59e0b : 0xfde68a,
      emissiveIntensity: isNight ? 3.2 : 1.0,
    })
  );
  bulb.position.set(0.85, 5.98, 0);
  g.add(pole, arm, bulb);
  return g;
}
