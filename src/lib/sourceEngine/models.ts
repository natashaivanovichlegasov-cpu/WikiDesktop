import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ProceduralTextureSet } from './textures';
import type { WeaponId } from './types';

function rbox(w: number, h: number, d: number, r = 0.012, segs = 2): RoundedBoxGeometry {
  const maxR = Math.min(w, h, d) * 0.42;
  return new RoundedBoxGeometry(w, h, d, segs, Math.min(r, maxR));
}

export interface WeaponViewmodelBundle {
  root: THREE.Group;
  models: Record<WeaponId, THREE.Group>;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Group;
  gravGlow: THREE.Mesh;
  gravOuterRing: THREE.Mesh;
  gravProngs: THREE.Group[];
  ar2Core: THREE.Mesh;
  ar2CoreRing: THREE.Object3D;
  ar2MagDrum: THREE.Object3D;
  pistolSlide: THREE.Group;
  pistolHammer: THREE.Mesh;
  shotgunPump: THREE.Group;
}

function addContactShadow(
  parent: THREE.Group,
  tex: ProceduralTextureSet,
  radius: number,
  y = 0.02,
  scaleX = 1,
  scaleZ = 1
): void {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2 * scaleX, radius * 2 * scaleZ),
    new THREE.MeshBasicMaterial({
      map: tex.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.68,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = y;
  parent.add(shadow);
}

/**
 * Right HEV Mark V armored forearm + gloved grip silhouette on viewmodels.
 */
function buildHevHand(
  orangeMat: THREE.Material,
  darkRubber: THREE.Material,
  steelMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotX = 0.25,
  rotY = -0.15
): THREE.Group {
  const hand = new THREE.Group();
  hand.position.set(x, y, z);
  hand.rotation.set(rotX, rotY, 0);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.049, 0.25, 14), orangeMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0.016, -0.022, 0.145);
  const elbowPlate = new THREE.Mesh(rbox(0.078, 0.022, 0.11, 0.008), steelMat);
  elbowPlate.position.set(0.018, 0.022, 0.175);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 8, 18), steelMat);
  ring.position.set(0.012, -0.018, 0.036);
  const palm = new THREE.Mesh(rbox(0.068, 0.078, 0.096, 0.014), darkRubber);
  palm.position.set(0, 0.0, -0.015);
  const armorPlate = new THREE.Mesh(rbox(0.072, 0.022, 0.06, 0.008), orangeMat);
  armorPlate.position.set(0.004, 0.035, -0.012);
  const knuckle = new THREE.Mesh(rbox(0.07, 0.016, 0.024, 0.006), steelMat);
  knuckle.position.set(0.002, 0.032, -0.048);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.038, 4, 8), darkRubber);
  thumb.rotation.z = Math.PI / 3;
  thumb.position.set(-0.036, 0.022, -0.03);

  const wristLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.008, 0.014),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  wristLed.position.set(0.012, 0.027, 0.038);
  hand.add(cuff, elbowPlate, ring, wristLed, palm, armorPlate, knuckle, thumb);
  return hand;
}

/**
 * Left HEV Mark V support hand gripping foregrips, shotgun pump, AR2 shroud, or Gravity Gun rail.
 */
function buildHevLeftHand(
  orangeMat: THREE.Material,
  darkRubber: THREE.Material,
  steelMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotX = 0.25,
  rotY = 0.58,
  rotZ = -0.35
): THREE.Group {
  const hand = new THREE.Group();
  hand.position.set(x, y, z);
  hand.rotation.set(rotX, rotY, rotZ);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.05, 0.34, 14), orangeMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(-0.02, -0.01, 0.19);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.009, 8, 18), steelMat);
  band.position.set(-0.014, -0.008, 0.045);
  const palm = new THREE.Mesh(rbox(0.072, 0.068, 0.095, 0.014), darkRubber);
  palm.position.set(0, -0.005, -0.015);
  const dorsal = new THREE.Mesh(rbox(0.074, 0.02, 0.062, 0.007), orangeMat);
  dorsal.position.set(-0.004, 0.028, -0.01);
  // Wrapped fingers cupping underbarrel/pump
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.036, 4, 6), darkRubber);
    f.rotation.z = -Math.PI / 2.2;
    f.position.set(0.024, -0.01 + i * 0.005, -0.048 + i * 0.019);
    hand.add(f);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.04, 4, 8), darkRubber);
  thumb.rotation.x = Math.PI / 2.5;
  thumb.position.set(-0.028, 0.03, -0.028);

  hand.add(cuff, band, palm, dorsal, thumb);
  return hand;
}

/**
 * Hero two-handed 1st-person viewmodels with Lathe/Tube/Extrude silhouettes,
 * tangent-space RGB normal maps, clearcoat enamel, HEV support hands, and animated mechanical groups.
 */
