import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SourceAudio } from './audio';
import { buildSourceMap, type BuiltMap, type ColliderBox, type PhysicsProp } from './maps';
import {
  buildCombineModel,
  buildHeadcrabModel,
  buildTurretModel,
  buildWeaponViewmodels,
  type WeaponViewmodelBundle,
} from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  DEFAULT_CVARS,
  loadSourceRecords,
  saveSourceRecords,
  SOURCE_MAPS,
  WEAPON_DEFS,
  type ConsoleEntry,
  type GameModeState,
  type KillfeedItem,
  type SourceCVars,
  type SourceHudSnapshot,
  type SourceMapId,
  type WeaponId,
} from './types';

interface EnemyEntity {
  id: number;
  kind: 'combine' | 'headcrab' | 'turret';
  name: string;
  group: THREE.Group;
  hp: number;
  maxHp: number;
  radius: number;
  height: number;
  vel: THREE.Vector3;
  fireCooldown: number;
  leapCooldown: number;
  alive: boolean;
  hitFlash: number;
  eyeMat?: THREE.MeshStandardMaterial;
}

interface TracerEffect {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface ParticleEffect {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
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

export class SourceEngine {
  private container: HTMLElement;
  private onHud: (hud: SourceHudSnapshot) => void;
  private onConsole: (entries: ConsoleEntry[]) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private flashlight: THREE.SpotLight;
  private muzzleLight: THREE.PointLight;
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
  private grounded = true;
  private crouching = false;
  private eyeHeight = 1.72;
  private health = 100;
  private suit = 60;
  private auxPower = 100;
  private flashlightOn = false;
  private score = 0;
  private kills = 0;
  private wave = 1;
  private bobTime = 0;
  private stepAccum = 0;
  private recoilPitch = 0;
  private weaponSwingT = 0;
  private weaponFireCooldown = 0;
  private reloadTimer = 0;
  private activeWeapon: WeaponId = 'pistol';
  private ammoMag: Record<WeaponId, number> = { crowbar: 0, pistol: 18, smg: 45, gravitygun: 0 };
  private ammoRes: Record<WeaponId, number> = { crowbar: 0, pistol: 90, smg: 180, gravitygun: 0 };
  private heldProp: PhysicsProp | null = null;
  private tetherLine: THREE.Line;

  // Juice / feedback
  private hitMarkerAlpha = 0;
  private damageFlash = 0;
  private muzzleFlashTimer = 0;
  private pickupNotice: string | null = null;
  private pickupNoticeTimer = 0;
  private killfeed: KillfeedItem[] = [];
  private seqId = 1;
  private consoleEntries: ConsoleEntry[] = [];
  private records = loadSourceRecords();

  // Entities & FX
  private enemies: EnemyEntity[] = [];
  private tracers: TracerEffect[] = [];
  private particles: ParticleEffect[] = [];
  private sharedParticleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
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
    this.renderer.toneMappingExposure = 1.08;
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

    // Lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xb7cde0, 0x5c5b55, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 1.6);
    this.keyLight.position.set(28, 46, 26);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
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

    // HEV Suit flashlight attached to camera
    this.flashlight = new THREE.SpotLight(0xfff7e6, 0, 34, Math.PI / 5.5, 0.45, 1.4);
    this.flashlight.position.set(0.18, -0.1, 0);
    this.flashlight.target.position.set(0, -0.1, -12);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);

    // Muzzle flash light
    this.muzzleLight = new THREE.PointLight(0xffb703, 0, 12, 2);
    this.muzzleLight.position.set(0.24, -0.12, -0.9);
    this.camera.add(this.muzzleLight);

    // Viewmodels
    this.viewmodels = buildWeaponViewmodels();
    this.camera.add(this.viewmodels.root);
    this.updateViewmodelVisibility();

    // Gravity Gun tether line
    const tetherGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const tetherMat = new THREE.LineBasicMaterial({ color: 0xff9f1c, transparent: true, opacity: 0.9 });
    this.tetherLine = new THREE.Line(tetherGeo, tetherMat);
    this.tetherLine.visible = false;
    this.scene.add(this.tetherLine);

