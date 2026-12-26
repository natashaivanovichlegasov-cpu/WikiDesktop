import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SourceAudio } from './audio';
import { buildSourceMap, type BuiltMap, type ColliderBox, type PhysicsProp } from './maps';
import {
  buildCombineModel,
  buildHeadcrabModel,
  buildManhackModel,
  buildTurretModel,
  buildWeaponViewmodels,
  buildZombieModel,
  type WeaponViewmodelBundle,
} from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  DEFAULT_CVARS,
  loadSourceRecords,
  saveSourceRecords,
  SOURCE_MAPS,
  WEAPON_DEFS,
  WEAPON_ORDER,
  type ConsoleEntry,
  type GameModeState,
  type KillfeedItem,
  type RadarBlip,
  type SourceCVars,
  type SourceHudSnapshot,
  type SourceMapId,
  type TargetInfo,
  type WeaponId,
} from './types';

interface EnemyEntity {
  id: number;
  kind: 'combine' | 'headcrab' | 'turret' | 'manhack' | 'zombie';
  name: string;
  group: THREE.Group;
  hp: number;
  maxHp: number;
  radius: number;
  height: number;
  vel: THREE.Vector3;
  fireCooldown: number;
  leapCooldown: number;
  walkPhase: number;
  alerted: boolean;
  alive: boolean;
  hitFlash: number;
  eyeMat?: THREE.MeshStandardMaterial;
  flashMat?: THREE.MeshStandardMaterial;
  baseColorHex?: number;
  leftLeg?: THREE.Mesh;
  rightLeg?: THREE.Mesh;
  crabLegs?: THREE.Mesh[];
  laserLine?: THREE.Line;
  laserCone?: THREE.Mesh;
  rifleFlash?: THREE.Group;
  rifleFlashTimer?: number;
  isElite?: boolean;
  manhackBlades?: THREE.Group;
  turretDrum?: THREE.Mesh;
  zombieLeftArm?: THREE.Mesh;
  zombieRightArm?: THREE.Mesh;
}

interface ProjectileEntity {
  kind: 'grenade' | 'orb';
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  bounces: number;
}

interface TracerEffect {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface ShockwaveEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface ParticleEffect {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ShellCasingEffect {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
}

interface ScorchDecalEffect {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface BulletHoleEffect {
  mesh: THREE.Mesh;
  life: number;
}

interface FallingCorpse {
  group: THREE.Group;
  life: number;
  fallDir: number;
}

// Pre-allocated math helpers (zero GC inside frame loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function segmentIntersectsAABB(
  a: THREE.Vector3,
  b: THREE.Vector3,
  box: ColliderBox
): boolean {
  let tmin = 0;
  let tmax = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;

  const checkAxis = (orig: number, dir: number, minB: number, maxB: number): boolean => {
    if (Math.abs(dir) < 1e-6) {
      return orig >= minB && orig <= maxB;
    }
    let t1 = (minB - orig) / dir;
    let t2 = (maxB - orig) / dir;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    return tmin <= tmax;
  };

  return (
    checkAxis(a.x, dx, box.minX, box.maxX) &&
    checkAxis(a.y, dy, box.minY, box.maxY) &&
    checkAxis(a.z, dz, box.minZ, box.maxZ)
  );
}

export class SourceEngine {
  private container: HTMLElement;
  private onHud: (hud: SourceHudSnapshot) => void;
  private onConsole: (entries: ConsoleEntry[]) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private flashlight: THREE.SpotLight;
  private muzzleLight: THREE.PointLight;
  private explosionLight: THREE.PointLight;
  private textures: ProceduralTextureSet;
  private viewmodels: WeaponViewmodelBundle;
  private raycaster = new THREE.Raycaster();
  private audio = new SourceAudio();

  private currentMap: BuiltMap | null = null;
  private mapId: SourceMapId = 'c17_plaza';
  private cvars: SourceCVars = { ...DEFAULT_CVARS };
  private mode: GameModeState = 'menu';

  // Player state
  private playerPos = new THREE.Vector3(0, 1.72, 24);
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private grounded = true;
  private crouching = false;
  private eyeHeight = 1.72;
  private health = 100;
  private suit = 60;
  private auxPower = 100;
  private flashlightOn = false;
  private score = 0;
  private kills = 0;
  private headshots = 0;
  private combo = 0;
  private comboTimer = 0;
  private wave = 1;
  private bobTime = 0;
  private stepAccum = 0;
  private lowHealthTimer = 0;
  private recoilPitch = 0;
  private weaponSwingT = 0;
  private weaponDrawT = 0;
  private weaponFireCooldown = 0;
  private reloadTimer = 0;
  private activeWeapon: WeaponId = 'pistol';
  private ammoMag: Record<WeaponId, number> = {
    crowbar: 0,
    pistol: 18,
    smg: 45,
    shotgun: 6,
    ar2: 30,
    gravitygun: 0,
  };
  private ammoRes: Record<WeaponId, number> = {
    crowbar: 0,
    pistol: 90,
    smg: 180,
    shotgun: 30,
    ar2: 90,
    gravitygun: 0,
  };
  private altAmmo: Record<'smg' | 'ar2', number> = { smg: 3, ar2: 3 };
  private heldProp: PhysicsProp | null = null;
  private tetherBeam: THREE.Mesh;

  // Juice / feedback
  private hitMarkerAlpha = 0;
  private hitMarkerCrit = false;
  private damageFlash = 0;
  private damageAngleRad: number | null = null;
  private damageAngleTimer = 0;
  private screenShake = 0;
  private muzzleFlashTimer = 0;
  private explosionLightTimer = 0;
  private slideKick = 0;
  private pumpTimer = 0;
  private pickupNotice: string | null = null;
  private pickupNoticeTimer = 0;
  private waveBanner: string | null = null;
  private waveBannerTimer = 0;
  private targetInfo: TargetInfo | null = null;
  private killfeed: KillfeedItem[] = [];
  private seqId = 1;
  private consoleEntries: ConsoleEntry[] = [];
  private records = loadSourceRecords();

  // Entities & FX
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private tracers: TracerEffect[] = [];
  private shockwaves: ShockwaveEffect[] = [];
  private particles: ParticleEffect[] = [];
  private shells: ShellCasingEffect[] = [];
  private scorchDecals: ScorchDecalEffect[] = [];
  private bulletHoles: BulletHoleEffect[] = [];
  private fallingCorpses: FallingCorpse[] = [];
  private sharedParticleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  private sharedShockwaveGeo = new THREE.RingGeometry(0.65, 1.0, 28);
  private sharedGrenadeGeo = new THREE.SphereGeometry(0.16, 10, 10);
  private sharedOrbGeo = new THREE.SphereGeometry(0.28, 12, 12);
  private sharedShellGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.045, 8);
  private sharedScorchGeo = new THREE.PlaneGeometry(3.8, 3.8);
  private sharedBulletHoleGeo = new THREE.PlaneGeometry(0.26, 0.26);
  private sharedTetherGeo = new THREE.CylinderGeometry(0.032, 0.055, 1, 10, 1, true);
  private waveClearDelay = 0;

  // Input state
  private keys = new Set<string>();
  private mouseDownLeft = false;
  private draggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private pointerLocked = false;
  private consoleOpen = false;

  // Loop & timing
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private hudEmitAccum = 0;
  private fpsSamples = 0;
  private fpsTimer = 0;
  private currentFps = 60;
  private elapsedTime = 0;

  constructor(
    container: HTMLElement,
    onHud: (hud: SourceHudSnapshot) => void,
    onConsole: (entries: ConsoleEntry[]) => void
  ) {
    this.container = container;
    this.onHud = onHud;
    this.onConsole = onConsole;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(this.cvars.fov_desired, width / height, 0.08, 260);
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Zero-dependency RoomEnvironment for authentic PBR metal reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Procedural PBR textures (initialized before viewmodels for brushed metal bump maps)
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // 3-point Lighting rig: warm key + cool hemi fill + subtle cool rim backlight
    this.hemiLight = new THREE.HemisphereLight(0xb7cde0, 0x5c5b55, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 1.7);
    this.keyLight.position.set(28, 46, 26);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = this.isSoftwareGl ? 512 : 2048;
    this.keyLight.shadow.mapSize.height = this.isSoftwareGl ? 512 : 2048;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 120;
    const d = 42;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0x88b4e6, 0.55);
    rimLight.position.set(-28, 22, -32);
    this.scene.add(rimLight);

    // HEV Suit flashlight attached to camera
    this.flashlight = new THREE.SpotLight(0xfff7e6, 0, 34, Math.PI / 5.5, 0.45, 1.4);
    this.flashlight.position.set(0.18, -0.1, 0);
    this.flashlight.target.position.set(0, -0.1, -12);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);

    // Muzzle flash light
    this.muzzleLight = new THREE.PointLight(0xffb703, 0, 14, 2);
    this.muzzleLight.position.set(0.24, -0.12, -0.9);
    this.camera.add(this.muzzleLight);

    // Reusable dynamic explosion flash light
    this.explosionLight = new THREE.PointLight(0xff7a1a, 0, 26, 1.4);
    this.scene.add(this.explosionLight);

    // Viewmodels
    this.viewmodels = buildWeaponViewmodels(this.textures);
    this.camera.add(this.viewmodels.root);
    this.updateViewmodelVisibility();

    // Volumetric glowing plasma tether beam for Gravity Gun
    const tetherMat = new THREE.MeshBasicMaterial({
      color: 0xffa62b,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.tetherBeam = new THREE.Mesh(this.sharedTetherGeo, tetherMat);
    this.tetherBeam.visible = false;
    this.scene.add(this.tetherBeam);

    // GPU-only HDR subtle bloom composer (skipped on SwiftShader/software WebGL)
    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.34, // subtle strength: emissives pop without washing out concrete
        0.42, // radius
        0.92 // threshold
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
    }

    // Initial map load
    this.loadMap('c17_plaza', true);
    this.logConsole('out', 'Wazzima Source Engine v2.5 (Three.js PBR + Bloom) inicializado.');
    this.logConsole('out', 'Armas: [1] Pé de Cabra, [2] 9mm, [3] MP7, [4] SPAS-12, [5] AR2, [6/G] Gravity Gun.');
    this.logConsole('out', 'Digite "help" para comandos (sv_cheats, god, noclip, timescale, spawn, nextwave, map…).');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.clock.getDelta();
    this.scheduleNextFrame();
  }

  private logConsole(kind: ConsoleEntry['kind'], text: string): void {
    this.consoleEntries = [
      ...this.consoleEntries.slice(-90),
      { id: this.seqId++, kind, text },
    ];
    this.onConsole(this.consoleEntries);
  }

  private addKillfeed(text: string, accent: KillfeedItem['accent'] = 'amber'): void {
    this.killfeed = [
      { id: this.seqId++, text, accent, expiresAt: this.elapsedTime + 4.5 },
      ...this.killfeed.slice(0, 3),
    ];
  }

  public setConsoleOpen(open: boolean): void {
    this.consoleOpen = open;
    if (open) {
      this.keys.clear();
      this.mouseDownLeft = false;
      this.exitPointerLock();
    }
  }

  public switchWeaponBySlot(slotId: WeaponId): void {
    if (this.mode !== 'playing') return;
    this.switchWeapon(slotId);
  }

  public startGame(mapId?: SourceMapId): void {
    this.audio.unlock();
    if (mapId && mapId !== this.mapId) {
      this.loadMap(mapId, false);
    } else if (this.mode === 'dead' || this.mode === 'victory' || this.mode === 'menu') {
      this.loadMap(this.mapId, false);
    }
    this.mode = 'playing';
    this.keys.clear();
    this.mouseDownLeft = false;
    this.requestPointerLock();
    this.emitHud();
  }

  public resumeGame(): void {
    this.audio.unlock();
    if (this.mode === 'paused') {
      this.mode = 'playing';
      this.requestPointerLock();
      this.emitHud();
    }
  }