export function buildWeaponViewmodels(tex?: ProceduralTextureSet): WeaponViewmodelBundle {
  const root = new THREE.Group();

  const bump = tex?.brushedMetalBump;
  const normal = tex?.brushedMetalNormal;
  const brushedMap = tex?.brushedMetal;

  const steelMat = new THREE.MeshPhysicalMaterial({
    color: 0x677482,
    map: brushedMap,
    bumpMap: bump,
    bumpScale: 0.006,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.2,
    metalness: 0.94,
    clearcoat: 0.34,
    anisotropy: 0.65,
  });
  const stainlessMat = new THREE.MeshPhysicalMaterial({
    color: 0xc8d1da,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughness: 0.14,
    metalness: 0.96,
    clearcoat: 0.45,
    anisotropy: 0.72,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1b2128,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughness: 0.36,
    metalness: 0.85,
  });
  const combineAlloy = new THREE.MeshPhysicalMaterial({
    color: 0x2b3c4f,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.22,
    metalness: 0.9,
    clearcoat: 0.48,
    anisotropy: 0.5,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: tex?.weaponCarbon ? 0xffffff : 0x14171c,
    map: tex?.weaponCarbon,
    normalMap: tex?.weaponCarbonNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.82,
    metalness: 0.14,
  });
  const copperMat = new THREE.MeshPhysicalMaterial({
    color: 0xc87533,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.22,
    metalness: 0.92,
    clearcoat: 0.35,
  });
  const redEnamel = new THREE.MeshPhysicalMaterial({
    color: 0xcc1f1f,
    roughness: 0.26,
    metalness: 0.58,
    clearcoat: 0.78,
    clearcoatRoughness: 0.18,
  });
  const hevOrange = new THREE.MeshPhysicalMaterial({
    color: 0xea580c,
    roughness: 0.26,
    metalness: 0.52,
    clearcoat: 0.7,
    clearcoatRoughness: 0.2,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a845, roughness: 0.26, metalness: 0.92 });
  const amberGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd04f,
    emissive: 0xff8c00,
    emissiveIntensity: 2.9,
    roughness: 0.14,
    metalness: 0.12,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0xccf0ff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 3.4,
    roughness: 0.12,
    metalness: 0.18,
  });
  const opticLensMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.95,
    roughness: 0.05,
    metalness: 0.15,
    transparent: true,
    opacity: 0.6,
    clearcoat: 1.0,
  });

  // ── 1. Iconic Forged Crowbar (TubeGeometry curved shaft + chipped steel hook + HEV hand) ──
  const crowbar = new THREE.Group();
  const cbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.36, -0.5, -0.3),
    new THREE.Vector3(0.32, -0.28, -0.4),
    new THREE.Vector3(0.26, -0.05, -0.51),
    new THREE.Vector3(0.23, 0.05, -0.56),
    new THREE.Vector3(0.22, 0.075, -0.635),
    new THREE.Vector3(0.22, 0.005, -0.67),
  ]);
  const cbBar = new THREE.Mesh(new THREE.TubeGeometry(cbCurve, 32, 0.019, 12, false), redEnamel);
  const cbHookL = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.014, 0.08), stainlessMat);
  cbHookL.position.set(0.21, -0.012, -0.675);
  cbHookL.rotation.set(0.85, 0.08, 0);
  const cbHookR = cbHookL.clone();
  cbHookR.position.x = 0.23;
  cbHookR.rotation.y = -0.08;
  const cbChisel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.008, 0.1, 8), stainlessMat);
  cbChisel.scale.set(1.4, 1, 0.45);
  cbChisel.position.set(0.375, -0.55, -0.27);
  cbChisel.rotation.set(0.45, -0.1, 0.22);
  for (const cy of [-0.17, -0.35]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.028, 12), stainlessMat);
    collar.position.set(0.28 - cy * 0.12, cy, -0.44 - cy * 0.35);
    collar.rotation.set(0.45, 0, 0.22);
    crowbar.add(collar);
  }
  // Knurled rubberized lower grip tape bands for tactile contrast
  for (let i = 0; i < 4; i++) {
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.0225, 0.0225, 0.022, 10), gripMat);
    wrap.position.set(0.328 + i * 0.006, -0.36 - i * 0.032, -0.355 + i * 0.014);
    wrap.rotation.set(0.45, 0, 0.2);
    crowbar.add(wrap);
  }
  crowbar.add(
    cbBar,
    cbHookL,
    cbHookR,
    cbChisel,
    buildHevHand(hevOrange, gripMat, steelMat, 0.31, -0.3, -0.38, 0.4, -0.18)
  );

  // ── 2. 9mm USP Match Pistol (Animated reciprocating slide group + compensator + fiber sights) ──
  const pistol = new THREE.Group();
  const pistolSlide = new THREE.Group();
  const slideShape = new THREE.Shape();
  slideShape.moveTo(-0.028, -0.03);
  slideShape.lineTo(0.028, -0.03);
  slideShape.lineTo(0.028, 0.02);
  slideShape.lineTo(0.018, 0.032);
  slideShape.lineTo(-0.018, 0.032);
  slideShape.lineTo(-0.028, 0.02);
  slideShape.closePath();
  const slideGeo = new THREE.ExtrudeGeometry(slideShape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  const pSlideBody = new THREE.Mesh(slideGeo, stainlessMat);
  pSlideBody.position.set(0.23, -0.168, -0.57);
  pistolSlide.add(pSlideBody);
  for (let i = 0; i < 6; i++) {
    const ser = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.038, 0.006), darkMetal);
    ser.position.set(0.23, -0.168, -0.335 - i * 0.012);
    pistolSlide.add(ser);
  }
  const pPort = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.065), darkMetal);
  pPort.position.set(0.252, -0.155, -0.45);
  const pRearL = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.018, 0.018), darkMetal);
  pRearL.position.set(0.212, -0.128, -0.322);
  const pRearR = pRearL.clone();
  pRearR.position.x = 0.248;
  const pDotRearL = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.006), amberGlowMat);
  pDotRearL.position.set(0.212, -0.126, -0.312);
  const pDotRearR = pDotRearL.clone();
  pDotRearR.position.x = 0.248;
  const pFrontSight = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.016, 0.016), amberGlowMat);
  pFrontSight.position.set(0.23, -0.128, -0.575);
  pistolSlide.add(pPort, pRearL, pRearR, pDotRearL, pDotRearR, pFrontSight);

  const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.04, 0.24), gripMat);
  pFrame.position.set(0.23, -0.212, -0.43);
  const pComp = new THREE.Mesh(rbox(0.056, 0.064, 0.078, 0.009), darkMetal);
  pComp.position.set(0.23, -0.19, -0.595);
  // Machined stainless compensator port cuts
  for (const vz of [-0.578, -0.608]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.016, 0.012), stainlessMat);
    vent.position.set(0.23, -0.174, vz);
    pistol.add(vent);
  }
  const pBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.05, 14), steelMat);
  pBarrel.rotation.x = Math.PI / 2;
  pBarrel.position.set(0.23, -0.172, -0.635);
  const pBore = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 10), gripMat);
  pBore.rotation.x = Math.PI / 2;
  pBore.position.set(0.23, -0.172, -0.658);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.138, 0.068), gripMat);
  pGrip.position.set(0.23, -0.278, -0.345);
  pGrip.rotation.x = 0.22;
  const pMagBase = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.018, 0.076), steelMat);
  pMagBase.position.set(0.23, -0.344, -0.33);
  pMagBase.rotation.x = 0.22;
  const pGuardBot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.01, 0.07), gripMat);
  pGuardBot.position.set(0.23, -0.258, -0.42);
  const pGuardFront = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.036, 0.01), gripMat);
  pGuardFront.position.set(0.23, -0.24, -0.452);
  const pTrigger = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.028, 0.01), stainlessMat);
  pTrigger.position.set(0.23, -0.236, -0.41);
  pTrigger.rotation.x = -0.3;
  // Compact tactical rail laser module under barrel
  const pLaserMod = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.02, 0.055), combineAlloy);
  pLaserMod.position.set(0.23, -0.242, -0.525);
  const pLaserDot = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), amberGlowMat);
  pLaserDot.position.set(0.23, -0.242, -0.555);
  // Visible brass cartridge sitting inside ejection port + articulated hammer
  const pChamberBrass = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.026, 8), brassMat);
  pChamberBrass.rotation.x = Math.PI / 2;
  pChamberBrass.position.set(0.246, -0.158, -0.45);
  const pistolHammer = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.026, 0.022), stainlessMat);
  pistolHammer.position.set(0.23, -0.152, -0.3);
  pistolHammer.rotation.x = -0.38;
  pistol.add(
    pistolSlide,
    pistolHammer,
    pChamberBrass,
    pFrame,
    pComp,
    pBarrel,
    pBore,
    pGrip,
    pMagBase,
    pGuardBot,
    pGuardFront,
    pTrigger,
    pLaserMod,
    pLaserDot,
    buildHevHand(hevOrange, gripMat, steelMat, 0.24, -0.27, -0.33, 0.16, -0.12),
    buildHevLeftHand(hevOrange, gripMat, steelMat, 0.17, -0.285, -0.38, 0.14, 0.72, -0.22)
  );

  // ── 3. MP7 SMG (Two-handed, holographic optic, grenade launcher, laser box) ──
  const smg = new THREE.Group();
  const sBody = new THREE.Mesh(rbox(0.074, 0.114, 0.39, 0.014), darkMetal);
  sBody.position.set(0.24, -0.2, -0.49);
  const sUpper = new THREE.Mesh(rbox(0.066, 0.038, 0.36, 0.01), steelMat);
  sUpper.position.set(0.24, -0.145, -0.49);
  for (let i = 0; i < 8; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.01, 0.018), darkMetal);
    tooth.position.set(0.24, -0.122, -0.35 - i * 0.038);
    smg.add(tooth);
  }
  const sOpticBase = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.018, 0.085), darkMetal);
  sOpticBase.position.set(0.24, -0.112, -0.44);
  const sOpticL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.048, 0.065), darkMetal);
  sOpticL.position.set(0.214, -0.088, -0.44);
  const sOpticR = sOpticL.clone();
  sOpticR.position.x = 0.266;
  const sOpticTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.008, 0.065), darkMetal);
  sOpticTop.position.set(0.24, -0.062, -0.44);
  const sLens = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.042), opticLensMat);
  sLens.position.set(0.24, -0.088, -0.45);
  const sReticle = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.004), amberGlowMat);
  sReticle.position.set(0.24, -0.088, -0.448);
  const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 12), stainlessMat);
  sBarrel.rotation.x = Math.PI / 2;
  sBarrel.position.set(0.24, -0.185, -0.73);
  const sBrake = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.055, 10), darkMetal);
  sBrake.rotation.x = Math.PI / 2;
  sBrake.position.set(0.24, -0.185, -0.815);
  const sLauncher = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 14), combineAlloy);
  sLauncher.rotation.x = Math.PI / 2;
  sLauncher.position.set(0.24, -0.242, -0.58);
  const sBrassRing = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.005, 8, 16), brassMat);
  sBrassRing.position.set(0.24, -0.242, -0.705);
  const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.145, 0.064), gripMat);
  sGrip.position.set(0.24, -0.295, -0.39);
  sGrip.rotation.x = 0.18;
  const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.042), darkMetal);
  sMag.position.set(0.24, -0.365, -0.38);
  sMag.rotation.x = 0.2;
  const sFore = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.105, 0.042), gripMat);
  sFore.position.set(0.24, -0.298, -0.625);
  // Telescoping dual wire stock rails & side tactical light bezel
  for (const sx of [0.202, 0.278]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.22, 6), stainlessMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(sx, -0.185, -0.28);
    smg.add(rail);
  }
  const sFlashBox = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.11, 10), combineAlloy);
  sFlashBox.rotation.x = Math.PI / 2;
  sFlashBox.position.set(0.29, -0.195, -0.56);
  const sFlashLens = new THREE.Mesh(new THREE.CircleGeometry(0.013, 10), cyanGlowMat);
  sFlashLens.position.set(0.29, -0.195, -0.616);
  sFlashLens.rotation.y = Math.PI;
  const sHoloring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.002, 6, 16), amberGlowMat);
  sHoloring.position.set(0.24, -0.088, -0.449);
  // Machined side Picatinny accessory rail & red laser emitter diode
  const sSideRail = new THREE.Mesh(rbox(0.014, 0.022, 0.14, 0.004), stainlessMat);
  sSideRail.position.set(0.28, -0.195, -0.54);
  const sLaserCap = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.018, 8), amberGlowMat);
  sLaserCap.rotation.x = Math.PI / 2;
  sLaserCap.position.set(0.29, -0.222, -0.585);
  smg.add(
    sBody,
    sUpper,
    sOpticBase,
    sOpticL,
    sOpticR,
    sOpticTop,
    sLens,
    sReticle,
    sHoloring,
    sSideRail,
    sLaserCap,
    sFlashBox,
    sFlashLens,
    sBarrel,
    sBrake,
    sLauncher,
    sBrassRing,
    sGrip,
    sMag,
    sFore,
    buildHevHand(hevOrange, gripMat, steelMat, 0.25, -0.285, -0.38, 0.16, -0.1),
    buildHevLeftHand(hevOrange, gripMat, steelMat, 0.185, -0.28, -0.61, 0.12, 0.65, -0.2)
  );

  // ── 4. SPAS-12 Combat Shotgun (Animated pump group WITH left hand attached!) ──
  const shotgun = new THREE.Group();
  const shReceiver = new THREE.Mesh(rbox(0.092, 0.116, 0.34, 0.016), darkMetal);
  shReceiver.position.set(0.25, -0.215, -0.45);
  const shSidePlate = new THREE.Mesh(rbox(0.098, 0.058, 0.24, 0.012), steelMat);
  shSidePlate.position.set(0.25, -0.205, -0.45);
  for (let i = 0; i < 4; i++) {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.068, 8), redEnamel);
    shell.rotation.x = Math.PI / 2;
    shell.position.set(0.197, -0.21, -0.38 - i * 0.036);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.016, 8), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0.197, -0.21, -0.35 - i * 0.036);
    shotgun.add(shell, rim);
  }
  const shShieldBase = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.014, 0.44), steelMat);
  shShieldBase.position.set(0.25, -0.145, -0.66);
  for (let i = 0; i < 9; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.036, 0.018), darkMetal);
    rib.position.set(0.25, -0.165, -0.48 - i * 0.044);
    shotgun.add(rib);
  }
  const shBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.52, 16), stainlessMat);
  shBarrel.rotation.x = Math.PI / 2;
  shBarrel.position.set(0.25, -0.192, -0.7);
  const shTube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.46, 14), darkMetal);
  shTube.rotation.x = Math.PI / 2;
  shTube.position.set(0.25, -0.242, -0.67);
  const shClamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.035), steelMat);
  shClamp.position.set(0.25, -0.215, -0.84);

  // Movable pump assembly + left HEV support hand riding along the magazine tube
  const shotgunPump = new THREE.Group();
  const shPump = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.17, 14), gripMat);
  shPump.rotation.x = Math.PI / 2;
  shPump.position.set(0.25, -0.248, -0.6);
  shotgunPump.add(shPump);
  for (let i = 0; i < 6; i++) {
    const pRing = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.004, 6, 14), darkMetal);
    pRing.position.set(0.25, -0.248, -0.535 - i * 0.026);
    shotgunPump.add(pRing);
  }
  shotgunPump.add(buildHevLeftHand(hevOrange, gripMat, steelMat, 0.195, -0.268, -0.61, 0.1, 0.62, -0.18));

  const shStockBar = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.34), steelMat);
  shStockBar.position.set(0.25, -0.132, -0.4);
  // Iconic SPAS-12 folded overhead skeletonized hook buttstock
  const shHook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12, Math.PI), steelMat);
  shHook.position.set(0.25, -0.116, -0.58);
  shHook.rotation.x = Math.PI / 2;
  const shGrip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.148, 0.074), gripMat);
  shGrip.position.set(0.25, -0.312, -0.33);
  shGrip.rotation.x = 0.28;
  const shBead = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), amberGlowMat);
  shBead.position.set(0.25, -0.128, -0.86);
  // Machined brass charging bolt handle & twin receiver pin fasteners
  const shCharge = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.036, 8), brassMat);
  shCharge.rotation.z = Math.PI / 2;
  shCharge.position.set(0.308, -0.196, -0.43);
  for (const pz of [-0.36, -0.52]) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.104, 8), stainlessMat);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(0.25, -0.23, pz);
    shotgun.add(pin);
  }
  shotgun.add(
    shReceiver,
    shSidePlate,
    shShieldBase,
    shBarrel,
    shTube,
    shClamp,
    shotgunPump,
    shStockBar,
    shHook,
    shGrip,
    shBead,
    shCharge,
    buildHevHand(hevOrange, gripMat, steelMat, 0.26, -0.3, -0.32, 0.22, -0.12)
  );

  // ── 5. Combine AR2 Pulse Rifle (Two-handed + spinning dark-energy gyro ring!) ──
  const ar2 = new THREE.Group();
  const aHull = new THREE.Mesh(rbox(0.09, 0.118, 0.48, 0.018), combineAlloy);
  aHull.position.set(0.25, -0.205, -0.53);
  const aRail = new THREE.Mesh(rbox(0.054, 0.03, 0.54, 0.008), stainlessMat);
  aRail.position.set(0.25, -0.13, -0.57);
  // Diegetic glowing top cyan energy charge bar + glowing side cooling louvers on AR2
  const aChargeBar = new THREE.Mesh(rbox(0.022, 0.008, 0.18, 0.003), cyanGlowMat);
  aChargeBar.position.set(0.25, -0.112, -0.48);
  ar2.add(aChargeBar);
  for (let i = 0; i < 4; i++) {
    const ventGlow = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.01, 0.018), cyanGlowMat);
    ventGlow.position.set(0.25, -0.196, -0.41 - i * 0.036);
    ar2.add(ventGlow);
  }
  for (let i = 0; i < 7; i++) {
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 14), darkMetal);
    fin.rotation.x = Math.PI / 2;
    fin.position.set(0.25, -0.185, -0.71 - i * 0.03);
    ar2.add(fin);
  }
  const aBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.26, 14), darkMetal);
  aBarrel.rotation.x = Math.PI / 2;
  aBarrel.position.set(0.25, -0.185, -0.82);
  const aTipRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 10, 18), cyanGlowMat);
  aTipRing.position.set(0.25, -0.185, -0.94);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const stab = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.09), stainlessMat);
    stab.position.set(0.25 + Math.cos(a) * 0.034, -0.185 + Math.sin(a) * 0.034, -0.91);
    ar2.add(stab);
  }
  const ar2Core = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 14), cyanGlowMat);
  ar2Core.position.set(0.25, -0.175, -0.56);
  const ar2CoreRing = new THREE.Group();
  ar2CoreRing.position.set(0.25, -0.175, -0.56);
  const aCageInner = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.006, 8, 18), stainlessMat);
  const aCageGyro = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.004, 8, 18), cyanGlowMat);
  aCageGyro.rotation.x = Math.PI / 3;
  ar2CoreRing.add(aCageInner, aCageGyro);
  const aTubeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.205, -0.22, -0.38),
    new THREE.Vector3(0.19, -0.19, -0.56),
    new THREE.Vector3(0.21, -0.185, -0.78),
  ]);
  const aTube = new THREE.Mesh(new THREE.TubeGeometry(aTubeCurve, 16, 0.009, 8, false), cyanGlowMat);
  // Rotating side dark-energy pulse drum magazine
  const ar2MagDrum = new THREE.Group();
  ar2MagDrum.position.set(0.185, -0.22, -0.45);
  ar2MagDrum.rotation.z = 0.28;
  const aMag = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 14), darkMetal);
  const aMagBand = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.004, 6, 14), cyanGlowMat);
  aMagBand.rotation.x = Math.PI / 2;
  ar2MagDrum.add(aMag, aMagBand);
  // 3 glowing pulse capacitor coils under upper rail
  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0035, 6, 12), cyanGlowMat);
    coil.position.set(0.25, -0.148, -0.42 - i * 0.06);
    coil.rotation.x = Math.PI / 2;
    ar2.add(coil);
  }
  const aGrip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.142, 0.07), gripMat);
  aGrip.position.set(0.25, -0.295, -0.36);
  aGrip.rotation.x = 0.22;
  ar2.add(
    aHull,
    aRail,
    aBarrel,
    aTipRing,
    ar2Core,
    ar2CoreRing,
    aTube,
    ar2MagDrum,
    aGrip,
    buildHevHand(hevOrange, gripMat, steelMat, 0.26, -0.285, -0.35, 0.16, -0.12),
    buildHevLeftHand(hevOrange, gripMat, steelMat, 0.185, -0.255, -0.63, 0.1, 0.6, -0.22)
  );

  // ── 6. Gravity Gun (Two-handed + articulated opening prongs + twin counter-rotating energy rings) ──
  const gravitygun = new THREE.Group();
  const lathePts = [
    new THREE.Vector2(0.052, -0.18),
    new THREE.Vector2(0.088, -0.16),
    new THREE.Vector2(0.095, -0.09),
    new THREE.Vector2(0.082, -0.04),
    new THREE.Vector2(0.092, 0.04),
    new THREE.Vector2(0.078, 0.12),
    new THREE.Vector2(0.068, 0.16),
  ];
  const gReactor = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 24), hevOrange);
  gReactor.rotation.x = Math.PI / 2;
  gReactor.position.set(0.27, -0.23, -0.46);
  const gCollar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.017, 10, 24), darkMetal);
  gCollar.position.set(0.27, -0.23, -0.61);
  const gBrassRing = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.008, 8, 22), brassMat);
  gBrassRing.position.set(0.27, -0.23, -0.52);
  // Machined copper electromagnetic induction coils & dual side amber pressure gauges
  for (let i = 0; i < 3; i++) {
    const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.009, 8, 22), copperMat);
    cRing.position.set(0.27, -0.23, -0.37 - i * 0.048);
    gravitygun.add(cRing);
  }
  for (const side of [-1, 1]) {
    const gauge = new THREE.Mesh(rbox(0.016, 0.024, 0.1, 0.004), amberGlowMat);
    gauge.position.set(0.27 + side * 0.098, -0.205, -0.45);
    gravitygun.add(gauge);
  }

  const gravGlow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.056, 1), amberGlowMat);
  gravGlow.position.set(0.27, -0.23, -0.67);
  const gravOuterRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.0055, 8, 22), amberGlowMat);
  gravOuterRing.position.set(0.27, -0.23, -0.67);
  gravOuterRing.rotation.y = Math.PI / 4;
  gravitygun.add(gReactor, gCollar, gBrassRing, gravGlow, gravOuterRing);

  // 3 articulated claw pivots oriented radially so rotation.x flares them open!
  const gravProngs: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const radialPivot = new THREE.Group();
    radialPivot.position.set(0.27, -0.23, -0.6);
    radialPivot.rotation.z = angle;

    const hinge = new THREE.Group();
    hinge.position.set(0.088, 0, 0);
    const clawCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.02),
      new THREE.Vector3(0.042, 0, -0.1),
      new THREE.Vector3(0.006, 0, -0.22),
      new THREE.Vector3(-0.028, 0, -0.27),
    ]);
    const claw = new THREE.Mesh(new THREE.TubeGeometry(clawCurve, 18, 0.015, 10, false), stainlessMat);
    const conduit = new THREE.Mesh(new THREE.TubeGeometry(clawCurve, 14, 0.0055, 6, false), amberGlowMat);
    conduit.position.set(-0.013, 0, 0);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.044), darkMetal);
    bracket.position.set(0, 0, -0.01);
    hinge.add(claw, conduit, bracket);
    radialPivot.add(hinge);
    gravitygun.add(radialPivot);
    gravProngs.push(hinge);
  }
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.27, -0.15, -0.36),
    new THREE.Vector3(0.27, -0.095, -0.42),
    new THREE.Vector3(0.27, -0.095, -0.52),
    new THREE.Vector3(0.27, -0.15, -0.57),
  ]);
  const gHandle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 16, 0.013, 8, false), darkMetal);
  const gGrip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.145, 0.072), gripMat);
  gGrip.position.set(0.27, -0.34, -0.36);
  gGrip.rotation.x = 0.2;
  // Twin braided side power cables feeding Zero-Point emitter
  for (const side of [-1, 1]) {
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.27 + side * 0.078, -0.27, -0.36),
      new THREE.Vector3(0.27 + side * 0.112, -0.25, -0.48),
      new THREE.Vector3(0.27 + side * 0.088, -0.23, -0.6),
    ]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 14, 0.0085, 8, false), gripMat);
    gravitygun.add(cable);
  }
  gravitygun.add(
    gHandle,
    gGrip,
    buildHevHand(hevOrange, gripMat, steelMat, 0.28, -0.32, -0.35, 0.16, -0.12),
    buildHevLeftHand(hevOrange, gripMat, steelMat, 0.165, -0.24, -0.5, 0.08, 0.55, -0.3)
  );

  // Multi-layered 3D muzzle flash star attached to muzzlePoint
  const muzzleFlash = new THREE.Group();
  const flashOuterMat = new THREE.MeshBasicMaterial({
    color: 0xffa62b,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const flashInnerMat = new THREE.MeshBasicMaterial({
    color: 0xfffbe6,
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
  });
  const f1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), flashOuterMat);
  f1.scale.set(0.38, 1.55, 0.38);
  const f2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), flashOuterMat);
  f2.scale.set(1.55, 0.38, 0.38);
  const f3 = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), flashInnerMat);
  f3.rotation.z = Math.PI / 4;
  f3.scale.set(0.85, 0.85, 1.45);
  muzzleFlash.add(f1, f2, f3);
  muzzleFlash.visible = false;

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0.25, -0.17, -0.92);
  muzzlePoint.add(muzzleFlash);

  root.add(crowbar, pistol, smg, shotgun, ar2, gravitygun, muzzlePoint);

  return {
    root,
    models: { crowbar, pistol, smg, shotgun, ar2, gravitygun },
    muzzlePoint,
    muzzleFlash,
    gravGlow,
    gravOuterRing,
    gravProngs,
    ar2Core,
    ar2CoreRing,
    ar2MagDrum,
    pistolSlide,
    pistolHammer,
    shotgunPump,
  };
}