    // Procedural PBR textures
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Initial map load
    this.loadMap('c17_plaza', true);
    this.logConsole('out', 'Wazzima Source Engine (Three.js PBR) inicializado.');
    this.logConsole('out', 'Digite "help" para listar comandos clássicos (sv_cheats, god, noclip, impulse 101, map…).');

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
      ...this.consoleEntries.slice(-80),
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
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
    }
    this.tracers = [];
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
    this.heldProp = null;
    this.tetherLine.visible = false;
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
    this.eyeHeight = 1.72;
    this.grounded = true;
    this.health = 100;
    this.suit = 60;
    this.auxPower = 100;
    this.score = 0;
    this.kills = 0;
    this.wave = 1;
    this.ammoMag = { crowbar: 0, pistol: 18, smg: 45, gravitygun: 0 };
    this.ammoRes = { crowbar: 0, pistol: 90, smg: 180, gravitygun: 0 };
    this.reloadTimer = 0;
    this.activeWeapon = 'pistol';
    this.waveClearDelay = 0;
    this.updateViewmodelVisibility();
    this.applyWireframe();

    this.spawnWave(1);
    if (!keepMenu) this.mode = 'playing';
    this.emitHud();
  }

  private spawnWave(waveNum: number): void {
    if (!this.currentMap) return;
    const spawns = this.currentMap.enemySpawns;
    const count = Math.min(10, 3 + waveNum * 2);
    for (let i = 0; i < count; i++) {
      const sp = spawns[i % spawns.length];
      const jitterX = (Math.random() - 0.5) * 3.0;
      const jitterZ = (Math.random() - 0.5) * 3.0;
      const x = THREE.MathUtils.clamp(sp.x + jitterX, -this.currentMap.halfExtent + 3, this.currentMap.halfExtent - 3);
      const z = THREE.MathUtils.clamp(sp.z + jitterZ, -this.currentMap.halfExtent + 3, this.currentMap.halfExtent - 3);

      let kind: EnemyEntity['kind'] = 'combine';
      if (this.mapId === 'arena_dm') {
        kind = i % 3 === 0 ? 'headcrab' : i % 5 === 0 ? 'turret' : 'combine';
      } else if (waveNum >= 2 && i % 4 === 2) {
        kind = 'headcrab';
      } else if (i === count - 1 && waveNum >= 2) {
        kind = 'turret';
      }

      if (kind === 'combine') {
        const { group } = buildCombineModel();
        group.position.set(x, 0, z);
        this.scene.add(group);
        this.enemies.push({
          id: this.seqId++,
          kind,
          name: 'Soldado Combine',
          group,
          hp: 60 + waveNum * 8,
          maxHp: 60 + waveNum * 8,
          radius: 0.55,
          height: 1.85,
          vel: new THREE.Vector3(),
          fireCooldown: 0.8 + Math.random() * 1.2,
          leapCooldown: 0,
          alive: true,
          hitFlash: 0,
        });
      } else if (kind === 'headcrab') {
        const group = buildHeadcrabModel();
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
          leapCooldown: 0.8 + Math.random(),
          alive: true,
          hitFlash: 0,
        });
      } else {
        const { group, eyeMat } = buildTurretModel();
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
          alive: true,
          hitFlash: 0,
          eyeMat,
        });
      }
    }
    this.addKillfeed(`Onda ${waveNum} iniciada (${count} alvos)`, 'cyan');
  }

  public executeConsoleCommand(raw: string): void {
    const trimmed = raw.trim();
    if (!trimmed) return;
    this.logConsole('input', `] ${trimmed}`);
    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts[1];

    const requireCheats = () => {
      if (!this.cvars.sv_cheats) {
        this.logConsole('warn', 'Comando requer "sv_cheats 1".');
        return false;
      }
      return true;
    };

    switch (cmd) {
      case 'help':
        this.logConsole('out', 'Comandos: help, map <c17_plaza|canal_sector|arena_dm>, restart, sv_cheats <0|1>, god, noclip, impulse 101, sv_gravity <n>, fov_desired <60-110>, sensitivity <n>, cl_showfps <0|1>, mat_wireframe <0|1>, volume <0-1>, kill, clear');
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
      case 'impulse':
        if (arg === '101') {
          if (!requireCheats()) break;
          this.health = 100;
          this.suit = 100;
          this.auxPower = 100;
          this.ammoMag = { crowbar: 0, pistol: 18, smg: 45, gravitygun: 0 };
          this.ammoRes = { crowbar: 0, pistol: 180, smg: 360, gravitygun: 0 };
          this.audio.pickup();
          this.logConsole('out', 'impulse 101: Vida, traje e munição restaurados.');
        } else {
          this.logConsole('warn', 'Uso: impulse 101');
        }
        break;
      case 'sv_gravity': {
        const val = Number(arg);
        if (!Number.isFinite(val)) {
          this.logConsole('out', `sv_gravity = ${this.cvars.sv_gravity}`);
        } else {
          this.cvars.sv_gravity = THREE.MathUtils.clamp(val, 2, 60);
          this.logConsole('out', `sv_gravity = ${this.cvars.sv_gravity}`);
        }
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
    this.updateViewmodelVisibility();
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
      this.tetherLine.visible = false;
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

  private handleSecondaryAction(): void {
    if (this.mode !== 'playing' || this.consoleOpen) return;
    if (this.activeWeapon === 'gravitygun') {
      if (this.heldProp) {
        this.ifHeldRelease();
        this.audio.gravGrab();
        return;
      }
      this.tryGrabProp();
    } else {
      // Allow E/Right-click quick grab with gravity feel
      if (this.heldProp) {
        this.ifHeldRelease();
      } else {
        this.tryGrabProp();
      }
    }
  }

  private tryGrabProp(): void {
    if (!this.currentMap) return;
    this.camera.getWorldDirection(_forward);
    let best: PhysicsProp | null = null;
    let bestDist = 11;
    for (const p of this.currentMap.props) {
      if (!p.alive) continue;
      _v1.copy(p.mesh.position).sub(this.camera.position);
      const dist = _v1.length();
      if (dist > bestDist) continue;
      _v1.normalize();
      if (_v1.dot(_forward) > 0.86) {
        bestDist = dist;
        best = p;
      }
    }
    if (best) {
      best.held = true;
      this.heldProp = best;
      this.tetherLine.visible = true;
      this.audio.gravGrab();
    }
  }

  private firePrimary(): void {
    if (this.weaponFireCooldown > 0 || this.reloadTimer > 0) return;
    const def = WEAPON_DEFS[this.activeWeapon];

    if (this.activeWeapon === 'gravitygun') {
      this.weaponFireCooldown = 1 / def.fireRate;
      this.weaponSwingT = 1;
      this.camera.getWorldDirection(_forward);
      if (this.heldProp) {
        const prop = this.heldProp;
        prop.held = false;
        this.heldProp = null;
        this.tetherLine.visible = false;
        prop.vel.copy(_forward).multiplyScalar(28);
        prop.vel.y += 3.5;
        this.recoilPitch += def.recoil;
        this.audio.gravPunt();
        return;
      }
      // Punt closest prop in cone
      if (this.currentMap) {
        for (const p of this.currentMap.props) {
          if (!p.alive) continue;
          _v1.copy(p.mesh.position).sub(this.camera.position);
          const dist = _v1.length();
          if (dist < 13 && _v1.normalize().dot(_forward) > 0.84) {
            p.vel.copy(_forward).multiplyScalar(26);
            p.vel.y += 4;
            this.audio.gravPunt();
            this.recoilPitch += def.recoil;
            return;
          }
        }
      }
      // Blast impulse against nearby enemies
      for (const e of this.enemies) {
        if (!e.alive) continue;
        _v1.copy(e.group.position).addScaledVector(_up, e.height * 0.5).sub(this.camera.position);
        const dist = _v1.length();
        if (dist < 9 && _v1.normalize().dot(_forward) > 0.85) {
          e.vel.copy(_forward).multiplyScalar(14);
          e.vel.y += 4.5;
          this.damageEnemy(e, 28, 'Arma de Gravidade');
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
          this.damageEnemy(e, def.damage, 'Pé de Cabra');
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

    // Firearm (pistol or SMG)
    if (this.ammoMag[this.activeWeapon] <= 0) {
      this.tryReload();
      return;
    }
    this.ammoMag[this.activeWeapon]--;
    this.weaponFireCooldown = 1 / def.fireRate;
    this.recoilPitch += def.recoil;
    this.muzzleFlashTimer = 0.045;
    this.weaponSwingT = 0.6;
    if (this.activeWeapon === 'pistol') this.audio.pistolShot();
    else this.audio.smgShot();

    // Hitscan raycast with spread
    this.camera.getWorldDirection(_forward);
    _forward.x += (Math.random() - 0.5) * def.spread;
    _forward.y += (Math.random() - 0.5) * def.spread;
    _forward.z += (Math.random() - 0.5) * def.spread;
    _forward.normalize();

    this.raycaster.set(this.camera.position, _forward);
    this.raycaster.far = def.range;

    let closestDist = def.range;
    let hitEnemy: EnemyEntity | null = null;
    let hitProp: PhysicsProp | null = null;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      _v1.copy(e.group.position).addScaledVector(_up, e.height * 0.55);
      const t = _v1.clone().sub(this.camera.position).dot(_forward);
      if (t <= 0 || t >= closestDist) continue;
      _v2.copy(this.camera.position).addScaledVector(_forward, t);
      if (_v2.distanceTo(_v1) <= e.radius + 0.35) {
        closestDist = t;
        hitEnemy = e;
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
        }
      }
    }

    const endPt = _v3.copy(this.camera.position).addScaledVector(_forward, closestDist).clone();
    const startPt = new THREE.Vector3();
    this.viewmodels.muzzlePoint.getWorldPosition(startPt);
    this.spawnTracer(startPt, endPt, 0xffd166);

    if (hitEnemy) {
      this.damageEnemy(hitEnemy, def.damage, def.name);
      this.spawnBurst(endPt, 0x38bdf8, 5);
    } else if (hitProp) {
      this.damageProp(hitProp, def.damage);
      hitProp.vel.addScaledVector(_forward, 4.2);
      this.spawnBurst(endPt, hitProp.kind === 'barrel' ? 0xf97316 : 0xb45309, 5);
    } else {
      this.spawnBurst(endPt, 0xd1d5db, 3);
    }

    if (this.ammoMag[this.activeWeapon] === 0 && this.ammoRes[this.activeWeapon] > 0) {
      this.tryReload();
    }
  }

  private damageProp(p: PhysicsProp, amount: number): void {
    if (!p.alive) return;
    p.hp -= amount;
    if (p.hp <= 0) {
      p.alive = false;
      if (this.heldProp === p) this.ifHeldRelease();
      this.currentMap?.root.remove(p.mesh);
      if (p.kind === 'barrel') {
        this.triggerExplosion(p.mesh.position.clone());
      } else {
        this.spawnBurst(p.mesh.position, 0x9c7244, 10);
      }
    }
  }

  private triggerExplosion(pos: THREE.Vector3): void {
    this.audio.explosion();
    this.spawnBurst(pos, 0xff6b00, 22);
    this.spawnBurst(pos, 0xffd166, 12);
    const radius = 8.5;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dist = e.group.position.distanceTo(pos);
      if (dist < radius) {
        const dmg = Math.round(135 * (1 - dist / radius));
        this.damageEnemy(e, dmg, 'Barril Explosivo');
      }
    }
    const pDist = this.playerPos.distanceTo(pos);
    if (pDist < radius) {
      this.damagePlayer(Math.round(32 * (1 - pDist / radius)));
    }
    if (this.currentMap) {
      for (const other of this.currentMap.props) {
        if (!other.alive) continue;
        const dist = other.mesh.position.distanceTo(pos);
        if (dist < radius) {
          _v1.copy(other.mesh.position).sub(pos).normalize().multiplyScalar(14);
          _v1.y += 6;
          other.vel.add(_v1);
          if (other.kind === 'barrel') {
            window.setTimeout(() => this.damageProp(other, 40), 140);
          }
        }
      }
    }
  }

  private damageEnemy(e: EnemyEntity, amount: number, source: string): void {
    if (!e.alive) return;
    e.hp -= amount;
    e.hitFlash = 0.14;
    this.hitMarkerAlpha = 1;
    this.audio.hitConfirm();
    if (e.hp <= 0) {
      e.alive = false;
      this.scene.remove(e.group);
      this.kills++;
      const pts = e.kind === 'turret' ? 150 : e.kind === 'combine' ? 100 : 60;
      this.score += pts;
      this.addKillfeed(`${e.name} eliminado (${source}) +${pts}`, 'amber');
      this.spawnBurst(e.group.position.clone().addScaledVector(_up, e.height * 0.5), 0x38bdf8, 12);
      this.audio.enemyDown();

      if (this.score > this.records.bestScore || this.wave > this.records.bestWave) {
        this.records = {
          bestScore: Math.max(this.records.bestScore, this.score),
          bestWave: Math.max(this.records.bestWave, this.wave),
          totalKills: this.records.totalKills + 1,
        };
        saveSourceRecords(this.records);
      }
    }
  }

  private damagePlayer(amount: number): void {
    if (this.cvars.god || this.mode !== 'playing' || amount <= 0) return;
    const absorbed = Math.min(this.suit, Math.round(amount * 0.55));
    this.suit -= absorbed;
    this.health = Math.max(0, this.health - (amount - absorbed));
    this.damageFlash = Math.min(1, this.damageFlash + 0.55);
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
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.08, maxLife: 0.08 });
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
          (Math.random() - 0.5) * 9,
          2 + Math.random() * 6,
          (Math.random() - 0.5) * 9
        ),
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65,
      });
    }
  }

  private resolveHorizontalCollisions(pos: THREE.Vector3, radius: number, feetY: number, headY: number): void {
    if (!this.currentMap) return;
    const lim = this.currentMap.halfExtent - 1.1;
    pos.x = THREE.MathUtils.clamp(pos.x, -lim, lim);
    pos.z = THREE.MathUtils.clamp(pos.z, -lim, lim);

    for (const b of this.currentMap.colliders) {
      if (headY <= b.minY + 0.1 || feetY >= b.maxY - 0.15) continue;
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

  private floorAt(pos: THREE.Vector3, radius: number, colliders: ColliderBox[]): number {
    let best = 0;
    for (const b of colliders) {
      if (
        pos.x + radius > b.minX &&
        pos.x - radius < b.maxX &&
        pos.z + radius > b.minZ &&
        pos.z - radius < b.maxZ
      ) {
        if (this.playerPos.y - this.eyeHeight >= b.maxY - 0.55) {
          best = Math.max(best, b.maxY);
        }
      }
    }
    return best;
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
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && this.auxPower > 5 && (wishForward !== 0 || wishRight !== 0);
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

    const targetEye = this.crouching ? 1.1 : 1.72;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 12, dt);

    // Build horizontal wish direction from yaw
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
      // Source-style friction + accelerate / airAccelerate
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
        // Air strafing (classic Source bhop feel)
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
        const floorY = this.floorAt(this.playerPos, 0.4, this.currentMap.colliders);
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
    this.camera.position.set(this.playerPos.x, this.playerPos.y + bobY, this.playerPos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.45, 1.45);

    this.flashlight.intensity = this.flashlightOn ? 22 : 0;

    // Reload timer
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

    // Viewmodel sway/kick
    this.weaponSwingT = Math.max(0, this.weaponSwingT - dt * 5.2);
    this.viewmodels.root.position.y = Math.sin(this.bobTime * 0.5) * 0.008 - (this.reloadTimer > 0 ? 0.09 : 0);
    this.viewmodels.root.position.z = this.weaponSwingT * 0.08;
    this.viewmodels.root.rotation.x = this.weaponSwingT * (this.activeWeapon === 'crowbar' ? 0.55 : 0.14);
    this.viewmodels.gravGlow.scale.setScalar(this.heldProp ? 1.35 + Math.sin(this.elapsedTime * 16) * 0.2 : 1.0);
  }

  private updateProps(dt: number): void {
    if (!this.currentMap) return;
    const lim = this.currentMap.halfExtent - 1.4;
    for (const p of this.currentMap.props) {
      if (!p.alive) continue;
      if (p.held) {
        this.camera.getWorldDirection(_forward);
        _v1.copy(this.camera.position).addScaledVector(_forward, 3.2);
        p.mesh.position.lerp(_v1, 1 - Math.exp(-14 * dt));
        p.vel.set(0, 0, 0);
        // Update tether
        this.viewmodels.muzzlePoint.getWorldPosition(_v2);
        const posAttr = this.tetherLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        posAttr.setXYZ(0, _v2.x, _v2.y, _v2.z);
        posAttr.setXYZ(1, p.mesh.position.x, p.mesh.position.y, p.mesh.position.z);
        posAttr.needsUpdate = true;
        continue;
      }
      // Physics integration
      p.vel.y -= this.cvars.sv_gravity * 0.85 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const minY = p.kind === 'barrel' ? 0 : p.halfH;
      if (p.mesh.position.y < minY) {
        p.mesh.position.y = minY;
        p.vel.y = Math.abs(p.vel.y) > 2 ? -p.vel.y * 0.25 : 0;
        p.vel.x *= Math.max(0, 1 - 5.5 * dt);
        p.vel.z *= Math.max(0, 1 - 5.5 * dt);
      }
      p.mesh.position.x = THREE.MathUtils.clamp(p.mesh.position.x, -lim, lim);
      p.mesh.position.z = THREE.MathUtils.clamp(p.mesh.position.z, -lim, lim);

      // High-speed prop impact damages enemies / explodes barrels!
      const speed = p.vel.length();
      if (speed > 8) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (e.group.position.distanceTo(p.mesh.position) < e.radius + p.radius + 0.35) {
            this.damageEnemy(e, Math.round(speed * 2.6), p.label);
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
      if (this.playerPos.distanceTo(pk.mesh.position) < 1.8) {
        let taken = false;
        if (pk.kind === 'medkit' && this.health < 100) {
          this.health = Math.min(100, this.health + 35);
          this.pickupNotice = '+35 VIDA (Medkit)';
          taken = true;
        } else if (pk.kind === 'battery' && this.suit < 100) {
          this.suit = Math.min(100, this.suit + 30);
          this.auxPower = 100;
          this.pickupNotice = '+30 TRAJE HEV';
          taken = true;
        } else if (pk.kind === 'ammo') {
          this.ammoRes.pistol = Math.min(180, this.ammoRes.pistol + 36);
          this.ammoRes.smg = Math.min(360, this.ammoRes.smg + 90);
          this.pickupNotice = '+MUNIÇÃO (9mm & SMG)';
          taken = true;
        }
        if (taken) {
          pk.active = false;
          pk.mesh.visible = false;
          pk.respawnAt = this.elapsedTime + 18;
          this.pickupNoticeTimer = 2.0;
          this.audio.pickup();
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    let aliveCount = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      aliveCount++;
      _v1.copy(this.playerPos).sub(e.group.position);
      const dist = Math.hypot(_v1.x, _v1.z);
      const angle = Math.atan2(_v1.x, _v1.z);
      e.group.rotation.y = angle;

      if (e.hitFlash > 0) e.hitFlash -= dt;

      if (e.kind === 'combine') {
        if (dist > 8) {
          const moveSpeed = 3.1 + Math.min(2, this.wave * 0.25);
          e.group.position.x += Math.sin(angle) * moveSpeed * dt;
          e.group.position.z += Math.cos(angle) * moveSpeed * dt;
        }
        e.fireCooldown -= dt;
        if (e.fireCooldown <= 0 && dist < 32) {
          e.fireCooldown = Math.max(0.55, 1.35 - this.wave * 0.08) + Math.random() * 0.4;
          const start = e.group.position.clone().addScaledVector(_up, 1.25);
          const end = this.playerPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, -0.2, (Math.random() - 0.5) * 1.4));
          this.spawnTracer(start, end, 0x38bdf8);
          this.audio.enemyShot();
          if (Math.random() < 0.42) this.damagePlayer(7 + Math.min(5, this.wave));
        }
      } else if (e.kind === 'headcrab') {
        const speed = 4.6;
        if (dist > 1.4) {
          e.group.position.x += Math.sin(angle) * speed * dt;
          e.group.position.z += Math.cos(angle) * speed * dt;
        }
        e.leapCooldown -= dt;
        if (dist < 4.5 && e.leapCooldown <= 0) {
          e.leapCooldown = 1.6;
          e.vel.y = 5.4;
          e.vel.x = Math.sin(angle) * 7.5;
          e.vel.z = Math.cos(angle) * 7.5;
        }
        e.vel.y -= 18 * dt;
        e.group.position.addScaledVector(e.vel, dt);
        if (e.group.position.y < 0) {
          e.group.position.y = 0;
          e.vel.set(0, 0, 0);
        }
        if (dist < 1.55 && e.leapCooldown > 1.1) {
          this.damagePlayer(9);
          e.leapCooldown = 0.9;
        }
      } else if (e.kind === 'turret') {
        e.fireCooldown -= dt;
        if (e.fireCooldown <= 0 && dist < 28) {
          e.fireCooldown = 0.48;
          const start = e.group.position.clone().addScaledVector(_up, 1.32);
          this.spawnTracer(start, this.playerPos.clone().addScaledVector(_up, -0.15), 0xef4444);
          this.audio.enemyShot();
          if (Math.random() < 0.34) this.damagePlayer(5);
        }
      }
    }

    if (aliveCount === 0 && this.mode === 'playing') {
      this.waveClearDelay += dt;
      if (this.waveClearDelay > 1.8) {
        this.waveClearDelay = 0;
        this.wave++;
        this.health = Math.min(100, this.health + 20);
        this.ammoRes.pistol = Math.min(180, this.ammoRes.pistol + 36);
        this.ammoRes.smg = Math.min(360, this.ammoRes.smg + 90);
        this.spawnWave(this.wave);
      }
    }
  }

  private updateEffects(dt: number): void {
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
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      this.muzzleLight.intensity = 18;
    } else {
      this.muzzleLight.intensity = 0;
    }
    this.hitMarkerAlpha = Math.max(0, this.hitMarkerAlpha - dt * 5);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.9);
    if (this.pickupNoticeTimer > 0) {
      this.pickupNoticeTimer -= dt;
      if (this.pickupNoticeTimer <= 0) this.pickupNotice = null;
    }
    this.killfeed = this.killfeed.filter((k) => k.expiresAt > this.elapsedTime);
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
      reloading: this.reloadTimer > 0,
      holdingPropLabel: this.heldProp?.label ?? null,
      score: this.score,
      kills: this.kills,
      wave: this.wave,
      enemiesAlive: this.enemies.filter((e) => e.alive).length,
      speedU: Math.round(Math.hypot(this.playerVel.x, this.playerVel.z) * 38), // Hammer units/s feel
      fps: this.currentFps,
      showFps: this.cvars.cl_showfps,
      noclip: this.cvars.noclip,
      god: this.cvars.god,
      pointerLocked: this.pointerLocked,
      hitMarkerAlpha: this.hitMarkerAlpha,
      damageFlash: this.damageFlash,
      pickupNotice: this.pickupNotice,
      killfeed: this.killfeed,
      bestScore: this.records.bestScore,
      bestWave: this.records.bestWave,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsedTime += dt;

    this.fpsSamples++;
    this.fpsTimer += rawDt;
    if (this.fpsTimer >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / this.fpsTimer);
      this.fpsSamples = 0;
      this.fpsTimer = 0;
    }

    if (this.mode === 'menu') {
      // Gentle atmospheric orbit over the plaza/arena behind the title overlay
      const r = 18;
      this.camera.position.set(Math.sin(this.elapsedTime * 0.14) * r, 7.5, Math.cos(this.elapsedTime * 0.14) * r);
      this.camera.lookAt(0, 3.5, -14);
      this.viewmodels.root.visible = false;
    } else {
      this.viewmodels.root.visible = true;
      if (this.mode === 'playing' && !this.consoleOpen) {
        this.updatePlayer(dt);
        this.updateProps(dt);
        this.updatePickups(dt);
        this.updateEnemies(dt);
      }
      this.updateEffects(dt);
    }

    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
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
      const sync = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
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

  // Event listeners
  private onResize = () => {
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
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
    else if (e.code === 'Digit4' || e.code === 'KeyG') this.switchWeapon('gravitygun');
    else if (e.code === 'KeyR') this.tryReload();
    else if (e.code === 'KeyF') {
      this.flashlightOn = !this.flashlightOn;
      this.audio.flashlight();
    } else if (e.code === 'KeyE') {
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
    const order: WeaponId[] = ['crowbar', 'pistol', 'smg', 'gravitygun'];
    const idx = order.indexOf(this.activeWeapon);
    const next = (idx + (e.deltaY > 0 ? 1 : -1) + order.length) % order.length;
    this.switchWeapon(order[next]);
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
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