  public pauseGame(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.keys.clear();
      this.mouseDownLeft = false;
      this.exitPointerLock();
      this.emitHud();
    }
  }

  public returnToMenu(): void {
    this.mode = 'menu';
    this.keys.clear();
    this.mouseDownLeft = false;
    this.exitPointerLock();
    this.emitHud();
  }

  public setSensitivity(val: number): void {
    this.cvars.sensitivity = Math.max(0.2, Math.min(3.0, val));
  }

  public setVolume(val: number): void {
    this.cvars.volume = Math.max(0, Math.min(1, val));
    this.audio.volume = this.cvars.volume;
  }

  public requestPointerLock(): void {
    try {
      const el = this.renderer.domElement;
      if (document.pointerLockElement !== el && typeof el.requestPointerLock === 'function') {
        void Promise.resolve(el.requestPointerLock()).catch(() => {});
      }
    } catch {
      // Sandbox may disallow pointer lock; drag-to-look fallback stays active.
    }
  }

  private exitPointerLock(): void {
    try {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  private clearEntities(): void {
    for (const e of this.enemies) this.scene.remove(e.group);
    this.enemies = [];
    for (const pr of this.projectiles) this.scene.remove(pr.mesh);
    this.projectiles = [];
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
    }
    this.tracers = [];
    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      (sw.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves = [];
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
    for (const sh of this.shells) {
      this.scene.remove(sh.mesh);
      (sh.mesh.material as THREE.Material).dispose();
    }
    this.shells = [];
    for (const sc of this.scorchDecals) {
      this.scene.remove(sc.mesh);
      (sc.mesh.material as THREE.Material).dispose();
    }
    this.scorchDecals = [];
    for (const bh of this.bulletHoles) {
      this.scene.remove(bh.mesh);
      (bh.mesh.material as THREE.Material).dispose();
    }
    this.bulletHoles = [];
    for (const fc of this.fallingCorpses) this.scene.remove(fc.group);
    this.fallingCorpses = [];
    this.heldProp = null;
    this.tetherBeam.visible = false;
    this.explosionLight.intensity = 0;
  }

  public loadMap(mapId: SourceMapId, keepMenu = false): void {
    this.clearEntities();
    if (this.currentMap) {
      this.scene.remove(this.currentMap.root);
    }
    this.mapId = mapId;
    const built = buildSourceMap(mapId, this.textures);
    this.currentMap = built;
    this.scene.add(built.root);

    this.scene.background = new THREE.Color(built.skyColor);
    this.scene.fog = new THREE.FogExp2(built.fogColor, built.fogDensity);
    this.keyLight.color.setHex(built.keyColor);
    this.keyLight.intensity = built.keyIntensity;
    this.hemiLight.color.setHex(built.hemiSky);
    this.hemiLight.groundColor.setHex(built.hemiGround);
    this.hemiLight.intensity = built.hemiIntensity;

    // Reset player
    this.playerPos.copy(built.playerSpawn);
    this.playerVel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.eyeHeight = 1.72;
    this.grounded = true;
    this.health = 100;
    this.suit = 60;
    this.auxPower = 100;
    this.score = 0;
    this.kills = 0;
    this.headshots = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.wave = 1;
    this.damageAngleRad = null;
    this.damageAngleTimer = 0;
    this.screenShake = 0;
    this.ammoMag = { crowbar: 0, pistol: 18, smg: 45, shotgun: 6, ar2: 30, gravitygun: 0 };
    this.ammoRes = { crowbar: 0, pistol: 90, smg: 180, shotgun: 30, ar2: 90, gravitygun: 0 };
    this.altAmmo = { smg: 3, ar2: 3 };
    this.reloadTimer = 0;
    this.activeWeapon = 'pistol';
    this.weaponDrawT = 0;
    this.waveClearDelay = 0;
    this.updateViewmodelVisibility();
    this.applyWireframe();

    this.spawnWave(1);
    if (!keepMenu) this.mode = 'playing';
    this.emitHud();
  }

  private spawnSingleEnemy(
    kind: EnemyEntity['kind'],
    x: number,
    z: number,
    waveNum: number,
    isElite = false
  ): void {
    if (kind === 'combine') {
      const { group, leftLeg, rightLeg, armorMat, baseArmorHex, rifleFlash } = buildCombineModel(
        this.textures,
        isElite
      );
      group.position.set(x, 0, z);
      this.scene.add(group);
      const hp = isElite ? 105 + waveNum * 14 : 60 + waveNum * 8;
      this.enemies.push({
        id: this.seqId++,
        kind,
        name: isElite ? 'Combine Elite' : 'Soldado Combine',
        group,
        hp,
        maxHp: hp,
        radius: 0.56,
        height: 1.88,
        vel: new THREE.Vector3(),
        fireCooldown: 0.7 + Math.random() * 1.0,
        leapCooldown: 0,
        walkPhase: Math.random() * Math.PI * 2,
        alerted: false,
        alive: true,
        hitFlash: 0,
        leftLeg,
        rightLeg,
        rifleFlash,
        rifleFlashTimer: 0,
        isElite,
        flashMat: armorMat,
        baseColorHex: baseArmorHex,
      });
    } else if (kind === 'headcrab') {
      const { group, legs, bodyMat, baseColorHex } = buildHeadcrabModel(this.textures);
      group.position.set(x, 0, z);
      this.scene.add(group);
      this.enemies.push({
        id: this.seqId++,
        kind,
        name: 'Headcrab',
        group,
        hp: 28 + waveNum * 4,
        maxHp: 28 + waveNum * 4,
        radius: 0.45,
        height: 0.55,
        vel: new THREE.Vector3(),
        fireCooldown: 0,
        leapCooldown: 0.7 + Math.random(),
        walkPhase: Math.random() * Math.PI * 2,
        alerted: false,
        alive: true,
        hitFlash: 0,
        crabLegs: legs,
        flashMat: bodyMat,
        baseColorHex,
      });
    } else if (kind === 'turret') {
      const { group, eyeMat, hullMat, laserLine, laserCone, ammoDrum, baseHullHex } = buildTurretModel(
        this.textures
      );
      group.position.set(x, 0, z);
      this.scene.add(group);
      this.enemies.push({
        id: this.seqId++,
        kind,
        name: 'Torreta Combine',
        group,
        hp: 55 + waveNum * 6,
        maxHp: 55 + waveNum * 6,
        radius: 0.5,
        height: 1.55,
        vel: new THREE.Vector3(),
        fireCooldown: 0.6,
        leapCooldown: 0,
        walkPhase: 0,
        alerted: false,
        alive: true,
        hitFlash: 0,
        eyeMat,
        flashMat: hullMat,
        baseColorHex: baseHullHex,
        laserLine,
        laserCone,
        turretDrum: ammoDrum,
      });
    } else if (kind === 'manhack') {
      const { group, blades, hullMat, baseHullHex } = buildManhackModel(this.textures);
      group.position.set(x, 2.2, z);
      this.scene.add(group);
      this.enemies.push({
        id: this.seqId++,
        kind: 'manhack',
        name: 'Manhack Combine',
        group,
        hp: 32 + waveNum * 5,
        maxHp: 32 + waveNum * 5,
        radius: 0.48,
        height: 0.72,
        vel: new THREE.Vector3(),
        fireCooldown: 0,
        leapCooldown: 0.4,
        walkPhase: Math.random() * Math.PI * 2,
        alerted: true,
        alive: true,
        hitFlash: 0,
        flashMat: hullMat,
        baseColorHex: baseHullHex,
        manhackBlades: blades,
      });
    } else {
      const { group, leftLeg, rightLeg, leftArm, rightArm, coatMat, baseCoatHex } = buildZombieModel(
        this.textures
      );
      group.position.set(x, 0, z);
      this.scene.add(group);
      this.enemies.push({
        id: this.seqId++,
        kind: 'zombie',
        name: 'Zumbi Headcrab',
        group,
        hp: 80 + waveNum * 12,
        maxHp: 80 + waveNum * 12,
        radius: 0.56,
        height: 1.9,
        vel: new THREE.Vector3(),
        fireCooldown: 0,
        leapCooldown: 0.5,
        walkPhase: Math.random() * Math.PI * 2,
        alerted: true,
        alive: true,
        hitFlash: 0,
        flashMat: coatMat,
        baseColorHex: baseCoatHex,
        leftLeg,
        rightLeg,
        zombieLeftArm: leftArm,
        zombieRightArm: rightArm,
      });
    }
  }

  private spawnWave(waveNum: number): void {
    if (!this.currentMap) return;
    const spawns = this.currentMap.enemySpawns;
    const count = Math.min(12, 3 + waveNum * 2);
    for (let i = 0; i < count; i++) {
      const sp = spawns[i % spawns.length];
      const jitterX = (Math.random() - 0.5) * 3.0;
      const jitterZ = (Math.random() - 0.5) * 3.0;
      const x = THREE.MathUtils.clamp(
        sp.x + jitterX,
        -this.currentMap.halfExtent + 3,
        this.currentMap.halfExtent - 3
      );
      const z = THREE.MathUtils.clamp(
        sp.z + jitterZ,
        -this.currentMap.halfExtent + 3,
        this.currentMap.halfExtent - 3
      );

      let kind: EnemyEntity['kind'] = 'combine';
      if (this.mapId === 'arena_dm') {
        kind =
          i % 6 === 4
            ? 'zombie'
            : i % 4 === 1
            ? 'manhack'
            : i % 3 === 0
            ? 'headcrab'
            : i % 5 === 0
            ? 'turret'
            : 'combine';
      } else if (this.mapId === 'nova_prospekt') {
        kind =
          i % 4 === 3
            ? 'turret'
            : i % 5 === 0
            ? 'zombie'
            : i % 5 === 1
            ? 'manhack'
            : i % 5 === 2
            ? 'headcrab'
            : 'combine';
      } else if (waveNum >= 2 && i % 4 === 2) {
        kind = i % 12 === 6 ? 'zombie' : i % 8 === 2 ? 'manhack' : 'headcrab';
      } else if (i === count - 1 && waveNum >= 2) {
        kind = 'turret';
      }

      const isElite = kind === 'combine' && waveNum >= 2 && i % 4 === 0;
      this.spawnSingleEnemy(kind, x, z, waveNum, isElite);
    }
    this.waveBanner = `ONDA ${waveNum}`;
    this.waveBannerTimer = 2.6;
    this.addKillfeed(`Onda ${waveNum} iniciada (${count} alvos)`, 'cyan');
  }

  public executeConsoleCommand(raw: string): void {
    const trimmed = raw.trim();
    if (!trimmed) return;
    this.logConsole('input', trimmed);
    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts[1]?.toLowerCase();

    const requireCheats = () => {
      if (!this.cvars.sv_cheats) {
        this.logConsole('warn', 'Comando requer "sv_cheats 1".');
        return false;
      }
      return true;
    };

    switch (cmd) {
      case 'help':
        this.logConsole(
          'out',
          'Comandos: help, map <c17_plaza|canal_sector|nova_prospekt|arena_dm>, restart, sv_cheats <0|1>, god, noclip, impulse 101, timescale <0.2-2>, give <arma|all>, spawn <combine|headcrab|turret>, nextwave, sv_gravity <n>, sv_maxspeed <n>, fov_desired <60-110>, sensitivity <n>, cl_showfps <0|1>, mat_wireframe <0|1>, volume <0-1>, kill, clear'
        );
        break;
      case 'clear':
        this.consoleEntries = [];
        this.onConsole([]);
        break;
      case 'sv_cheats':
        this.cvars.sv_cheats = arg === '1' || arg === 'true';
        this.logConsole('out', `sv_cheats = ${this.cvars.sv_cheats ? '1' : '0'}`);
        break;
      case 'god':
        if (!requireCheats()) break;
        this.cvars.god = !this.cvars.god;
        this.logConsole('out', `godmode ${this.cvars.god ? 'ON' : 'OFF'}`);
        break;
      case 'noclip':
        if (!requireCheats()) break;
        this.cvars.noclip = !this.cvars.noclip;
        this.logConsole('out', `noclip ${this.cvars.noclip ? 'ON' : 'OFF'}`);
        break;
      case 'timescale': {
        if (!requireCheats()) break;
        const val = Number(arg);
        if (Number.isFinite(val)) {
          this.cvars.timescale = THREE.MathUtils.clamp(val, 0.2, 2.0);
        }
        this.logConsole('out', `timescale = ${this.cvars.timescale.toFixed(2)}`);
        break;
      }
      case 'impulse':
        if (arg === '101') {
          if (!requireCheats()) break;
          this.health = 100;
          this.suit = 100;
          this.auxPower = 100;
          this.ammoMag = { crowbar: 0, pistol: 18, smg: 45, shotgun: 6, ar2: 30, gravitygun: 0 };
          this.ammoRes = { crowbar: 0, pistol: 180, smg: 360, shotgun: 60, ar2: 180, gravitygun: 0 };
          this.altAmmo = { smg: 6, ar2: 6 };
          this.audio.pickup();
          this.logConsole('out', 'impulse 101: Vida, traje, munição e alt-fire restaurados.');
        } else {
          this.logConsole('warn', 'Uso: impulse 101');
        }
        break;
      case 'give': {
        if (!requireCheats()) break;
        if (arg === 'all') {
          this.ammoRes = { crowbar: 0, pistol: 180, smg: 360, shotgun: 60, ar2: 180, gravitygun: 0 };
          this.altAmmo = { smg: 6, ar2: 6 };
          this.audio.pickup();
          this.logConsole('out', 'Munição máxima concedida para todo o arsenal.');
        } else if (arg && WEAPON_ORDER.includes(arg as WeaponId)) {
          const w = arg as WeaponId;
          this.switchWeapon(w);
          this.logConsole('out', `Equipado: ${WEAPON_DEFS[w].name}`);
        } else {
          this.logConsole('warn', `Uso: give <${WEAPON_ORDER.join('|')}|all>`);
        }
        break;
      }
      case 'spawn': {
        if (!requireCheats()) break;
        this.camera.getWorldDirection(_forward);
        const sx = this.playerPos.x + _forward.x * 8;
        const sz = this.playerPos.z + _forward.z * 8;
        if (
          arg === 'combine' ||
          arg === 'headcrab' ||
          arg === 'turret' ||
          arg === 'manhack' ||
          arg === 'zombie'
        ) {
          this.spawnSingleEnemy(arg, sx, sz, this.wave);
          this.logConsole('out', `Spawn: ${arg}`);
        } else {
          this.logConsole('warn', 'Uso: spawn <combine|headcrab|turret|manhack|zombie>');
        }
        break;
      }
      case 'nextwave':
        if (!requireCheats()) break;
        for (const e of this.enemies) {
          if (e.alive) {
            e.alive = false;
            this.scene.remove(e.group);
          }
        }
        this.wave++;
        this.spawnWave(this.wave);
        this.logConsole('out', `Avançado para onda ${this.wave}.`);
        break;
      case 'sv_gravity': {
        const val = Number(arg);
        if (Number.isFinite(val)) {
          this.cvars.sv_gravity = THREE.MathUtils.clamp(val, 2, 60);
        }
        this.logConsole('out', `sv_gravity = ${this.cvars.sv_gravity}`);
        break;
      }
      case 'sv_maxspeed': {
        const val = Number(arg);
        if (Number.isFinite(val)) {
          this.cvars.sv_maxspeed = THREE.MathUtils.clamp(val, 3, 24);
        }
        this.logConsole('out', `sv_maxspeed = ${this.cvars.sv_maxspeed}`);
        break;
      }
      case 'fov_desired': {
        const val = Number(arg);
        if (Number.isFinite(val)) {
          this.cvars.fov_desired = THREE.MathUtils.clamp(val, 60, 110);
          this.camera.fov = this.cvars.fov_desired;
          this.camera.updateProjectionMatrix();
        }
        this.logConsole('out', `fov_desired = ${this.cvars.fov_desired}`);
        break;
      }
      case 'sensitivity': {
        const val = Number(arg);
        if (Number.isFinite(val)) this.setSensitivity(val);
        this.logConsole('out', `sensitivity = ${this.cvars.sensitivity.toFixed(2)}`);
        break;
      }
      case 'volume': {
        const val = Number(arg);
        if (Number.isFinite(val)) this.setVolume(val);
        this.logConsole('out', `volume = ${this.cvars.volume.toFixed(2)}`);
        break;
      }
      case 'cl_showfps':
        this.cvars.cl_showfps = arg !== '0';
        this.logConsole('out', `cl_showfps = ${this.cvars.cl_showfps ? '1' : '0'}`);
        break;
      case 'mat_wireframe':
        if (!requireCheats()) break;
        this.cvars.mat_wireframe = arg === '1' || (arg === undefined && !this.cvars.mat_wireframe);
        this.applyWireframe();
        this.logConsole('out', `mat_wireframe = ${this.cvars.mat_wireframe ? '1' : '0'}`);
        break;
      case 'map': {
        const valid = SOURCE_MAPS.find((m) => m.id === arg || m.codeName === arg);
        if (!valid) {
          this.logConsole('err', `Mapa inválido. Disponíveis: ${SOURCE_MAPS.map((m) => m.id).join(', ')}`);
          break;
        }
        this.loadMap(valid.id, false);
        this.logConsole('out', `Carregando ${valid.codeName} (${valid.name})…`);
        break;
      }
      case 'restart':
        this.loadMap(this.mapId, false);
        this.logConsole('out', 'Mapa reiniciado.');
        break;
      case 'kill':
        this.damagePlayer(999);
        this.logConsole('out', 'Jogador eliminado.');
        break;
      default:
        this.logConsole('err', `Comando desconhecido: "${cmd}". Digite "help".`);
        break;
    }
    this.emitHud();
  }

  private applyWireframe(): void {
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mat = obj.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.wireframe = this.cvars.mat_wireframe;
        }
      }
    });
  }

  private switchWeapon(next: WeaponId): void {
    if (this.activeWeapon === next) return;
    this.ifHeldRelease();
    this.activeWeapon = next;
    this.reloadTimer = 0;
    this.weaponDrawT = 1.0;
    this.updateViewmodelVisibility();
    this.audio.weaponEquip();
    this.emitHud();
  }

  private updateViewmodelVisibility(): void {
    for (const [id, group] of Object.entries(this.viewmodels.models) as Array<[WeaponId, THREE.Group]>) {
      group.visible = id === this.activeWeapon;
    }
  }

  private ifHeldRelease(): void {
    if (this.heldProp) {
      this.heldProp.held = false;
      this.heldProp = null;
      this.tetherBeam.visible = false;
    }
  }

  private tryReload(): void {
    const def = WEAPON_DEFS[this.activeWeapon];
    if (def.magSize === 0 || this.reloadTimer > 0) return;
    if (this.ammoMag[this.activeWeapon] >= def.magSize) return;
    if (this.ammoRes[this.activeWeapon] <= 0) return;
    this.reloadTimer = def.reloadTime;
    this.audio.reload();
  }

  private hasLineOfSight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    if (!this.currentMap) return true;
    for (const box of this.currentMap.colliders) {
      if (segmentIntersectsAABB(a, b, box)) return false;
    }
    return true;
  }

  private handleGrabAction(): void {
    if (this.mode !== 'playing' || this.consoleOpen) return;
    if (this.heldProp) {
      this.ifHeldRelease();
      this.audio.gravGrab();
    } else {
      this.tryGrabProp();
    }
  }

  private handleSecondaryAction(): void {
    if (this.mode !== 'playing' || this.consoleOpen) return;

    // Weapon-specific iconic HL2 alt-fire
    if (this.activeWeapon === 'smg' && this.altAmmo.smg > 0 && this.weaponFireCooldown <= 0) {
      this.altAmmo.smg--;
      this.weaponFireCooldown = 0.7;
      this.recoilPitch += 0.065;
      this.weaponSwingT = 0.85;
      this.audio.grenadeLaunch();
      this.launchProjectile('grenade');
      return;
    }

    if (this.activeWeapon === 'ar2' && this.altAmmo.ar2 > 0 && this.weaponFireCooldown <= 0) {
      this.altAmmo.ar2--;
      this.weaponFireCooldown = 0.85;
      this.recoilPitch += 0.075;
      this.weaponSwingT = 0.9;
      this.audio.energyOrbLaunch();
      this.launchProjectile('orb');
      return;
    }

    if (this.activeWeapon === 'shotgun' && this.weaponFireCooldown <= 0 && this.reloadTimer <= 0) {
      if (this.ammoMag.shotgun >= 2) {
        this.fireShotgun(true);
        return;
      }
      this.firePrimary();
      return;
    }

    // Default / Gravity Gun: grab or release prop
    this.handleGrabAction();
  }

  private launchProjectile(kind: 'grenade' | 'orb'): void {
    this.camera.getWorldDirection(_forward);
    const mat =
      kind === 'orb'
        ? new THREE.MeshStandardMaterial({
            color: 0xe0f2fe,
            emissive: 0x0ea5e9,
            emissiveIntensity: 3.4,
            roughness: 0.15,
          })
        : new THREE.MeshStandardMaterial({
            color: 0x365314,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.65,
            roughness: 0.45,
            metalness: 0.65,
          });
    const mesh = new THREE.Mesh(
      kind === 'orb' ? this.sharedOrbGeo : this.sharedGrenadeGeo,
      mat
    );
    mesh.position.copy(this.camera.position).addScaledVector(_forward, 0.9);
    const speed = kind === 'orb' ? 24 : 21;
    const vel = _forward.clone().multiplyScalar(speed);
    if (kind === 'grenade') vel.y += 4.2;
    this.scene.add(mesh);
    this.projectiles.push({
      kind,
      mesh,
      vel,
      life: kind === 'orb' ? 3.5 : 2.2,
      bounces: 0,
    });
  }

  private tryGrabProp(): void {
    if (!this.currentMap) return;
    this.camera.getWorldDirection(_forward);
    let best: PhysicsProp | null = null;
    let bestDist = 11.5;
    for (const p of this.currentMap.props) {
      if (!p.alive) continue;
      _v1.copy(p.mesh.position).sub(this.camera.position);
      const dist = _v1.length();
      if (dist > bestDist) continue;
      _v1.normalize();
      if (_v1.dot(_forward) > 0.85) {
        bestDist = dist;
        best = p;
      }
    }
    if (best) {
      best.held = true;
      this.heldProp = best;
      this.tetherBeam.visible = true;
      this.audio.gravGrab();
    }
  }

  private fireShotgun(doubleBarrel = false): void {
    const def = WEAPON_DEFS.shotgun;
    const shells = doubleBarrel ? 2 : 1;
    this.ammoMag.shotgun = Math.max(0, this.ammoMag.shotgun - shells);
    this.weaponFireCooldown = doubleBarrel ? 1.05 : 1 / def.fireRate;
    this.recoilPitch += doubleBarrel ? def.recoil * 1.65 : def.recoil;
    this.screenShake = Math.max(this.screenShake, doubleBarrel ? 0.14 : 0.08);
    this.muzzleFlashTimer = 0.065;
    this.weaponSwingT = 1.0;
    this.pumpTimer = 0.55;
    this.audio.shotgunShot(doubleBarrel);
    this.spawnShellCasing(0xcc2222);

    const startPt = new THREE.Vector3();
    this.viewmodels.muzzlePoint.getWorldPosition(startPt);
    const pelletCount = (def.pellets ?? 7) * shells;

    for (let i = 0; i < pelletCount; i++) {
      this.castBullet(def.range, def.spread * (doubleBarrel ? 1.3 : 1.0), def.damage, def.name, startPt, def.tracerColor, i < 4);
    }

    if (this.ammoMag.shotgun === 0 && this.ammoRes.shotgun > 0) {
      this.tryReload();
    }
  }

  private castBullet(
    range: number,
    spread: number,
    damage: number,
    weaponName: string,
    startPt: THREE.Vector3,
    tracerColor: number,
    spawnTracerLine = true
  ): void {
    this.camera.getWorldDirection(_forward);
    _forward.x += (Math.random() - 0.5) * spread;
    _forward.y += (Math.random() - 0.5) * spread;
    _forward.z += (Math.random() - 0.5) * spread;
    _forward.normalize();

    let closestDist = range;
    let hitEnemy: EnemyEntity | null = null;
    let hitHeadshot = false;
    let hitProp: PhysicsProp | null = null;

    // Static collider wall distance cap so bullets don't pass through walls
    if (this.currentMap) {
      this.raycaster.set(this.camera.position, _forward);
      this.raycaster.far = range;
      const farPt = _v2.copy(this.camera.position).addScaledVector(_forward, range);
      for (const box of this.currentMap.colliders) {
        if (segmentIntersectsAABB(this.camera.position, farPt, box)) {
          // Approximate hit point via ray vs box
          const bBox = new THREE.Box3(
            new THREE.Vector3(box.minX, box.minY, box.minZ),
            new THREE.Vector3(box.maxX, box.maxY, box.maxZ)
          );
          const hitPt = this.raycaster.ray.intersectBox(bBox, _v3);
          if (hitPt) {
            const d = hitPt.distanceTo(this.camera.position);
            if (d < closestDist) closestDist = d;
          }
        }
      }
    }

    for (const e of this.enemies) {
      if (!e.alive) continue;
      // Headshot check for Combine soldiers
      if (e.kind === 'combine') {
        _v1.copy(e.group.position).addScaledVector(_up, 1.66);
        const th = _v1.clone().sub(this.camera.position).dot(_forward);
        if (th > 0 && th < closestDist) {
          _v2.copy(this.camera.position).addScaledVector(_forward, th);
          if (_v2.distanceTo(_v1) <= 0.34) {
            closestDist = th;
            hitEnemy = e;
            hitHeadshot = true;
            hitProp = null;
            continue;
          }
        }
      }
      // Body check
      _v1.copy(e.group.position).addScaledVector(_up, e.height * 0.5);
      const t = _v1.clone().sub(this.camera.position).dot(_forward);
      if (t <= 0 || t >= closestDist) continue;
      _v2.copy(this.camera.position).addScaledVector(_forward, t);
      if (_v2.distanceTo(_v1) <= e.radius + 0.34) {
        closestDist = t;
        hitEnemy = e;
        hitHeadshot = false;
        hitProp = null;
      }
    }

    if (this.currentMap) {
      for (const p of this.currentMap.props) {
        if (!p.alive) continue;
        const t = _v1.copy(p.mesh.position).sub(this.camera.position).dot(_forward);
        if (t <= 0 || t >= closestDist) continue;
        _v2.copy(this.camera.position).addScaledVector(_forward, t);
        if (_v2.distanceTo(p.mesh.position) <= p.radius + 0.25) {
          closestDist = t;
          hitProp = p;
          hitEnemy = null;
          hitHeadshot = false;
        }
      }
    }

    const endPt = _v3.copy(this.camera.position).addScaledVector(_forward, closestDist).clone();
    if (spawnTracerLine) {
      this.spawnTracer(startPt, endPt, tracerColor);
    }

    if (hitEnemy) {
      const dmg = hitHeadshot ? Math.round(damage * 2.2) : damage;
      this.damageEnemy(hitEnemy, dmg, hitHeadshot ? `${weaponName} · HS` : weaponName, hitHeadshot);
      this.spawnBurst(endPt, hitHeadshot ? 0xfbbf24 : 0x38bdf8, hitHeadshot ? 8 : 4);
    } else if (hitProp) {
      this.damageProp(hitProp, damage);
      hitProp.vel.addScaledVector(_forward, 4.2);
      this.spawnBurst(endPt, hitProp.kind === 'barrel' ? 0xf97316 : 0xb45309, 4);
    } else {
      this.spawnBurst(endPt, 0xd1d5db, 3);
      if (endPt.y <= 0.14) {
        this.spawnBulletHole(endPt, true);
      } else if (closestDist < range - 0.5) {
        this.spawnBulletHole(endPt, false);
      }
    }
  }

  private firePrimary(): void {
    if (this.weaponFireCooldown > 0 || this.reloadTimer > 0) return;
    const def = WEAPON_DEFS[this.activeWeapon];

    if (this.activeWeapon === 'gravitygun') {
      this.weaponFireCooldown = 1 / def.fireRate;
      this.weaponSwingT = 1;
      this.screenShake = Math.max(this.screenShake, 0.08);
      this.camera.getWorldDirection(_forward);
      if (this.heldProp) {
        const prop = this.heldProp;
        prop.held = false;
        this.heldProp = null;
        this.tetherBeam.visible = false;
        prop.vel.copy(_forward).multiplyScalar(29);
        prop.vel.y += 3.5;
        this.recoilPitch += def.recoil;
        this.audio.gravPunt();
        return;
      }
      if (this.currentMap) {
        for (const p of this.currentMap.props) {
          if (!p.alive) continue;
          _v1.copy(p.mesh.position).sub(this.camera.position);
          const dist = _v1.length();
          if (dist < 13 && _v1.normalize().dot(_forward) > 0.84) {
            p.vel.copy(_forward).multiplyScalar(27);
            p.vel.y += 4;
            this.audio.gravPunt();
            this.recoilPitch += def.recoil;
            return;
          }
        }
      }
      for (const e of this.enemies) {
        if (!e.alive) continue;
        _v1.copy(e.group.position).addScaledVector(_up, e.height * 0.5).sub(this.camera.position);
        const dist = _v1.length();
        if (dist < 9.5 && _v1.normalize().dot(_forward) > 0.85) {
          e.vel.copy(_forward).multiplyScalar(14);
          e.vel.y += 4.5;
          this.damageEnemy(e, 30, 'Arma de Gravidade', false);
          this.audio.gravPunt();
          return;
        }
      }
      this.audio.gravPunt();
      return;
    }

    if (this.activeWeapon === 'crowbar') {
      this.weaponFireCooldown = 1 / def.fireRate;
      this.weaponSwingT = 1;
      this.camera.getWorldDirection(_forward);
      let hitSomething = false;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        _v1.copy(e.group.position).addScaledVector(_up, e.height * 0.5).sub(this.camera.position);
        if (_v1.length() <= def.range && _v1.normalize().dot(_forward) > 0.65) {
          this.damageEnemy(e, def.damage, 'Pé de Cabra', false);
          this.screenShake = Math.max(this.screenShake, 0.05);
          hitSomething = true;
          break;
        }
      }
      if (!hitSomething && this.currentMap) {
        for (const p of this.currentMap.props) {
          if (!p.alive) continue;
          _v1.copy(p.mesh.position).sub(this.camera.position);
          if (_v1.length() <= def.range && _v1.normalize().dot(_forward) > 0.65) {
            p.vel.copy(_forward).multiplyScalar(8);
            p.vel.y += 2;
            this.damageProp(p, def.damage);
            hitSomething = true;
            break;
          }
        }
      }
      this.audio.crowbarSwing(hitSomething);
      return;
    }

    if (this.activeWeapon === 'shotgun') {
      if (this.ammoMag.shotgun <= 0) {
        this.tryReload();
        return;
      }
      this.fireShotgun(false);
      return;
    }

    // Standard firearms (pistol, SMG, AR2)
    if (this.ammoMag[this.activeWeapon] <= 0) {
      this.tryReload();
      return;
    }
    this.ammoMag[this.activeWeapon]--;
    this.weaponFireCooldown = 1 / def.fireRate;
    this.recoilPitch += def.recoil;
    this.muzzleFlashTimer = 0.048;
    this.weaponSwingT = 0.62;
    this.screenShake = Math.max(this.screenShake, this.activeWeapon === 'ar2' ? 0.028 : 0.02);

    if (this.activeWeapon === 'pistol') {
      this.audio.pistolShot();
      this.slideKick = 1.0;
      this.spawnShellCasing(0xd9a845);
    } else if (this.activeWeapon === 'smg') {
      this.audio.smgShot();
      this.spawnShellCasing(0xd9a845);
    } else {
      this.audio.ar2Shot();
      this.viewmodels.ar2MagDrum.rotation.y += 0.55;
      this.spawnShellCasing(0x38bdf8);
    }

    const startPt = new THREE.Vector3();
    this.viewmodels.muzzlePoint.getWorldPosition(startPt);
    this.castBullet(def.range, def.spread, def.damage, def.name, startPt, def.tracerColor, true);

    if (this.ammoMag[this.activeWeapon] === 0 && this.ammoRes[this.activeWeapon] > 0) {
      this.tryReload();
    }
  }

  private damageProp(p: PhysicsProp, amount: number): void {
    if (!p.alive) return;
    p.hp -= amount;
    if (p.hp <= 0) {
      p.alive = false;
      p.pendingExplodeAt = undefined;
      if (this.heldProp === p) this.ifHeldRelease();
      this.currentMap?.root.remove(p.mesh);
      if (p.kind === 'barrel') {
        this.triggerExplosion(p.mesh.position.clone(), 8.8, 145, 'Barril Explosivo');
      } else {
        this.spawnBurst(p.mesh.position, 0x9c7244, 10);
      }
    }
  }

  private triggerExplosion(pos: THREE.Vector3, radius: number, maxDmg: number, source: string, colorHex = 0xff6b00): void {
    this.audio.explosion();
    this.spawnBurst(pos, colorHex, 20);
    this.spawnBurst(pos, 0xffd166, 10);
    this.spawnShockwave(pos, radius, colorHex);
    this.spawnScorchDecal(pos);
    this.explosionLight.position.copy(pos).addScaledVector(_up, 0.8);
    this.explosionLight.color.setHex(colorHex);
    this.explosionLight.intensity = 38;
    this.explosionLightTimer = 0.22;

    const pDist = this.playerPos.distanceTo(pos);
    if (pDist < radius * 2.2) {
      this.screenShake = Math.max(this.screenShake, 0.22 * (1 - pDist / (radius * 2.2)));
    }

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dist = e.group.position.distanceTo(pos);
      if (dist < radius) {
        const dmg = Math.round(maxDmg * (1 - dist / radius));
        this.damageEnemy(e, dmg, source, false);
        _v1.copy(e.group.position).sub(pos).normalize().multiplyScalar(11);
        e.vel.add(_v1);
        e.vel.y = Math.max(e.vel.y, 4);
      }
    }

    if (pDist < radius) {
      this.damagePlayer(Math.round(30 * (1 - pDist / radius)), pos);
    }

    // Cancel-safe chain explosion timer stored on prop (no setTimeout leak!)
    if (this.currentMap) {
      for (const other of this.currentMap.props) {
        if (!other.alive) continue;
        const dist = other.mesh.position.distanceTo(pos);
        if (dist < radius) {
          _v1.copy(other.mesh.position).sub(pos).normalize().multiplyScalar(14);
          _v1.y += 6;
          other.vel.add(_v1);
          if (other.kind === 'barrel' && other.pendingExplodeAt === undefined) {
            other.pendingExplodeAt = this.elapsedTime + 0.14 + (dist / radius) * 0.12;
          }
        }
      }
    }
  }

  private spawnShockwave(pos: THREE.Vector3, maxScale: number, colorHex: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedShockwaveGeo, mat);
    mesh.position.set(pos.x, Math.max(0.12, pos.y), pos.z);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.setScalar(0.5);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: 0.34, maxLife: 0.34, maxScale });
  }

  private spawnShellCasing(colorHex: number): void {
    if (this.shells.length >= 28) {
      const oldest = this.shells.shift()!;
      this.scene.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex === 0x38bdf8 ? 0x0ea5e9 : 0x000000,
      emissiveIntensity: colorHex === 0x38bdf8 ? 2.2 : 0,
      roughness: 0.28,
      metalness: 0.88,
    });
    const mesh = new THREE.Mesh(this.sharedShellGeo, mat);
    this.camera.getWorldDirection(_forward);
    _right.crossVectors(_forward, _up).normalize();
    mesh.position
      .copy(this.camera.position)
      .addScaledVector(_forward, 0.48)
      .addScaledVector(_right, 0.3)
      .addScaledVector(_up, -0.14);
    const vel = _right
      .clone()
      .multiplyScalar(2.2 + Math.random() * 1.4)
      .addScaledVector(_up, 1.8 + Math.random() * 1.1)
      .addScaledVector(_forward, (Math.random() - 0.3) * 0.8);
    const rotVel = new THREE.Vector3(
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 20
    );
    this.scene.add(mesh);
    this.shells.push({ mesh, vel, rotVel, life: 1.45 });
  }

  private spawnScorchDecal(pos: THREE.Vector3): void {
    if (this.scorchDecals.length >= 14) {
      const oldest = this.scorchDecals.shift()!;
      this.scene.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      map: this.textures.scorchDecal,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedScorchGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.position.set(pos.x, 0.032, pos.z);
    this.scene.add(mesh);
    this.scorchDecals.push({ mesh, life: 16, maxLife: 16 });
  }

  private spawnBulletHole(pos: THREE.Vector3, onFloor: boolean): void {
    if (this.bulletHoles.length >= 24) {
      const oldest = this.bulletHoles.shift()!;
      this.scene.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      map: this.textures.bulletHole,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedBulletHoleGeo, mat);
    if (onFloor) {
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, 0.028, pos.z);
    } else {
      mesh.position.copy(pos).addScaledVector(_forward, -0.04);
      mesh.lookAt(this.camera.position);
    }
    this.scene.add(mesh);
    this.bulletHoles.push({ mesh, life: 10 });
  }

  private damageEnemy(e: EnemyEntity, amount: number, source: string, headshot: boolean): void {
    if (!e.alive) return;
    e.hp -= amount;
    e.hitFlash = 0.14;
    if (e.flashMat) {
      e.flashMat.color.setHex(0xffffff);
      e.flashMat.emissive.setHex(headshot ? 0xfbbf24 : 0x666666);
      e.flashMat.emissiveIntensity = headshot ? 1.2 : 0.7;
    }
    this.hitMarkerAlpha = 1;
    this.hitMarkerCrit = headshot;
    if (headshot) {
      this.audio.headshotConfirm();
    } else {
      this.audio.hitConfirm();
    }

    if (e.hp <= 0) {
      e.alive = false;
      if (e.kind === 'manhack') {
        this.scene.remove(e.group);
        this.spawnBurst(e.group.position, 0xf97316, 16);
      } else {
        if (e.laserLine) e.laserLine.visible = false;
        if (e.laserCone) e.laserCone.visible = false;
        this.fallingCorpses.push({
          group: e.group,
          life: 0.72,
          fallDir: Math.random() > 0.5 ? 1 : -1,
        });
      }
      this.kills++;
      if (headshot) this.headshots++;
      this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
      this.comboTimer = 4.6;
      const basePts =
        e.kind === 'turret'
          ? 150
          : e.kind === 'zombie'
          ? 125
          : e.kind === 'manhack'
          ? 110
          : e.kind === 'combine'
          ? e.isElite
            ? 160
            : 100
          : 60;
      const hsBonus = headshot ? 50 : 0;
      const mult = 1 + Math.min(1.5, (this.combo - 1) * 0.15);
      const pts = Math.round((basePts + hsBonus) * mult);
      this.score += pts;
      this.addKillfeed(
        `${e.name}${headshot ? ' [HS]' : ''} (${source}) +${pts}`,
        headshot ? 'cyan' : 'amber'
      );
      this.spawnBurst(e.group.position.clone().addScaledVector(_up, e.height * 0.5), 0x38bdf8, 12);
      this.audio.enemyDown();

      if (this.score > this.records.bestScore || this.wave > this.records.bestWave || headshot) {
        this.records = {
          bestScore: Math.max(this.records.bestScore, this.score),
          bestWave: Math.max(this.records.bestWave, this.wave),
          totalKills: this.records.totalKills + 1,
          totalHeadshots: this.records.totalHeadshots + (headshot ? 1 : 0),
        };
        saveSourceRecords(this.records);
      }
    }
  }

  private damagePlayer(amount: number, sourcePos?: THREE.Vector3): void {
    if (this.cvars.god || this.mode !== 'playing' || amount <= 0) return;
    const absorbed = Math.min(this.suit, Math.round(amount * 0.55));
    this.suit -= absorbed;
    this.health = Math.max(0, this.health - (amount - absorbed));
    this.damageFlash = Math.min(1, this.damageFlash + 0.58);
    this.screenShake = Math.max(this.screenShake, 0.09);

    if (sourcePos) {
      const dx = sourcePos.x - this.playerPos.x;
      const dz = sourcePos.z - this.playerPos.z;
      const worldAngle = Math.atan2(-dx, -dz);
      this.damageAngleRad = worldAngle - this.yaw;
      this.damageAngleTimer = 1.1;
    }

    this.audio.playerHurt();
    if (this.health <= 0) {
      this.mode = 'dead';
      this.exitPointerLock();
      this.addKillfeed('Sinais vitais perdidos — Traje HEV offline', 'red');
      this.emitHud();
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: number): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.085, maxLife: 0.085 });
  }

  private spawnBurst(origin: THREE.Vector3, colorHex: number, count: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sharedParticleGeo, mat);
      m.position.copy(origin);
      m.scale.setScalar(0.5 + Math.random() * 0.8);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 9.5,
          2 + Math.random() * 6.5,
          (Math.random() - 0.5) * 9.5
        ),
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65,
      });
    }
  }

  private resolveHorizontalCollisions(
    pos: THREE.Vector3,
    radius: number,
    feetY: number,
    headY: number
  ): void {
    if (!this.currentMap) return;
    const lim = this.currentMap.halfExtent - 1.1;
    pos.x = THREE.MathUtils.clamp(pos.x, -lim, lim);
    pos.z = THREE.MathUtils.clamp(pos.z, -lim, lim);

    for (const b of this.currentMap.colliders) {
      if (headY <= b.minY + 0.1 || feetY >= b.maxY - 0.15) continue;
      // Allow stepping up low curbs/steps smoothly (<= 0.5m)
      if (b.maxY - feetY <= 0.5) continue;
      const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          pos.x += radius;
        }
      }
    }
  }

  private floorAt(pos: THREE.Vector3, feetY: number, radius: number, colliders: ColliderBox[]): number {
    let best = 0;
    for (const b of colliders) {
      if (
        pos.x + radius > b.minX &&
        pos.x - radius < b.maxX &&
        pos.z + radius > b.minZ &&
        pos.z - radius < b.maxZ
      ) {
        if (feetY >= b.maxY - 0.56) {
          best = Math.max(best, b.maxY);
        }
      }
    }
    return best;
  }

  private updateTargetInfo(): void {
    this.camera.getWorldDirection(_forward);
    let best: TargetInfo | null = null;
    let bestDist = 42;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      _v1.copy(e.group.position).addScaledVector(_up, e.height * 0.55);
      const t = _v1.clone().sub(this.camera.position).dot(_forward);
      if (t <= 0 || t >= bestDist) continue;
      _v2.copy(this.camera.position).addScaledVector(_forward, t);
      if (_v2.distanceTo(_v1) <= e.radius + 0.45) {
        bestDist = t;
        best = { name: e.name, hp: Math.max(0, Math.round(e.hp)), maxHp: e.maxHp, kind: e.kind };
      }
    }

    if (!best && this.currentMap) {
      for (const p of this.currentMap.props) {
        if (!p.alive) continue;
        const t = _v1.copy(p.mesh.position).sub(this.camera.position).dot(_forward);
        if (t <= 0 || t >= Math.min(bestDist, 18)) continue;
        _v2.copy(this.camera.position).addScaledVector(_forward, t);
        if (_v2.distanceTo(p.mesh.position) <= p.radius + 0.35) {
          bestDist = t;
          best = {
            name: p.label,
            hp: Math.max(0, Math.round(p.hp)),
            maxHp: p.maxHp,
            kind: p.kind,
          };
        }
      }
    }
    this.targetInfo = best;
  }

  private updatePlayer(dt: number): void {
    // Arrow key look fallback for touchpads / iframes
    const keyLook = 2.0 * this.cvars.sensitivity * dt;
    if (this.keys.has('ArrowLeft')) this.yaw += keyLook;
    if (this.keys.has('ArrowRight')) this.yaw -= keyLook;
    if (this.keys.has('ArrowUp')) this.pitch = THREE.MathUtils.clamp(this.pitch + keyLook * 0.7, -1.45, 1.45);
    if (this.keys.has('ArrowDown')) this.pitch = THREE.MathUtils.clamp(this.pitch - keyLook * 0.7, -1.45, 1.45);

    const wishForward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const wishRight = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const sprinting =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      this.auxPower > 5 &&
      (wishForward !== 0 || wishRight !== 0);
    this.crouching = this.keys.has('ControlLeft') || this.keys.has('KeyC');

    if (sprinting && !this.cvars.noclip) {
      this.auxPower = Math.max(0, this.auxPower - 22 * dt);
    } else if (!this.flashlightOn) {
      this.auxPower = Math.min(100, this.auxPower + 18 * dt);
    }
    if (this.flashlightOn) {
      this.auxPower = Math.max(0, this.auxPower - 4 * dt);
      if (this.auxPower <= 0) this.flashlightOn = false;
    }

    // Subtle HEV low-health audio cue
    if (this.health <= 25 && this.health > 0) {
      this.lowHealthTimer -= dt;
      if (this.lowHealthTimer <= 0) {
        this.lowHealthTimer = 2.4;
        this.audio.lowHealthBeep();
      }
    }

    const targetEye = this.crouching ? 1.1 : 1.72;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 12, dt);

    // Classic Source strafe camera roll
    const targetRoll = -wishRight * 0.022;
    this.roll = THREE.MathUtils.damp(this.roll, targetRoll, 10, dt);

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _v1.set(0, 0, 0).addScaledVector(_forward, wishForward).addScaledVector(_right, wishRight);
    const wishLen = _v1.length();
    if (wishLen > 0) _v1.divideScalar(wishLen);

    const maxSpeed = this.cvars.sv_maxspeed * (sprinting ? 1.48 : this.crouching ? 0.55 : 1.0);

    if (this.cvars.noclip) {
      const flySpeed = maxSpeed * 1.9;
      this.camera.getWorldDirection(_v2);
      this.playerPos.addScaledVector(_v2, wishForward * flySpeed * dt);
      this.playerPos.addScaledVector(_right, wishRight * flySpeed * dt);
      if (this.keys.has('Space')) this.playerPos.y += flySpeed * dt;
      if (this.crouching) this.playerPos.y -= flySpeed * dt;
      this.playerVel.set(0, 0, 0);
    } else {
      if (this.grounded) {
        const speed = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (speed > 0.01) {
          const control = Math.max(speed, this.cvars.sv_stopspeed);
          const drop = control * this.cvars.sv_friction * dt;
          const newSpeed = Math.max(0, speed - drop) / speed;
          this.playerVel.x *= newSpeed;
          this.playerVel.z *= newSpeed;
        }
        const addSpeed = maxSpeed - (this.playerVel.x * _v1.x + this.playerVel.z * _v1.z);
        if (addSpeed > 0 && wishLen > 0) {
          const accel = Math.min(addSpeed, this.cvars.sv_accelerate * maxSpeed * dt);
          this.playerVel.x += _v1.x * accel;
          this.playerVel.z += _v1.z * accel;
        }
        if (this.keys.has('Space')) {
          this.playerVel.y = 7.9;
          this.grounded = false;
          this.audio.jump();
        }
      } else {
        const wishSpeed = Math.min(maxSpeed, 2.2);
        const addSpeed = wishSpeed - (this.playerVel.x * _v1.x + this.playerVel.z * _v1.z);
        if (addSpeed > 0 && wishLen > 0) {
          const accel = Math.min(addSpeed, this.cvars.sv_airaccelerate * maxSpeed * dt);
          this.playerVel.x += _v1.x * accel;
          this.playerVel.z += _v1.z * accel;
        }
        this.playerVel.y -= this.cvars.sv_gravity * dt;
      }

      this.playerPos.x += this.playerVel.x * dt;
      this.playerPos.z += this.playerVel.z * dt;
      this.playerPos.y += this.playerVel.y * dt;

      if (this.currentMap) {
        const feetY = this.playerPos.y - this.eyeHeight;
        this.resolveHorizontalCollisions(this.playerPos, 0.45, feetY, this.playerPos.y + 0.15);
        const floorY = this.floorAt(this.playerPos, feetY, 0.4, this.currentMap.colliders);
        if (this.playerPos.y <= floorY + this.eyeHeight) {
          this.playerPos.y = floorY + this.eyeHeight;
          this.playerVel.y = 0;
          this.grounded = true;
        } else {
          this.grounded = false;
        }
      }
    }

    // Headbob + footsteps
    const hSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    let bobY = 0;
    if (this.grounded && hSpeed > 1.2 && !this.cvars.noclip) {
      this.bobTime += dt * (sprinting ? 13 : 9.5);
      bobY = Math.sin(this.bobTime) * (sprinting ? 0.055 : 0.032);
      this.stepAccum += dt * (sprinting ? 3.2 : 2.1);
      if (this.stepAccum >= 1) {
        this.stepAccum = 0;
        this.audio.footstep();
      }
    }

    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 14, dt);
    this.screenShake = Math.max(0, this.screenShake - dt * 0.65);
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;

    this.camera.position.set(
      this.playerPos.x + shakeX,
      this.playerPos.y + bobY + shakeY,
      this.playerPos.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.45, 1.45);
    this.camera.rotation.z = this.roll;

    this.flashlight.intensity = this.flashlightOn ? 24 : 0;

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const def = WEAPON_DEFS[this.activeWeapon];
        const need = def.magSize - this.ammoMag[this.activeWeapon];
        const take = Math.min(need, this.ammoRes[this.activeWeapon]);
        this.ammoMag[this.activeWeapon] += take;
        this.ammoRes[this.activeWeapon] -= take;
        this.reloadTimer = 0;
      }
    }

    if (this.weaponFireCooldown > 0) this.weaponFireCooldown -= dt;
    if (this.mouseDownLeft && WEAPON_DEFS[this.activeWeapon].auto && !this.consoleOpen) {
      this.firePrimary();
    }

    // Viewmodel sway/kick/draw/sprint tilt + mechanical part animations
    this.weaponSwingT = Math.max(0, this.weaponSwingT - dt * 5.2);
    this.weaponDrawT = Math.max(0, this.weaponDrawT - dt * 4.6);
    this.slideKick = Math.max(0, this.slideKick - dt * 11.5);
    this.pumpTimer = Math.max(0, this.pumpTimer - dt);

    const movingFast =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      (this.keys.has('KeyW') || this.keys.has('KeyA') || this.keys.has('KeyS') || this.keys.has('KeyD')) &&
      this.weaponSwingT <= 0.05 &&
      !this.heldProp;
    const targetTiltZ = movingFast ? 0.16 : 0;
    const targetTiltY = movingFast ? -0.18 : 0;
    this.viewmodels.root.rotation.z = THREE.MathUtils.damp(this.viewmodels.root.rotation.z, targetTiltZ, 10, dt);
    this.viewmodels.root.rotation.y = THREE.MathUtils.damp(this.viewmodels.root.rotation.y, targetTiltY, 10, dt);

    this.viewmodels.root.position.y =
      Math.sin(this.bobTime * 0.5) * 0.008 -
      (this.reloadTimer > 0 ? 0.1 : 0) -
      this.weaponDrawT * 0.18;
    this.viewmodels.root.position.z = this.weaponSwingT * 0.085;
    this.viewmodels.root.rotation.x =
      this.weaponSwingT * (this.activeWeapon === 'crowbar' ? 0.55 : 0.15) -
      this.weaponDrawT * 0.25;

    // Reciprocating USP slide blowback + hammer cock
    this.viewmodels.pistolSlide.position.z = this.slideKick * 0.055;
    this.viewmodels.pistolHammer.rotation.x = -0.38 - this.slideKick * 0.65;
    // SPAS-12 pump racking forward & back with left hand attached
    const pumpProg = this.pumpTimer > 0 ? Math.sin((this.pumpTimer / 0.55) * Math.PI) : 0;
    this.viewmodels.shotgunPump.position.z = pumpProg * 0.11;
    // AR2 dark-energy chamber core & gyro ring spin
    this.viewmodels.ar2Core.scale.setScalar(0.95 + Math.sin(this.elapsedTime * 8) * 0.08);
    this.viewmodels.ar2CoreRing.rotation.z += dt * 3.8;
    this.viewmodels.ar2CoreRing.rotation.y += dt * 2.1;
    // Gravity Gun core, counter-rotating ring & articulated flaring prongs
    this.viewmodels.gravGlow.scale.setScalar(
      this.heldProp ? 1.42 + Math.sin(this.elapsedTime * 16) * 0.24 : 1.0
    );
    this.viewmodels.gravGlow.rotation.y += dt * (this.heldProp ? 8.5 : 2.4);
    this.viewmodels.gravGlow.rotation.x += dt * (this.heldProp ? 4.8 : 1.2);
    this.viewmodels.gravOuterRing.rotation.z -= dt * (this.heldProp ? 7.2 : 1.8);
    this.viewmodels.gravOuterRing.rotation.x += dt * (this.heldProp ? 3.5 : 0.9);
    const prongTarget = this.heldProp ? -0.34 : this.weaponSwingT > 0.2 ? -0.45 : 0;
    for (const prong of this.viewmodels.gravProngs) {
      prong.rotation.y = THREE.MathUtils.damp(prong.rotation.y, prongTarget, 12, dt);
    }

    this.viewmodels.muzzleFlash.visible = this.muzzleFlashTimer > 0;
    if (this.muzzleFlashTimer > 0) {
      this.viewmodels.muzzleFlash.rotation.z += dt * 40;
    }

    this.updateTargetInfo();
  }

  private updateProps(dt: number): void {
    if (!this.currentMap) return;
    const lim = this.currentMap.halfExtent - 1.4;
    for (const p of this.currentMap.props) {
      if (!p.alive) continue;

      if (p.pendingExplodeAt !== undefined && this.elapsedTime >= p.pendingExplodeAt) {
        this.damageProp(p, 999);
        continue;
      }

      if (p.held) {
        this.camera.getWorldDirection(_forward);
        _v1.copy(this.camera.position).addScaledVector(_forward, 3.2);
        p.mesh.position.lerp(_v1, 1 - Math.exp(-14 * dt));
        p.vel.set(0, 0, 0);
        this.viewmodels.muzzlePoint.getWorldPosition(_v2);
        const beamDir = _v3.copy(p.mesh.position).sub(_v2);
        const beamLen = Math.max(0.1, beamDir.length());
        this.tetherBeam.position.copy(_v2).addScaledVector(beamDir, 0.5);
        this.tetherBeam.scale.set(
          1 + Math.sin(this.elapsedTime * 22) * 0.22,
          beamLen,
          1 + Math.sin(this.elapsedTime * 22) * 0.22
        );
        this.tetherBeam.quaternion.setFromUnitVectors(_up, beamDir.normalize());
        continue;
      }

      p.vel.y -= this.cvars.sv_gravity * 0.85 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const minY = p.kind === 'barrel' ? 0 : p.halfH;
      if (p.mesh.position.y < minY) {
        p.mesh.position.y = minY;
        p.vel.y = Math.abs(p.vel.y) > 2 ? -p.vel.y * 0.28 : 0;
        p.vel.x *= Math.max(0, 1 - 5.5 * dt);
        p.vel.z *= Math.max(0, 1 - 5.5 * dt);
      }
      this.resolveHorizontalCollisions(
        p.mesh.position,
        p.radius,
        p.mesh.position.y - (p.kind === 'barrel' ? 0 : p.halfH),
        p.mesh.position.y + p.halfH
      );
      p.mesh.position.x = THREE.MathUtils.clamp(p.mesh.position.x, -lim, lim);
      p.mesh.position.z = THREE.MathUtils.clamp(p.mesh.position.z, -lim, lim);

      const speed = p.vel.length();
      if (speed > 8) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (e.group.position.distanceTo(p.mesh.position) < e.radius + p.radius + 0.35) {
            this.damageEnemy(e, Math.round(speed * 2.8), p.label, false);
            p.vel.multiplyScalar(-0.2);
            if (p.kind === 'barrel') {
              this.damageProp(p, 999);
              break;
            }
          }
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    if (!this.currentMap) return;
    const lim = this.currentMap.halfExtent - 1.1;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;

      if (pr.kind === 'grenade') {
        pr.vel.y -= this.cvars.sv_gravity * 0.85 * dt;
      }

      pr.mesh.position.addScaledVector(pr.vel, dt);

      if (pr.mesh.position.y < 0.2) {
        pr.mesh.position.y = 0.2;
        pr.vel.y = Math.abs(pr.vel.y) * (pr.kind === 'orb' ? 0.96 : 0.45);
        pr.bounces++;
      }

      if (Math.abs(pr.mesh.position.x) > lim) {
        pr.mesh.position.x = Math.sign(pr.mesh.position.x) * lim;
        pr.vel.x *= pr.kind === 'orb' ? -0.96 : -0.5;
        pr.bounces++;
      }
      if (Math.abs(pr.mesh.position.z) > lim) {
        pr.mesh.position.z = Math.sign(pr.mesh.position.z) * lim;
        pr.vel.z *= pr.kind === 'orb' ? -0.96 : -0.5;
        pr.bounces++;
      }

      // Check hit against enemies
      let hitEnemy = false;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        _v1.copy(e.group.position).addScaledVector(_up, e.height * 0.55);
        if (_v1.distanceTo(pr.mesh.position) < e.radius + (pr.kind === 'orb' ? 0.75 : 0.45)) {
          if (pr.kind === 'orb') {
            this.damageEnemy(e, 180, 'Orbe AR2', false);
            this.spawnBurst(pr.mesh.position, 0x38bdf8, 14);
            pr.bounces++;
            if (pr.bounces > 4) pr.life = 0;
          } else {
            hitEnemy = true;
            break;
          }
        }
      }

      if (hitEnemy || pr.life <= 0) {
        if (pr.kind === 'grenade') {
          this.triggerExplosion(pr.mesh.position.clone(), 9.2, 165, 'Granada SMG', 0xf97316);
        } else {
          this.triggerExplosion(pr.mesh.position.clone(), 6.0, 120, 'Orbe AR2', 0x38bdf8);
        }
        this.scene.remove(pr.mesh);
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updatePickups(dt: number): void {
    if (!this.currentMap) return;
    for (const pk of this.currentMap.pickups) {
      if (!pk.active) {
        if (this.elapsedTime >= pk.respawnAt) {
          pk.active = true;
          pk.mesh.visible = true;
        }
        continue;
      }
      pk.mesh.rotation.y += dt * 1.4;
      pk.mesh.position.y = pk.baseY + Math.sin(this.elapsedTime * 2.8 + pk.baseY) * 0.12;
      if (this.playerPos.distanceTo(pk.mesh.position) < 1.9) {
        let taken = false;
        if (pk.kind === 'medkit' && this.health < 100) {
          this.health = Math.min(100, this.health + 35);
          this.pickupNotice = '+35 VIDA (Medkit)';
          taken = true;
        } else if (pk.kind === 'battery' && this.suit < 100) {
          this.suit = Math.min(100, this.suit + 35);
          this.auxPower = 100;
          this.pickupNotice = '+35 TRAJE HEV';
          taken = true;
        } else if (pk.kind === 'ammo') {
          this.ammoRes.pistol = Math.min(180, this.ammoRes.pistol + 36);
          this.ammoRes.smg = Math.min(360, this.ammoRes.smg + 90);
          this.ammoRes.shotgun = Math.min(60, this.ammoRes.shotgun + 12);
          this.ammoRes.ar2 = Math.min(180, this.ammoRes.ar2 + 45);
          this.altAmmo.smg = Math.min(6, this.altAmmo.smg + 1);
          this.altAmmo.ar2 = Math.min(6, this.altAmmo.ar2 + 1);
          this.pickupNotice = '+MUNIÇÃO (Todas as armas + Alt-Fire)';
          taken = true;
        }
        if (taken) {
          pk.active = false;
          pk.mesh.visible = false;
          pk.respawnAt = this.elapsedTime + 16;
          this.pickupNoticeTimer = 2.1;
          this.audio.pickup();
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    let aliveCount = 0;
    for (let idx = 0; idx < this.enemies.length; idx++) {
      const e = this.enemies[idx];
      if (!e.alive) continue;
      aliveCount++;
      _v1.copy(this.playerPos).sub(e.group.position);
      const dist = Math.hypot(_v1.x, _v1.z);
      const angle = Math.atan2(_v1.x, _v1.z);
      e.group.rotation.y = angle;

      // Hit-flash recovery
      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        if (e.hitFlash <= 0 && e.flashMat && e.baseColorHex !== undefined) {
          e.flashMat.color.setHex(e.baseColorHex);
          e.flashMat.emissive.setHex(0x000000);
          e.flashMat.emissiveIntensity = 0;
        }
      }

      const eyeA = _v2.set(e.group.position.x, e.group.position.y + e.height * 0.72, e.group.position.z);
      const canSee = this.hasLineOfSight(eyeA, this.playerPos);

      if (e.kind === 'combine') {
        if (dist > 8) {
          const moveSpeed = 3.2 + Math.min(2.2, this.wave * 0.25);
          e.group.position.x += Math.sin(angle) * moveSpeed * dt;
          e.group.position.z += Math.cos(angle) * moveSpeed * dt;
          e.walkPhase += dt * 8.5;
          if (e.leftLeg && e.rightLeg) {
            e.leftLeg.rotation.x = Math.sin(e.walkPhase) * 0.55;
            e.rightLeg.rotation.x = -Math.sin(e.walkPhase) * 0.55;
          }
        } else if (e.leftLeg && e.rightLeg) {
          e.leftLeg.rotation.x = THREE.MathUtils.damp(e.leftLeg.rotation.x, 0, 10, dt);
          e.rightLeg.rotation.x = THREE.MathUtils.damp(e.rightLeg.rotation.x, 0, 10, dt);
        }

        // Apply knockback vel + horizontal collider & separation
        e.group.position.addScaledVector(e.vel, dt);
        e.vel.multiplyScalar(Math.max(0, 1 - 6 * dt));
        if (e.group.position.y > 0) {
          e.vel.y -= this.cvars.sv_gravity * 0.8 * dt;
        } else {
          e.group.position.y = 0;
          e.vel.y = 0;
        }
        this.resolveHorizontalCollisions(e.group.position, e.radius, e.group.position.y, e.group.position.y + e.height);

        if (e.rifleFlash && (e.rifleFlashTimer ?? 0) > 0) {
          e.rifleFlashTimer = (e.rifleFlashTimer ?? 0) - dt;
          e.rifleFlash.visible = (e.rifleFlashTimer ?? 0) > 0;
          e.rifleFlash.rotation.z += dt * 35;
        }
        e.fireCooldown -= dt;
        if (e.fireCooldown <= 0 && dist < 34 && canSee) {
          const elite = Boolean(e.isElite);
          e.fireCooldown = Math.max(elite ? 0.42 : 0.55, (elite ? 1.05 : 1.3) - this.wave * 0.08) + Math.random() * 0.3;
          const start = e.group.position.clone().addScaledVector(_up, 1.25);
          const end = this.playerPos
            .clone()
            .add(new THREE.Vector3((Math.random() - 0.5) * 1.4, -0.2, (Math.random() - 0.5) * 1.4));
          this.spawnTracer(start, end, elite ? 0xf87171 : 0x38bdf8);
          if (e.rifleFlash) {
            e.rifleFlash.visible = true;
            e.rifleFlashTimer = 0.075;
          }
          this.audio.enemyShot();
          if (Math.random() < (elite ? 0.52 : 0.42)) {
            this.damagePlayer((elite ? 11 : 7) + Math.min(5, this.wave), e.group.position);
          }
        }
      } else if (e.kind === 'headcrab') {
        const speed = 4.7;
        if (dist > 1.4) {
          e.group.position.x += Math.sin(angle) * speed * dt;
          e.group.position.z += Math.cos(angle) * speed * dt;
          e.walkPhase += dt * 14;
          if (e.crabLegs) {
            e.crabLegs.forEach((leg, li) => {
              leg.rotation.x = Math.sin(e.walkPhase + li * 1.6) * 0.45;
            });
          }
        }
        e.leapCooldown -= dt;
        if (dist < 4.8 && e.leapCooldown <= 0 && canSee) {
          e.leapCooldown = 1.6;
          e.vel.y = 5.6;
          e.vel.x = Math.sin(angle) * 7.8;
          e.vel.z = Math.cos(angle) * 7.8;
        }
        e.vel.y -= 18 * dt;
        e.group.position.addScaledVector(e.vel, dt);
        if (e.group.position.y < 0) {
          e.group.position.y = 0;
          e.vel.set(0, 0, 0);
        }
        this.resolveHorizontalCollisions(e.group.position, e.radius, e.group.position.y, e.group.position.y + e.height);
        if (dist < 1.6 && e.leapCooldown > 1.1) {
          this.damagePlayer(9, e.group.position);
          e.leapCooldown = 0.9;
        }
      } else if (e.kind === 'turret') {
        if (e.laserLine) {
          const mat = e.laserLine.material as THREE.LineBasicMaterial;
          const posAttr = e.laserLine.geometry.getAttribute('position') as THREE.BufferAttribute;
          const laserDist = canSee && dist < 30 ? dist : 12;
          posAttr.setXYZ(1, 0, 1.38, laserDist);
          posAttr.needsUpdate = true;
          mat.opacity = canSee && dist < 30 ? 0.85 : 0.25;
        }
        if (e.laserCone) {
          (e.laserCone.material as THREE.MeshBasicMaterial).opacity =
            canSee && dist < 30 ? 0.14 : 0.055;
        }
        if (canSee && dist < 30) {
          if (!e.alerted) {
            e.alerted = true;
            this.audio.turretAlert();
          }
          e.fireCooldown -= dt;
          if (e.fireCooldown <= 0) {
            e.fireCooldown = 0.48;
            if (e.turretDrum) e.turretDrum.rotation.x += 0.7;
            const start = e.group.position.clone().addScaledVector(_up, 1.32);
            this.spawnTracer(start, this.playerPos.clone().addScaledVector(_up, -0.15), 0xef4444);
            this.audio.enemyShot();
            if (Math.random() < 0.34) {
              this.damagePlayer(5, e.group.position);
            }
          }
        } else {
          e.alerted = false;
        }
      } else if (e.kind === 'manhack') {
        if (e.manhackBlades) {
          e.manhackBlades.rotation.y += dt * 36;
        }
        e.walkPhase += dt * 4.2;
        const desiredY = 1.65 + Math.sin(e.walkPhase) * 0.25;
        e.group.position.y = THREE.MathUtils.damp(e.group.position.y, desiredY, 5, dt);
        const speed = 5.4 + Math.min(2.4, this.wave * 0.25);
        if (dist > 1.35) {
          e.group.position.x += Math.sin(angle) * speed * dt;
          e.group.position.z += Math.cos(angle) * speed * dt;
          e.group.rotation.x = 0.32;
        } else {
          e.group.rotation.x = 0.1;
        }
        e.leapCooldown -= dt;
        if (dist < 1.85 && e.leapCooldown <= 0) {
          this.damagePlayer(8, e.group.position);
          this.spawnBurst(e.group.position, 0xf87171, 6);
          e.leapCooldown = 0.75;
        }
      } else if (e.kind === 'zombie') {
        e.walkPhase += dt * 4.4;
        const speed = 2.4 + Math.min(1.4, this.wave * 0.14);
        if (dist > 1.55) {
          e.group.position.x += Math.sin(angle) * speed * dt;
          e.group.position.z += Math.cos(angle) * speed * dt;
          this.resolveHorizontalCollisions(
            e.group.position,
            e.radius,
            e.group.position.y,
            e.group.position.y + e.height
          );
          if (e.leftLeg && e.rightLeg) {
            e.leftLeg.rotation.x = Math.sin(e.walkPhase) * 0.48;
            e.rightLeg.rotation.x = -Math.sin(e.walkPhase) * 0.48;
          }
          if (e.zombieLeftArm && e.zombieRightArm) {
            e.zombieLeftArm.rotation.x = -1.15 + Math.sin(e.walkPhase * 1.1) * 0.24;
            e.zombieRightArm.rotation.x = -1.05 - Math.sin(e.walkPhase * 1.1) * 0.24;
          }
          e.group.rotation.z = Math.sin(e.walkPhase * 0.5) * 0.08;
        }
        e.leapCooldown -= dt;
        if (dist < 2.05 && e.leapCooldown <= 0) {
          if (e.zombieLeftArm && e.zombieRightArm) {
            e.zombieLeftArm.rotation.x = -1.75;
            e.zombieRightArm.rotation.x = -1.65;
          }
          this.damagePlayer(12, e.group.position);
          this.spawnBurst(e.group.position.clone().addScaledVector(_up, 1.15), 0xdc2626, 7);
          e.leapCooldown = 0.95;
        }
      }

      // Light separation between mobile enemies so they don't stack
      if (e.kind !== 'turret') {
        for (let j = idx + 1; j < this.enemies.length; j++) {
          const o = this.enemies[j];
          if (!o.alive || o.kind === 'turret') continue;
          const dx = o.group.position.x - e.group.position.x;
          const dz = o.group.position.z - e.group.position.z;
          const d = Math.hypot(dx, dz);
          const minD = e.radius + o.radius;
          if (d > 0.001 && d < minD) {
            const push = (minD - d) * 0.5;
            e.group.position.x -= (dx / d) * push;
            e.group.position.z -= (dz / d) * push;
            o.group.position.x += (dx / d) * push;
            o.group.position.z += (dz / d) * push;
          }
        }
      }
    }

    if (aliveCount === 0 && this.mode === 'playing') {
      this.waveClearDelay += dt;
      if (this.waveClearDelay === dt) {
        this.audio.waveClear();
      }
      if (this.waveClearDelay > 1.8) {
        this.waveClearDelay = 0;
        this.wave++;
        this.health = Math.min(100, this.health + 22);
        this.ammoRes.pistol = Math.min(180, this.ammoRes.pistol + 36);
        this.ammoRes.smg = Math.min(360, this.ammoRes.smg + 90);
        this.ammoRes.shotgun = Math.min(60, this.ammoRes.shotgun + 10);
        this.ammoRes.ar2 = Math.min(180, this.ammoRes.ar2 + 45);
        this.altAmmo.smg = Math.min(6, this.altAmmo.smg + 1);
        this.altAmmo.ar2 = Math.min(6, this.altAmmo.ar2 + 1);
        this.spawnWave(this.wave);
      }
    }
  }

  private updateEffects(dt: number): void {
    // Animate dynamic sky dome FBM clouds, patrolling City Scanners, and atmospheric rain
    if (this.currentMap) {
      this.currentMap.skyUniforms.uTime.value = this.elapsedTime;
      this.currentMap.scanners.forEach((sc, i) => {
        const t = this.elapsedTime * 0.28 + i * 2.1;
        const nx = Math.sin(t) * 18;
        const nz = Math.sin(t * 0.65) * 14 - 4;
        const tx = Math.cos(t) * 18;
        const tz = Math.cos(t * 0.65) * 14 * 0.65;
        sc.position.set(nx, 11.8 + Math.sin(t * 1.4) * 1.1, nz);
        sc.rotation.y = Math.atan2(tx, tz);
      });
      this.currentMap.striders.forEach((st, i) => {
        const s = this.elapsedTime * 0.42 + i * 1.7;
        st.rotation.z = Math.sin(s) * 0.018;
        st.rotation.x = Math.cos(s * 0.7) * 0.014;
        st.position.y = Math.sin(s * 1.1) * 0.22;
      });
      this.currentMap.gunships.forEach((gs) => {
        const a = this.elapsedTime * gs.speed + gs.phase;
        const gx = Math.cos(a) * gs.orbitRadius;
        const gz = Math.sin(a) * gs.orbitRadius - 10;
        const tx = -Math.sin(a) * gs.speed;
        const tz = Math.cos(a) * gs.speed;
        gs.group.position.set(gx, gs.orbitHeight + Math.sin(a * 2.0) * 1.6, gz);
        gs.group.rotation.y = Math.atan2(tx, tz);
        gs.group.rotation.z = gs.speed > 0 ? -0.22 : 0.22;
        gs.rotor.rotation.z += dt * 28;
      });
      this.currentMap.searchlights.forEach((sl, i) => {
        const phase = i === 0 ? 1 : -1;
        sl.rotation.z = phase * (0.2 + Math.sin(this.elapsedTime * 0.35 + i * 2.2) * 0.22);
        sl.rotation.x = Math.cos(this.elapsedTime * 0.24 + i * 1.4) * 0.16;
      });
      this.currentMap.citadelRings.forEach((ring, i) => {
        const pulse = 0.35 + 0.3 * Math.sin(this.elapsedTime * 1.8 - i * 1.1);
        (ring.material as THREE.MeshBasicMaterial).opacity = pulse;
        const sc = 1 + 0.05 * Math.sin(this.elapsedTime * 1.8 - i * 1.1);
        ring.scale.set(sc, sc, 1);
      });
      this.textures.energyShield.offset.y += dt * 0.25;
      if (this.currentMap.steamPoints) {
        const pos = this.currentMap.steamPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) + 1.35 * dt;
          if (y > 5.8) y = 0.2;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
      if (this.currentMap.rainPoints) {
        const pos = this.currentMap.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) - 22 * dt;
          if (y < 0) y = 22;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
    }

    // Tipped-over falling death collapse animation
    for (let i = this.fallingCorpses.length - 1; i >= 0; i--) {
      const fc = this.fallingCorpses[i];
      fc.life -= dt;
      if (fc.life <= 0) {
        this.scene.remove(fc.group);
        this.fallingCorpses.splice(i, 1);
      } else {
        const fallProg = 1 - fc.life / 0.72;
        fc.group.rotation.x = THREE.MathUtils.lerp(0, (Math.PI / 2) * fc.fallDir, Math.min(1, fallProg * 1.6));
        fc.group.position.y = Math.max(-0.2, -fallProg * 0.35);
      }
    }

    // Fading bullet impact holes
    for (let i = this.bulletHoles.length - 1; i >= 0; i--) {
      const bh = this.bulletHoles[i];
      bh.life -= dt;
      if (bh.life <= 0) {
        this.scene.remove(bh.mesh);
        (bh.mesh.material as THREE.Material).dispose();
        this.bulletHoles.splice(i, 1);
      } else if (bh.life < 2) {
        (bh.mesh.material as THREE.MeshBasicMaterial).opacity = (bh.life / 2) * 0.85;
      }
    }

    // Animate Nova Prospekt alarm beacons
    if (this.currentMap?.alarmBeacons.length) {
      for (const ab of this.currentMap.alarmBeacons) {
        const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 5.0 + ab.phase);
        ab.light.intensity = 4 + pulse * 18;
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.line.material as THREE.LineBasicMaterial).opacity = t.life / t.maxLife;
      }
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const prog = 1 - sw.life / sw.maxLife;
        sw.mesh.scale.setScalar(0.5 + prog * sw.maxScale);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.8;
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      } else {
        p.vel.y -= 18 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.mesh.position.y < 0.08) {
          p.mesh.position.y = 0.08;
          p.vel.y *= -0.3;
        }
        p.mesh.scale.setScalar(Math.max(0.1, (p.life / p.maxLife) * 0.8));
      }
    }
    // Spinning ejected shell casings bouncing on the concrete
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt;
      if (sh.life <= 0) {
        this.scene.remove(sh.mesh);
        (sh.mesh.material as THREE.Material).dispose();
        this.shells.splice(i, 1);
      } else {
        sh.vel.y -= 14 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += sh.rotVel.x * dt;
        sh.mesh.rotation.y += sh.rotVel.y * dt;
        sh.mesh.rotation.z += sh.rotVel.z * dt;
        if (sh.mesh.position.y < 0.025) {
          sh.mesh.position.y = 0.025;
          sh.vel.y = Math.abs(sh.vel.y) > 0.6 ? -sh.vel.y * 0.42 : 0;
          sh.vel.x *= 0.65;
          sh.vel.z *= 0.65;
          sh.rotVel.multiplyScalar(0.55);
        }
      }
    }
    // Fading ground explosion scorch craters
    for (let i = this.scorchDecals.length - 1; i >= 0; i--) {
      const sc = this.scorchDecals[i];
      sc.life -= dt;
      if (sc.life <= 0) {
        this.scene.remove(sc.mesh);
        (sc.mesh.material as THREE.Material).dispose();
        this.scorchDecals.splice(i, 1);
      } else if (sc.life < 4) {
        (sc.mesh.material as THREE.MeshBasicMaterial).opacity = (sc.life / 4) * 0.88;
      }
    }
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      this.muzzleLight.intensity =
        this.activeWeapon === 'shotgun' ? 30 : this.activeWeapon === 'ar2' ? 24 : 20;
      this.muzzleLight.color.setHex(this.activeWeapon === 'ar2' ? 0x38bdf8 : 0xffb703);
    } else {
      this.muzzleLight.intensity = 0;
    }
    if (this.explosionLightTimer > 0) {
      this.explosionLightTimer -= dt;
      this.explosionLight.intensity = Math.max(0, (this.explosionLightTimer / 0.22) * 38);
    } else {
      this.explosionLight.intensity = 0;
    }
    this.hitMarkerAlpha = Math.max(0, this.hitMarkerAlpha - dt * 5);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.9);
    if (this.damageAngleTimer > 0) {
      this.damageAngleTimer -= dt;
      if (this.damageAngleTimer <= 0) this.damageAngleRad = null;
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.pickupNoticeTimer > 0) {
      this.pickupNoticeTimer -= dt;
      if (this.pickupNoticeTimer <= 0) this.pickupNotice = null;
    }
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) this.waveBanner = null;
    }
    this.killfeed = this.killfeed.filter((k) => k.expiresAt > this.elapsedTime);
  }

  private buildRadarBlips(): RadarBlip[] {
    const blips: RadarBlip[] = [];
    const range = 30;
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);
    const project = (wx: number, wz: number, kind: RadarBlip['kind']) => {
      const dx = wx - this.playerPos.x;
      const dz = wz - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range) return;
      // Rotate into camera-relative coordinates (up = forward = -z in local)
      const rx = dx * cosY - dz * sinY;
      const ry = dx * sinY + dz * cosY;
      blips.push({ x: rx / range, y: ry / range, kind });
    };

    for (const e of this.enemies) {
      if (!e.alive) continue;
      project(e.group.position.x, e.group.position.z, e.kind === 'turret' ? 'turret' : 'enemy');
    }
    if (this.currentMap) {
      for (const pk of this.currentMap.pickups) {
        if (!pk.active) continue;
        project(pk.mesh.position.x, pk.mesh.position.z, 'pickup');
      }
      for (const p of this.currentMap.props) {
        if (!p.alive || p.kind !== 'barrel') continue;
        project(p.mesh.position.x, p.mesh.position.z, 'barrel');
      }
    }
    return blips;
  }

  private emitHud(): void {
    const meta = SOURCE_MAPS.find((m) => m.id === this.mapId) ?? SOURCE_MAPS[0];
    this.onHud({
      mode: this.mode,
      mapId: this.mapId,
      mapName: meta.name,
      health: Math.round(this.health),
      suit: Math.round(this.suit),
      auxPower: Math.round(this.auxPower),
      flashlightOn: this.flashlightOn,
      weapon: this.activeWeapon,
      ammoInMag: this.ammoMag[this.activeWeapon],
      ammoReserve: this.ammoRes[this.activeWeapon],
      altAmmo:
        this.activeWeapon === 'smg'
          ? this.altAmmo.smg
          : this.activeWeapon === 'ar2'
          ? this.altAmmo.ar2
          : 0,
      reloading: this.reloadTimer > 0,
      holdingPropLabel: this.heldProp?.label ?? null,
      score: this.score,
      kills: this.kills,
      headshots: this.headshots,
      combo: this.combo,
      wave: this.wave,
      enemiesAlive: this.enemies.filter((e) => e.alive).length,
      speedU: Math.round(Math.hypot(this.playerVel.x, this.playerVel.z) * 38),
      fps: this.currentFps,
      showFps: this.cvars.cl_showfps,
      noclip: this.cvars.noclip,
      god: this.cvars.god,
      timescale: this.cvars.timescale,
      pointerLocked: this.pointerLocked,
      hitMarkerAlpha: this.hitMarkerAlpha,
      hitMarkerCrit: this.hitMarkerCrit,
      damageFlash: this.damageFlash,
      damageAngleRad: this.damageAngleRad,
      pickupNotice: this.pickupNotice,
      waveBanner: this.waveBanner,
      targetInfo: this.targetInfo,
      radarBlips: this.mode === 'playing' ? this.buildRadarBlips() : [],
      killfeed: this.killfeed,
      bestScore: this.records.bestScore,
      bestWave: this.records.bestWave,
      totalHeadshots: this.records.totalHeadshots,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, Math.max(0.001, rawDt)) * this.cvars.timescale;
    this.elapsedTime += dt;

    this.fpsSamples++;
    this.fpsTimer += rawDt;
    if (this.fpsTimer >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsTimer);
      this.fpsSamples = 0;
      this.fpsTimer = 0;
    }

    if (this.mode === 'menu') {
      const r = 18;
      this.camera.position.set(
        Math.sin(this.elapsedTime * 0.14) * r,
        7.5,
        Math.cos(this.elapsedTime * 0.14) * r
      );
      this.camera.lookAt(0, 3.5, -10);
      this.viewmodels.root.visible = false;
      this.updateEffects(dt);
    } else {
      this.viewmodels.root.visible = true;
      if (this.mode === 'playing' && !this.consoleOpen) {
        this.updatePlayer(dt);
        this.updateProps(dt);
        this.updateProjectiles(dt);
        this.updatePickups(dt);
        this.updateEnemies(dt);
      }
      this.updateEffects(dt);
    }

    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync =
        typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        this.frameId = window.setTimeout(this.tick, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private onResize = () => {
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.consoleOpen || (e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (this.mode !== 'playing') return;
    this.keys.add(e.code);
    if (e.code === 'Digit1') this.switchWeapon('crowbar');
    else if (e.code === 'Digit2') this.switchWeapon('pistol');
    else if (e.code === 'Digit3') this.switchWeapon('smg');
    else if (e.code === 'Digit4') this.switchWeapon('shotgun');
    else if (e.code === 'Digit5') this.switchWeapon('ar2');
    else if (e.code === 'Digit6' || e.code === 'KeyG') this.switchWeapon('gravitygun');
    else if (e.code === 'KeyR') this.tryReload();
    else if (e.code === 'KeyF') {
      this.flashlightOn = !this.flashlightOn;
      this.audio.flashlight();
    } else if (e.code === 'KeyE') {
      this.handleGrabAction();
    } else if (e.code === 'KeyQ') {
      this.handleSecondaryAction();
    } else if (e.code === 'Escape') {
      this.pauseGame();
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.mode !== 'playing' || this.consoleOpen) return;
    const sens = 0.0022 * this.cvars.sensitivity;
    if (this.pointerLocked) {
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -1.45, 1.45);
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.yaw -= dx * sens * 1.4;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * 1.4, -1.45, 1.45);
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.mode !== 'playing' || this.consoleOpen) return;
    this.audio.unlock();
    if (!this.pointerLocked) {
      this.requestPointerLock();
      this.draggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.firePrimary();
    } else if (e.button === 2) {
      this.handleSecondaryAction();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseDownLeft = false;
    this.draggingLook = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (this.mode !== 'playing' || this.consoleOpen) return;
    const idx = WEAPON_ORDER.indexOf(this.activeWeapon);
    const next = (idx + (e.deltaY > 0 ? 1 : -1) + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.switchWeapon(WEAPON_ORDER[next]);
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    dom.addEventListener('mousedown', this.onMouseDown);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenu);
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(this.onResize);
      ro.observe(this.container);
      this.resizeObserver = ro;
    }
  }

  private resizeObserver: ResizeObserver | null = null;

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.exitPointerLock();
    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    dom.removeEventListener('mousedown', this.onMouseDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    this.resizeObserver?.disconnect();
    this.clearEntities();
    this.sharedParticleGeo.dispose();
    this.sharedShockwaveGeo.dispose();
    this.sharedGrenadeGeo.dispose();
    this.sharedOrbGeo.dispose();
    this.sharedShellGeo.dispose();
    this.sharedScorchGeo.dispose();
    this.sharedBulletHoleGeo.dispose();
    this.sharedTetherGeo.dispose();
    this.composer?.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