/**
 * High-detail Combine Overwatch Soldier & Combine Elite variant (white ceramic armor,
 * glowing crimson cyclops visor, dorsal oxygen hoses, and muzzle flash star).
 */
export function buildCombineModel(
  tex?: ProceduralTextureSet,
  isElite = false
): {
  group: THREE.Group;
  muzzle: THREE.Vector3;
  eyeGlow: THREE.Mesh;
  rifleFlash: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  armorMat: THREE.MeshStandardMaterial;
  baseArmorHex: number;
} {
  const group = new THREE.Group();
  const baseArmorHex = isElite ? 0xf1f5f9 : 0x3b4d5e;
  const armorMat = new THREE.MeshStandardMaterial({
    color: baseArmorHex,
    map: tex?.combineArmor,
    normalMap: tex?.combineArmorNormal ?? tex?.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: isElite ? 0.24 : 0.38,
    metalness: isElite ? 0.44 : 0.62,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: isElite ? 0x15181d : 0x181c22,
    roughness: 0.9,
    metalness: 0.05,
  });
  const helmMat = new THREE.MeshPhysicalMaterial({
    color: isElite ? 0xf8fafc : 0xe6ecf2,
    roughness: isElite ? 0.18 : 0.28,
    metalness: 0.5,
    clearcoat: isElite ? 0.85 : 0.45,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isElite ? 0x991b1b : 0x475569,
    roughness: 0.4,
    metalness: 0.55,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: isElite ? 0xff4d4d : 0x7dd3fc,
    emissive: isElite ? 0xef4444 : 0x0ea5e9,
    emissiveIntensity: isElite ? 3.8 : 3.0,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    normalMap: tex?.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.28,
    metalness: 0.88,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.72, metalness: 0.22 });

  if (tex) addContactShadow(group, tex, 0.76, 0.02);

  const buildLeg = (side: number) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.52, 4, 8), clothMat);
    leg.position.set(side * 0.145, 0.46, 0);
    const knee = new THREE.Mesh(rbox(0.14, 0.145, 0.145, 0.032), armorMat);
    knee.position.set(0, -0.05, 0.08);
    const shin = new THREE.Mesh(rbox(0.145, 0.28, 0.155, 0.03), armorMat);
    shin.position.set(0, -0.24, 0.02);
    const boot = new THREE.Mesh(rbox(0.175, 0.145, 0.285, 0.032), bootMat);
    boot.position.set(0, -0.39, 0.05);
    leg.add(knee, shin, boot);
    return leg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const belt = new THREE.Mesh(rbox(0.56, 0.14, 0.34, 0.032), bootMat);
  belt.position.set(0, 0.82, 0);
  for (const px of [-0.22, 0.22]) {
    const pouch = new THREE.Mesh(rbox(0.105, 0.135, 0.125, 0.022), armorMat);
    pouch.position.set(px, 0.82, 0.18);
    group.add(pouch);
  }

  const torso = new THREE.Mesh(rbox(0.54, 0.64, 0.3, 0.055), armorMat);
  torso.position.set(0, 1.18, 0);
  const chestPlate = new THREE.Mesh(rbox(0.58, 0.42, 0.35, 0.05), clothMat);
  chestPlate.position.set(0, 1.24, 0.02);
  const emblem = new THREE.Mesh(rbox(0.18, 0.22, 0.37, 0.03), accentMat);
  emblem.position.set(0, 1.28, 0.02);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.12, 14), armorMat);
  collar.position.set(0, 1.5, 0);
  const backPack = new THREE.Mesh(rbox(0.38, 0.48, 0.19, 0.042), armorMat);
  backPack.position.set(0, 1.22, -0.22);
  // Glowing dorsal suit power cell bars & tactical chest radio unit
  for (const bx of [-0.08, 0.08]) {
    const cell = new THREE.Mesh(rbox(0.055, 0.22, 0.04, 0.012), eyeMat);
    cell.position.set(bx, 1.24, -0.32);
    group.add(cell);
  }
  const radio = new THREE.Mesh(rbox(0.11, 0.15, 0.06, 0.016), gunMat);
  radio.position.set(-0.2, 1.38, 0.19);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, isElite ? 0.56 : 0.46, 6), gunMat);
  antenna.position.set(-0.14, isElite ? 1.67 : 1.62, -0.26);
  const boomMic = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 6), gunMat);
  boomMic.rotation.x = Math.PI / 2.2;
  boomMic.position.set(0.16, 1.62, 0.16);
  group.add(radio, boomMic);
  // Dual dorsal oxygen breathing hoses curving from pack to respirator
  for (const side of [-1, 1]) {
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.14, 1.38, -0.24),
      new THREE.Vector3(side * 0.22, 1.56, -0.1),
      new THREE.Vector3(side * 0.14, 1.59, 0.14),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 12, 0.018, 6, false), bootMat);
    group.add(hose);
  }
  const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(isElite ? 0.175 : 0.16, 12, 10), isElite ? accentMat : armorMat);
  pauldronL.scale.set(1.0, 0.85, 1.15);
  pauldronL.position.set(-0.35, 1.4, 0);
  const pauldronR = pauldronL.clone();
  pauldronR.position.x = 0.35;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.215, 16, 14), helmMat);
  head.scale.set(0.95, 1.08, 1.05);
  head.position.set(0, 1.69, 0);
  if (isElite) {
    // Sleek Elite central helmet fin/crest
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.32), accentMat);
    crest.position.set(0, 1.84, -0.02);
    group.add(crest);
  }
  const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.16, 10), gunMat);
  mask.rotation.x = Math.PI / 2;
  mask.position.set(0, 1.6, 0.17);
  const filterL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 8), gunMat);
  filterL.rotation.z = Math.PI / 2.2;
  filterL.position.set(-0.13, 1.59, 0.14);
  const filterR = filterL.clone();
  filterR.position.x = 0.13;
  filterR.rotation.z = -Math.PI / 2.2;

  let eyeGlow: THREE.Mesh;
  if (isElite) {
    // Iconic single crimson cyclops optic!
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 16), gunMat);
    bezel.position.set(0, 1.71, 0.195);
    eyeGlow = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), eyeMat);
    eyeGlow.position.set(0, 1.71, 0.19);
    group.add(bezel);
  } else {
    eyeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.052, 0.07), eyeMat);
    eyeGlow.position.set(0, 1.71, 0.185);
    const lensBridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.07, 0.085), gunMat);
    lensBridge.position.set(0, 1.71, 0.19);
    group.add(lensBridge);
  }

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.38, 4, 8), armorMat);
  leftArm.position.set(-0.32, 1.18, 0.18);
  leftArm.rotation.set(-0.85, 0, 0.35);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.38, 4, 8), armorMat);
  rightArm.position.set(0.35, 1.18, 0.15);
  rightArm.rotation.set(-1.15, 0, -0.1);

  // Sculpted mini AR2 pulse rifle with barrel shroud, glowing charge bar, foregrip & emitter ring
  const rifle = new THREE.Mesh(rbox(0.088, 0.118, 0.56, 0.02), gunMat);
  rifle.position.set(0.28, 1.2, 0.38);
  const rifleBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.38, 10), gunMat);
  rifleBarrel.rotation.x = Math.PI / 2;
  rifleBarrel.position.set(0.28, 1.21, 0.72);
  const rifleRing = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12), eyeMat);
  rifleRing.position.set(0.28, 1.21, 0.89);
  const rifleGrip = new THREE.Mesh(rbox(0.05, 0.16, 0.08, 0.012), bootMat);
  rifleGrip.position.set(0.28, 1.1, 0.26);
  const rifleFore = new THREE.Mesh(rbox(0.044, 0.12, 0.055, 0.01), bootMat);
  rifleFore.position.set(0.28, 1.11, 0.52);
  const rifleBar = new THREE.Mesh(rbox(0.032, 0.022, 0.22, 0.006), eyeMat);
  rifleBar.position.set(0.28, 1.275, 0.42);
  const rifleCore = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), eyeMat);
  rifleCore.position.set(0.28, 1.22, 0.45);
  group.add(rifleBarrel, rifleRing, rifleGrip, rifleFore, rifleBar);

  const rifleFlash = new THREE.Group();
  const rfMat = new THREE.MeshBasicMaterial({
    color: isElite ? 0xf87171 : 0x7dd3fc,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const rf1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), rfMat);
  rf1.scale.set(0.4, 1.5, 0.4);
  const rf2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), rfMat);
  rf2.scale.set(1.5, 0.4, 0.4);
  rifleFlash.add(rf1, rf2);
  rifleFlash.position.set(0.28, 1.2, 0.94);
  rifleFlash.visible = false;

  group.add(
    leftLeg,
    rightLeg,
    belt,
    torso,
    chestPlate,
    emblem,
    collar,
    backPack,
    antenna,
    pauldronL,
    pauldronR,
    head,
    mask,
    filterL,
    filterR,
    eyeGlow,
    leftArm,
    rightArm,
    rifle,
    rifleCore,
    rifleFlash
  );
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshBasicMaterial)) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return {
    group,
    muzzle: new THREE.Vector3(0.28, 1.2, 0.9),
    eyeGlow,
    rifleFlash,
    leftLeg,
    rightLeg,
    armorMat,
    baseArmorHex,
  };
}

/**
 * Headcrab alien jumper (wet clearcoat organic carapace, dorsal crest, dark fangs, articulated legs).
 */
export function buildHeadcrabModel(tex?: ProceduralTextureSet): {
  group: THREE.Group;
  legs: THREE.Mesh[];
  bodyMat: THREE.MeshStandardMaterial;
  baseColorHex: number;
} {
  const group = new THREE.Group();
  const baseColorHex = 0xe8d5c2;
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: baseColorHex,
    map: tex?.headcrabSkin,
    normalMap: tex?.headcrabNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.42,
    metalness: 0.04,
    clearcoat: 0.65,
    clearcoatRoughness: 0.24,
  });
  const underMat = new THREE.MeshStandardMaterial({ color: 0x732824, roughness: 0.58, metalness: 0.05 });
  const clawMat = new THREE.MeshStandardMaterial({ color: 0x261a17, roughness: 0.35, metalness: 0.28 });

  if (tex) addContactShadow(group, tex, 0.58, 0.02);

  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), bodyMat);
  shell.scale.set(1.04, 0.72, 1.26);
  shell.position.set(0, 0.3, 0);
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), bodyMat);
  hump.scale.set(0.92, 0.86, 1.18);
  hump.position.set(0, 0.41, -0.08);
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.42), underMat);
  crest.position.set(0, 0.48, -0.04);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), underMat);
  belly.scale.set(0.9, 0.45, 0.95);
  belly.position.set(0, 0.16, 0.02);
  const fangL = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.15, 6), clawMat);
  fangL.rotation.x = Math.PI - 0.18;
  fangL.position.set(-0.08, 0.14, 0.27);
  const fangR = fangL.clone();
  fangR.position.x = 0.08;
  // Subtle organic dorsal nodules & underside maw rim
  for (const [nx, ny, nz] of [
    [-0.1, 0.45, -0.05],
    [0.1, 0.45, -0.05],
    [0, 0.42, 0.14],
  ]) {
    const nodule = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), underMat);
    nodule.position.set(nx, ny, nz);
    group.add(nodule);
  }
  const mawRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 6, 12), underMat);
  mawRing.rotation.x = Math.PI / 2;
  mawRing.position.set(0, 0.09, 0.06);
  group.add(shell, hump, crest, belly, fangL, fangR, mawRing);

  const legs: THREE.Mesh[] = [];
  const legOffsets: Array<[number, number, number, number]> = [
    [-0.25, 0.24, 0.22, -0.45],
    [0.25, 0.24, 0.22, 0.45],
    [-0.27, 0.2, -0.2, -0.55],
    [0.27, 0.2, -0.2, 0.55],
  ];
  legOffsets.forEach(([x, y, z, rz]) => {
    const femur = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.24, 4, 8), bodyMat);
    femur.position.set(x, y, z);
    femur.rotation.z = -rz;
    femur.rotation.x = z > 0 ? -0.35 : 0.35;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), underMat);
    knee.position.set(x < 0 ? -0.04 : 0.04, -0.1, 0);
    const tibia = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.28, 6), clawMat);
    tibia.rotation.x = Math.PI;
    tibia.position.set(x < 0 ? -0.09 : 0.09, -0.2, 0);
    femur.add(knee, tibia);
    legs.push(femur);
    group.add(femur);
  });

  group.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshBasicMaterial)) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group, legs, bodyMat, baseColorHex };
}

/**
 * Combine Sentry Turret (bolted tripod pads, armored ceramic shields, rear ammo drum,
 * twin barrels, crimson laser sightline + volumetric translucent scanning cone).
 */
export function buildTurretModel(tex?: ProceduralTextureSet): {
  group: THREE.Group;
  eyeMat: THREE.MeshStandardMaterial;
  hullMat: THREE.MeshStandardMaterial;
  laserLine: THREE.Line;
  laserCone: THREE.Mesh;
  ammoDrum: THREE.Mesh;
  baseHullHex: number;
} {
  const group = new THREE.Group();
  const baseHullHex = 0xe8eff6;
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: baseHullHex,
    map: tex?.combineArmor,
    normalMap: tex?.combineArmorNormal ?? tex?.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.58, 0.58),
    roughness: 0.22,
    metalness: 0.54,
    clearcoat: 0.72,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.36, metalness: 0.88 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xff5a5a,
    emissive: 0xdc2626,
    emissiveIntensity: 3.6,
  });

  if (tex) addContactShadow(group, tex, 0.72, 0.02);

  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 1.08, 10), darkMat);
    leg.position.set(Math.sin(a) * 0.29, 0.48, Math.cos(a) * 0.29);
    leg.rotation.z = -Math.sin(a) * 0.36;
    leg.rotation.x = Math.cos(a) * 0.36;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.04, 10), hullMat);
    pad.position.set(Math.sin(a) * 0.48, 0.02, Math.cos(a) * 0.48);
    group.add(leg, pad);
  }
  const collarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.14, 12), darkMat);
  collarBase.position.set(0, 0.9, 0);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 0.6, 12), darkMat);
  stem.position.set(0, 0.72, 0);
  const head = new THREE.Mesh(rbox(0.34, 0.48, 0.58, 0.055), hullMat);
  head.position.set(0, 1.32, 0.06);
  const shieldL = new THREE.Mesh(rbox(0.072, 0.58, 0.46, 0.025), hullMat);
  shieldL.position.set(-0.22, 1.3, 0.12);
  shieldL.rotation.y = 0.22;
  const shieldR = shieldL.clone();
  shieldR.position.x = 0.22;
  shieldR.rotation.y = -0.22;
  const topFin = new THREE.Mesh(rbox(0.06, 0.16, 0.34, 0.018), darkMat);
  topFin.position.set(0, 1.62, -0.02);
  group.add(topFin);
  // Reinforced diamond-plate anchor ring under tripod legs
  const anchorRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.47, 0.024, 6, 18),
    darkMat
  );
  anchorRing.rotation.x = Math.PI / 2;
  anchorRing.position.y = 0.04;
  group.add(anchorRing);
  // Rear cylindrical ammo drum + feed chute into twin barrels
  const ammoDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 14), darkMat);
  ammoDrum.rotation.z = Math.PI / 2;
  ammoDrum.position.set(0, 1.28, -0.3);
  const feedChute = new THREE.Mesh(rbox(0.12, 0.08, 0.26, 0.015), darkMat);
  feedChute.position.set(0, 1.26, -0.14);
  group.add(feedChute);
  for (const bx of [-0.06, 0.06]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.5, 12), darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(bx, 1.24, 0.44);
    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.075, 8), hullMat);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(bx, 1.24, 0.69);
    group.add(barrel, brake);
  }
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.015, 8, 16), darkMat);
  bezel.position.set(0, 1.39, 0.34);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), eyeMat);
  eye.position.set(0, 1.39, 0.34);

  const laserGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 1.39, 0.38),
    new THREE.Vector3(0, 1.39, 12),
  ]);
  const laserMat = new THREE.LineBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.65 });
  const laserLine = new THREE.Line(laserGeo, laserMat);

  // Subtle volumetric red scanning cone
  const coneGeo = new THREE.ConeGeometry(1.5, 9.5, 16, 1, true);
  coneGeo.translate(0, -4.75, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const laserCone = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.085,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  laserCone.position.set(0, 1.39, 0.38);

  group.add(collarBase, stem, head, shieldL, shieldR, ammoDrum, bezel, eye, laserLine, laserCone);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshBasicMaterial)) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group, eyeMat, hullMat, laserLine, laserCone, ammoDrum, baseHullHex };
}

/**
 * Explosive Red Steel Barrel (LatheGeometry ribbed drum + tangent normal map + bung caps).
 */
export function buildBarrelMesh(tex: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.39, 0.0),
    new THREE.Vector2(0.39, 0.04),
    new THREE.Vector2(0.37, 0.06),
    new THREE.Vector2(0.37, 0.34),
    new THREE.Vector2(0.4, 0.37),
    new THREE.Vector2(0.37, 0.4),
    new THREE.Vector2(0.37, 0.72),
    new THREE.Vector2(0.4, 0.75),
    new THREE.Vector2(0.37, 0.78),
    new THREE.Vector2(0.37, 1.08),
    new THREE.Vector2(0.39, 1.11),
    new THREE.Vector2(0.36, 1.12),
    new THREE.Vector2(0.0, 1.09),
  ];
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 28),
    new THREE.MeshPhysicalMaterial({
      map: tex.barrelRed,
      normalMap: tex.barrelRedNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.4,
      metalness: 0.64,
      clearcoat: 0.28,
    })
  );
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.35, metalness: 0.88 });
  const bung1 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 10), capMat);
  bung1.position.set(0.16, 1.11, 0.08);
  const bung2 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.035, 8), capMat);
  bung2.position.set(-0.18, 1.108, -0.09);

  addContactShadow(g, tex, 0.64, 0.015);
  g.add(body, bung1, bung2);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshBasicMaterial)) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

/**
 * Wooden Supply Crate with iron corner brackets & real RGB normal map.
 */
export function buildCrateMesh(tex: ProceduralTextureSet, size = 1.0): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.crateWood,
    normalMap: tex.crateWoodNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.84,
    metalness: 0.06,
  });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.52, metalness: 0.82 });
  const core = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), woodMat);
  g.add(core);
  const half = size * 0.5;
  const bSize = size * 0.14;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(bSize, bSize, bSize), ironMat);
        bracket.position.set(
          sx * (half - bSize * 0.42),
          sy * (half - bSize * 0.42),
          sz * (half - bSize * 0.42)
        );
        g.add(bracket);
      }
    }
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

export function buildPickupMesh(kind: 'medkit' | 'battery' | 'ammo'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'medkit') {
    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.4, 0.22),
      new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.26, metalness: 0.1, clearcoat: 0.7 })
    );
    const crossMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.95,
    });
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.24, 0.25), crossMat);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.095, 0.25), crossMat);
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.018, 6, 12, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.8 })
    );
    handle.position.y = 0.2;
    g.add(shell, crossV, crossH, handle);
  } else if (kind === 'battery') {
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.48, 16),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.9,
        roughness: 0.16,
        metalness: 0.55,
        clearcoat: 0.85,
      })
    );
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.88 });
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.075, 16), capMat);
    capTop.position.y = 0.25;
    const capBot = capTop.clone();
    capBot.position.y = -0.25;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.195, 0.016, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 2.6 })
    );
    ring.rotation.x = Math.PI / 2;
    g.add(core, capTop, capBot, ring);
  } else {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.32, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x3b5919, roughness: 0.48, metalness: 0.48 })
    );
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.06, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x2a4012, roughness: 0.48, metalness: 0.52 })
    );
    lid.position.y = 0.16;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.065, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.65 })
    );
    const claspL = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.1, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xd4a442, roughness: 0.3, metalness: 0.88 })
    );
    claspL.position.set(-0.18, 0.12, 0.18);
    const claspR = claspL.clone();
    claspR.position.x = 0.18;
    g.add(box, lid, stripe, claspL, claspR);
  }
  g.position.y = 0.55;
  return g;
}

/**
 * Architectural cast-iron streetlamp with plinth base, swan-neck arm, hooded fixture,
 * and subtle additive volumetric warm glow cone at night.
 */
export function buildStreetLamp(isNight = false, tex?: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x232931, roughness: 0.45, metalness: 0.78 });
  if (tex) addContactShadow(g, tex, 0.65, 0.015);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.85, 8), ironMat);
  plinth.position.y = 0.425;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 12), ironMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.86;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 5.1, 10), ironMat);
  pole.position.y = 3.4;
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 5.85, 0),
    new THREE.Vector3(0.2, 6.3, 0),
    new THREE.Vector3(0.65, 6.4, 0),
    new THREE.Vector3(1.0, 6.18, 0),
  ]);
  const arm = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 14, 0.048, 8, false), ironMat);
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 8), ironMat);
  hood.position.set(1.0, 6.12, 0);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: isNight ? 0xf59e0b : 0xfde68a,
      emissiveIntensity: isNight ? 4.2 : 1.3,
    })
  );
  bulb.position.set(1.0, 5.98, 0);
  g.add(plinth, collar, pole, arm, hood, bulb);
  if (isNight) {
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 5.9, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.07,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    beam.position.set(1.0, 2.98, 0);
    g.add(beam);
  }
  return g;
}

/**
 * Iconic City 17 Combine Armored Personnel Carrier (APC) composite cover prop.
 */
export function buildCombineApc(tex: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0x26323d,
    normalMap: tex.citadelMetalNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.34,
    metalness: 0.82,
    clearcoat: 0.35,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x161c22, roughness: 0.55, metalness: 0.72 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.92, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x5c6b7a, roughness: 0.3, metalness: 0.88 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    emissive: 0x0369a1,
    emissiveIntensity: 0.65,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 3.2,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 3.6,
  });

  addContactShadow(g, tex, 2.6, 0.02, 0.95, 1.55);

  // Extruded sloped armored APC side profile
  const shape = new THREE.Shape();
  shape.moveTo(-2.7, 0.55);
  shape.lineTo(2.7, 0.55);
  shape.lineTo(2.7, 1.25);
  shape.lineTo(1.7, 2.15);
  shape.lineTo(-1.8, 2.25);
  shape.lineTo(-2.65, 1.55);
  shape.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 2.35,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  hullGeo.translate(0, 0, -1.175);
  hullGeo.rotateY(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  g.add(hull);

  // Armored wheels + hubs
  for (const wx of [-1.24, 1.24]) {
    for (const wz of [-1.55, 1.45]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.36, 18), rubberMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.56, wz);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.4, 12), rimMat);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(wx, 0.56, wz);
      g.add(wheel, rim);
    }
  }

  // Front armored windshield slit + bullbar bumper + glowing headlights
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.36, 0.14), glassMat);
  windshield.position.set(0, 1.82, -2.14);
  windshield.rotation.x = 0.68;
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.26, 0.34), trimMat);
  bumper.position.set(0, 0.72, -2.85);
  for (const hx of [-0.9, 0.9]) {
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headMat);
    headlight.position.set(hx, 1.05, -2.74);
    g.add(headlight);
  }

  // Roof turret cupola + cyan Overwatch strobe beacon
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.38, 12), trimMat);
  cupola.position.set(0, 2.42, 0.2);
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.45, 10), rimMat);
  gun.rotation.x = Math.PI / 2;
  gun.position.set(0, 2.46, -0.7);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), beaconMat);
  beacon.position.set(0.75, 2.38, 1.05);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.54, 0.14, 2.4),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0284c7, emissiveIntensity: 0.75 })
  );
  stripe.position.set(0, 1.38, -0.1);

  g.add(windshield, bumper, cupola, gun, beacon, stripe);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshBasicMaterial)) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

/**
 * Authentic sloped concrete Jersey Barrier with extruded cross-section and hazard top strip.
 */
export function buildJerseyBarrier(tex: ProceduralTextureSet, length = 5.5): THREE.Group {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({
    map: tex.concreteWall,
    normalMap: tex.concreteWallNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.9,
    metalness: 0.05,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: tex.hazardStripe,
    roughness: 0.72,
    metalness: 0.18,
  });
  const shape = new THREE.Shape();
  shape.moveTo(-0.46, 0);
  shape.lineTo(0.46, 0);
  shape.lineTo(0.42, 0.25);
  shape.lineTo(0.24, 0.88);
  shape.lineTo(0.19, 1.52);
  shape.lineTo(-0.19, 1.52);
  shape.lineTo(-0.24, 0.88);
  shape.lineTo(-0.42, 0.25);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  geo.translate(0, 0, -length / 2);
  geo.rotateY(Math.PI / 2);
  const body = new THREE.Mesh(geo, concreteMat);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(length + 0.04, 0.22, 0.42), hazardMat);
  cap.position.set(0, 1.62, 0);
  g.add(body, cap);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

/**
 * Wall-mounted Combine Overwatch surveillance monitor with glowing procedural screen texture.
 */
export function buildCombineMonitor(tex: ProceduralTextureSet, width = 2.8, height = 1.75): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.42, metalness: 0.82 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, height + 0.24, 0.18), frameMat);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      map: tex.combineScreen,
      emissiveMap: tex.combineScreen,
      emissive: 0xbae6fd,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.1,
    })
  );
  screen.position.z = 0.1;
  g.add(frame, screen);
  return g;
}

/**
 * Flying Combine Manhack razor-blade drone enemy (gimbal core, glowing crimson eye,
 * high-speed spinning dual saw blades with 6 sharp teeth).
 */
export function buildManhackModel(tex?: ProceduralTextureSet): {
  group: THREE.Group;
  blades: THREE.Group;
  hullMat: THREE.MeshStandardMaterial;
  baseHullHex: number;
} {
  const group = new THREE.Group();
  const baseHullHex = 0x26323f;
  const hullMat = new THREE.MeshStandardMaterial({
    color: baseHullHex,
    normalMap: tex?.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.32,
    metalness: 0.86,
  });
  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd1dae3,
    roughness: 0.18,
    metalness: 0.96,
    clearcoat: 0.45,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xff4d4d,
    emissive: 0xef4444,
    emissiveIntensity: 3.8,
  });

  // Armored core sphere + tail thruster fin + glowing crimson optic
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), hullMat);
  core.scale.set(0.95, 0.82, 1.35);
  const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 8, 18), hullMat);
  shroud.rotation.x = Math.PI / 2;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.32), hullMat);
  tail.position.set(0, 0.04, -0.34);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), eyeMat);
  eye.position.set(0, 0.02, 0.3);
  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.12, 10), bladeMat);
  vent.rotation.x = Math.PI / 2;
  vent.position.set(0, -0.02, -0.36);

  // High-speed spinning razor rotor blades
  const blades = new THREE.Group();
  blades.position.set(0, 0.08, 0.08);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10), bladeMat);
  blades.add(hub);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.42, 4), bladeMat);
    tooth.rotation.z = Math.PI / 2;
    tooth.rotation.y = a;
    tooth.position.set(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26);
    blades.add(tooth);
  }
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.012, 6, 22),
    new THREE.MeshBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.45 })
  );
  ring.rotation.x = Math.PI / 2;
  blades.add(ring);

  group.add(core, shroud, tail, eye, vent, blades);
  return { group, blades, hullMat, baseHullHex };
}

/**
 * Ambient Combine City Scanner drone patrolling high overhead with volumetric cyan searchlight cone.
 */
export function buildCityScanner(tex?: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x3b4958,
    normalMap: tex?.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.34,
    metalness: 0.84,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 3.6,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 12), hullMat);
  body.scale.set(0.85, 0.72, 1.45);
  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 1.0), hullMat);
  finL.position.set(-0.66, 0.12, -0.2);
  finL.rotation.z = 0.24;
  const finR = finL.clone();
  finR.position.x = 0.66;
  finR.rotation.z = -0.24;
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), lensMat);
  lens.position.set(0, -0.05, 0.86);
  const coneGeo = new THREE.ConeGeometry(4.8, 16, 18, 1, true);
  coneGeo.translate(0, -8, 0);
  coneGeo.rotateX(-Math.PI / 2.2);
  const searchCone = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.085,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  searchCone.position.set(0, -0.1, 0.9);
  g.add(body, finL, finR, lens, searchCone);
  return g;
}

/**
 * Tall vertical Combine Overwatch propaganda banner mounted on steel brackets.
 */
export function buildCombineBanner(tex: ProceduralTextureSet, width = 2.0, height = 5.2): THREE.Group {
  const g = new THREE.Group();
  const barMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.85 });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, width + 0.5, 8), barMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = height / 2;
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      map: tex.combineBanner,
      roughness: 0.78,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  );
  g.add(bar, cloth);
  return g;
}

/**
 * Iconic Half-Life 2 Headcrab Zombie (tattered dark citizen coat, bloody ribcage,
 * outstretched claw arms, and a latched organic Headcrab on its head!).
 */
export function buildZombieModel(tex?: ProceduralTextureSet): {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  coatMat: THREE.MeshStandardMaterial;
  baseCoatHex: number;
} {
  const group = new THREE.Group();
  const baseCoatHex = 0x3b4852;
  const coatMat = new THREE.MeshStandardMaterial({
    color: tex?.zombieCoat ? 0xdde3e8 : baseCoatHex,
    map: tex?.zombieCoat,
    normalMap: tex?.zombieCoatNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.9,
    metalness: 0.05,
  });
  const bloodMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0x3b0a0a,
    emissiveIntensity: 0.5,
    roughness: 0.44,
    metalness: 0.08,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xe6dac4,
    roughness: 0.68,
    metalness: 0.06,
  });
  const pantMat = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.92, metalness: 0.04 });
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xc99b72,
    map: tex?.headcrabSkin,
    normalMap: tex?.headcrabNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.45,
    clearcoat: 0.55,
  });

  if (tex) addContactShadow(group, tex, 0.72, 0.02);

  const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.52, 4, 8), pantMat);
  leftLeg.position.set(-0.15, 0.44, 0);
  const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.52, 4, 8), pantMat);
  rightLeg.position.set(0.15, 0.44, 0);

  const torso = new THREE.Mesh(rbox(0.5, 0.68, 0.3, 0.06), coatMat);
  torso.position.set(0, 1.15, 0);
  torso.rotation.x = 0.16;
  const chestGash = new THREE.Mesh(rbox(0.28, 0.38, 0.32, 0.04), bloodMat);
  chestGash.position.set(0, 1.16, 0.02);
  chestGash.rotation.x = 0.16;
  // Protruding exposed ribcage bones inside torn citizen chest cavity
  for (let r = 0; r < 4; r++) {
    const rib = new THREE.Mesh(rbox(0.22, 0.028, 0.06, 0.008), boneMat);
    rib.position.set(0, 1.05 + r * 0.068, 0.18 + r * 0.01);
    rib.rotation.x = 0.16;
    group.add(rib);
  }
  // Hanging tattered coat tails
  for (const sx of [-0.18, 0.18]) {
    const tail = new THREE.Mesh(rbox(0.14, 0.28, 0.04, 0.008), coatMat);
    tail.position.set(sx, 0.74, -0.14);
    tail.rotation.x = 0.18;
    group.add(tail);
  }

  // Outstretched lurching arms with bloody clawed hands
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.56, 4, 8), coatMat);
  leftArm.position.set(-0.34, 1.32, 0.28);
  leftArm.rotation.set(-1.35, 0.1, 0.2);
  const lHand = new THREE.Mesh(rbox(0.09, 0.09, 0.14, 0.02), bloodMat);
  lHand.position.set(0, -0.32, 0);
  leftArm.add(lHand);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.56, 4, 8), coatMat);
  rightArm.position.set(0.34, 1.28, 0.32);
  rightArm.rotation.set(-1.15, -0.1, -0.2);
  const rHand = new THREE.Mesh(rbox(0.09, 0.09, 0.14, 0.02), bloodMat);
  rHand.position.set(0, -0.32, 0);
  rightArm.add(rHand);

  // Latched Headcrab crowning the Zombie's shoulders with visible fang talons
  const crab = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), skinMat);
  crab.scale.set(1.05, 0.78, 1.25);
  crab.position.set(0, 1.68, 0.08);
  crab.rotation.x = 0.2;
  for (const sx of [-0.19, 0.19]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.22, 4, 6), skinMat);
    leg.position.set(sx, 1.56, 0.18);
    leg.rotation.z = sx < 0 ? 0.35 : -0.35;
    group.add(leg);
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.1, 6), boneMat);
    fang.rotation.x = Math.PI;
    fang.position.set(sx * 0.45, 1.52, 0.26);
    group.add(fang);
  }

  group.add(leftLeg, rightLeg, torso, chestGash, leftArm, rightArm, crab);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshBasicMaterial)) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group, leftLeg, rightLeg, leftArm, rightArm, coatMat, baseCoatHex };
}

/**
 * Towering City 17 Combine Strider biomechanical tripod silhouette for the skyline.
 */
export function buildStrider(tex?: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x3b444e,
    normalMap: tex?.combineArmorNormal ?? tex?.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.48,
    metalness: 0.68,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 3.4,
  });

  // Curved armored carapace dome + warp cannon underbelly
  const body = new THREE.Mesh(new THREE.SphereGeometry(4.4, 16, 12), hullMat);
  body.scale.set(0.85, 0.72, 1.65);
  body.position.set(0, 32, 0);
  const hump = new THREE.Mesh(new THREE.ConeGeometry(2.6, 8.5, 10), hullMat);
  hump.position.set(0, 34.5, -2.5);
  hump.rotation.x = -0.35;
  const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 9.5, 10), hullMat);
  cannon.rotation.x = Math.PI / 2;
  cannon.position.set(0, 29.2, 6.2);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 10), eyeMat);
  eye.position.set(0, 30.8, 6.8);

  // 3 long articulated biomechanical tripod legs
  const legAngles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
  for (const a of legAngles) {
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.sin(a) * 2.4, 31, Math.cos(a) * 2.8),
      new THREE.Vector3(Math.sin(a) * 9.5, 22, Math.cos(a) * 9.5),
      new THREE.Vector3(Math.sin(a) * 11.2, 9, Math.cos(a) * 11.2),
      new THREE.Vector3(Math.sin(a) * 9.6, 0, Math.cos(a) * 9.6),
    ]);
    const leg = new THREE.Mesh(new THREE.TubeGeometry(legCurve, 18, 0.62, 8, false), hullMat);
    g.add(leg);
  }
  g.add(body, hump, cannon, eye);
  return g;
}

/**
 * Shimmering translucent Combine hexagonal forcefield barrier gate.
 */
export function buildEnergyGate(tex: ProceduralTextureSet, width = 7.5, height = 4.2): THREE.Group {
  const g = new THREE.Group();
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x1e2833,
    normalMap: tex.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.36,
    metalness: 0.85,
  });
  for (const sx of [-width / 2, width / 2]) {
    const pylon = new THREE.Mesh(rbox(0.55, height + 0.4, 0.65, 0.08), pylonMat);
    pylon.position.set(sx, (height + 0.4) / 2, 0);
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, height * 0.85, 0.72),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    led.position.set(sx, height / 2, 0);
    g.add(pylon, led);
  }
  const field = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.3, height),
    new THREE.MeshBasicMaterial({
      map: tex.energyShield,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  field.position.y = height / 2;
  g.add(field);
  return g;
}

/**
 * Iconic Half-Life 2 Combine Synth Gunship circling overhead with biomechanical carapace,
 * side rotor pods, glowing cyan nose eye, volumetric beam, and spinning rear turbine rotor.
 */
export function buildCombineGunship(tex?: ProceduralTextureSet): {
  group: THREE.Group;
  rotor: THREE.Group;
} {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b4852,
    normalMap: tex?.combineArmorNormal ?? tex?.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.36,
    metalness: 0.65,
    clearcoat: 0.48,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0x262e36,
    roughness: 0.56,
    metalness: 0.55,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 4.0,
  });

  // Tapered biomechanical insectoid hull
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), hullMat);
  body.scale.set(0.75, 0.72, 2.75);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.6, 12), bellyMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.08, 3.8);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.85, 5.2, 10), hullMat);
  tail.rotation.x = -Math.PI / 2;
  tail.position.set(0, 0.35, -4.6);

  // Dorsal carapace armor fins & swept wing stabilizers
  for (const sx of [-1, 1]) {
    const fin = new THREE.Mesh(rbox(2.2, 0.14, 1.4, 0.05), hullMat);
    fin.position.set(sx * 1.45, 0.28, -0.4);
    fin.rotation.z = sx * -0.22;
    fin.rotation.y = sx * -0.25;
    group.add(fin);
    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.6, 10), bellyMat);
    intake.rotation.x = Math.PI / 2;
    intake.position.set(sx * 0.95, -0.2, 1.2);
    group.add(intake);
  }
  const dorsalFin = new THREE.Mesh(rbox(0.18, 1.25, 2.6, 0.04), hullMat);
  dorsalFin.position.set(0, 0.95, -1.2);
  dorsalFin.rotation.x = -0.25;

  // Chin pulse cannon + glowing cyan scanner eye + volumetric searchlight cone
  const chinGun = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.5, 8), bellyMat);
  chinGun.rotation.x = Math.PI / 2;
  chinGun.position.set(0, -0.78, 3.3);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), eyeMat);
  eye.position.set(0, -0.25, 4.4);
  const beamGeo = new THREE.ConeGeometry(3.8, 18, 16, 1, true);
  beamGeo.translate(0, -9, 0);
  beamGeo.rotateX(-Math.PI / 2.6);
  const beam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.075,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  beam.position.set(0, -0.3, 4.5);

  // Rear high-speed spinning thruster rotor
  const rotor = new THREE.Group();
  rotor.position.set(0, 0.35, -7.1);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.24, 10), bellyMat);
  hub.rotation.x = Math.PI / 2;
  rotor.add(hub);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(rbox(2.4, 0.18, 0.06, 0.02), hullMat);
    blade.rotation.z = (i * Math.PI) / 2;
    rotor.add(blade);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.07, 6, 18), bellyMat);
  group.add(body, nose, tail, dorsalFin, chinGun, eye, beam, rotor, ring);
  ring.position.set(0, 0.35, -7.0);
  return { group, rotor };
}

/**
 * Abandoned Eastern-European City 17 civilian sedan wreck cover prop.
 */
export function buildWreckedCar(tex: ProceduralTextureSet, paintHex = 0x5c4738): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: paintHex,
    normalMap: tex.concreteWallNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.82,
    metalness: 0.38,
  });
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x3b2820, roughness: 0.94, metalness: 0.2 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x16222c,
    roughness: 0.14,
    metalness: 0.35,
    clearcoat: 0.9,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x151618, roughness: 0.95, metalness: 0.04 });

  addContactShadow(g, tex, 2.25, 0.02, 0.88, 1.55);

  const shape = new THREE.Shape();
  shape.moveTo(-2.1, 0.32);
  shape.lineTo(2.1, 0.32);
  shape.lineTo(2.05, 0.88);
  shape.lineTo(1.15, 0.94);
  shape.lineTo(0.65, 1.48);
  shape.lineTo(-0.78, 1.48);
  shape.lineTo(-1.32, 0.94);
  shape.lineTo(-2.1, 0.86);
  shape.closePath();

  const carGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.78,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  carGeo.translate(0, 0, -0.89);
  carGeo.rotateY(Math.PI / 2);
  const hull = new THREE.Mesh(carGeo, bodyMat);
  g.add(hull);

  // Dark broken cabin windows + steel bumpers + sunken flat tires
  const cabin = new THREE.Mesh(rbox(1.66, 0.44, 1.45, 0.04), glassMat);
  cabin.position.set(0, 1.18, -0.05);
  const bumpF = new THREE.Mesh(rbox(1.9, 0.16, 0.2, 0.03), rustMat);
  bumpF.position.set(0, 0.42, 2.15);
  const bumpR = bumpF.clone();
  bumpR.position.z = -2.15;
  g.add(cabin, bumpF, bumpR);

  for (const wx of [-0.92, 0.92]) {
    for (const wz of [-1.25, 1.25]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.32, wz);
      g.add(wheel);
    }
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshBasicMaterial)) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

/**
 * Stacked canvas sandbag fortification wall prop.
 */
export function buildSandbagWall(tex: ProceduralTextureSet, cols = 5, rows = 3): THREE.Group {
  const g = new THREE.Group();
  const bagMat = new THREE.MeshStandardMaterial({
    color: 0x8a7d65,
    normalMap: tex.concreteWallNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.96,
    metalness: 0.02,
  });
  for (let r = 0; r < rows; r++) {
    const stagger = (r % 2) * 0.34;
    const count = r % 2 === 0 ? cols : cols - 1;
    for (let c = 0; c < count; c++) {
      const bag = new THREE.Mesh(rbox(0.68, 0.26, 0.38, 0.09), bagMat);
      bag.position.set((c - (count - 1) / 2) * 0.66 + (stagger ? 0 : 0), 0.13 + r * 0.23, (r % 2) * 0.03);
      bag.rotation.y = ((c * 13 + r * 7) % 5 - 2) * 0.03;
      bag.castShadow = true;
      bag.receiveShadow = true;
      g.add(bag);
    }
  }
  return g;
}

