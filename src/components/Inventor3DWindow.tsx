import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  Box,
  ChevronDown,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FilePlus2,
  FileSpreadsheet,
  Focus,
  FolderOpen,
  Grid3X3,
  Layers,
  Link2,
  Lock,
  Magnet,
  Maximize2,
  MousePointer2,
  Move,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Scissors,
  Search,
  SlidersHorizontal,
  SunMoon,
  Table2,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  INVENTOR_MATERIALS,
  INVENTOR_MATERIAL_LIST,
} from '../lib/inventor3d/materials';
import {
  buildAssemblyBomRows,
  buildCircularPatternParts,
  buildInventorPartGroup,
  buildLinearPatternParts,
  computeAssemblyMassProperties,
  computePartMassKg,
  computePartSurfaceAreaCm2,
  computePartVolumeCm3,
  detectAssemblyInterferences,
  disposeThreeObject,
} from '../lib/inventor3d/geometryBuilder';
import {
  downloadInventorFile,
  exportBlueprintSvg,
  exportBomCsv,
  exportGroupToObj,
  exportGroupToStl,
} from '../lib/inventor3d/exporters';
import {
  INVENTOR_SAMPLES,
  createBlankPartAssembly,
  createGearboxAssemblySample,
} from '../lib/inventor3d/samples';
import {
  INVENTOR_FEATURE_LABELS,
  type InventorAssembly,
  type InventorDisplayStyle,
  type InventorFeatureKind,
  type InventorInterferencePair,
  type InventorMate,
  type InventorMaterialId,
  type InventorPart,
  type InventorSectionAxis,
  type InventorViewPreset,
  defaultParamsForKind,
  makeInventorId,
} from '../lib/inventor3d/types';

const AUTOSAVE_KEY = 'wazzima-cadwaz-autosave-v2';
const LEGACY_AUTOSAVE_KEY = 'wazzima-inventor3d-autosave-v1';
const MAX_UNDO = 40;

type CadWazTool = 'select' | 'move' | 'rotate' | 'measure';

const FEATURE_KINDS: InventorFeatureKind[] = [
  'spur_gear',
  'bevel_gear',
  'worm_screw',
  'pulley_belt',
  'coupling_jaw',
  'flange',
  'bracket_l',
  'cylinder_shaft',
  'threaded_rod',
  'linear_rail',
  'bearing_ring',
  'hex_bolt',
  'hex_nut',
  'washer_flat',
  'hex_standoff',
  'pipe_elbow',
  'pipe_tee',
  'spring_coil',
  'cone_nozzle',
  'i_beam',
  'u_channel',
  'extrude_box',
];

const VIEW_PRESETS: ReadonlyArray<{ id: InventorViewPreset; label: string; dir: [number, number, number] }> = [
  { id: 'iso', label: 'ISO', dir: [1, 0.85, 1.1] },
  { id: 'front', label: 'Frente', dir: [0, 0, 1] },
  { id: 'back', label: 'Trás', dir: [0, 0, -1] },
  { id: 'right', label: 'Dir', dir: [1, 0, 0] },
  { id: 'left', label: 'Esq', dir: [-1, 0, 0] },
  { id: 'top', label: 'Topo', dir: [0, 1, 0.001] },
  { id: 'bottom', label: 'Base', dir: [0, -1, 0.001] },
];

export default function Inventor3DWindow() {
  const [assembly, setAssembly] = useState<InventorAssembly>(() => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY) || localStorage.getItem(LEGACY_AUTOSAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as InventorAssembly;
        if (parsed && Array.isArray(parsed.parts) && parsed.parts.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore corrupted autosave
    }
    return createGearboxAssemblySample();
  });

  const [undoStack, setUndoStack] = useState<InventorPart[][]>([]);
  const [redoStack, setRedoStack] = useState<InventorPart[][]>([]);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(
    () => assembly.parts[0]?.id ?? null
  );
  const [activeTool, setActiveTool] = useState<CadWazTool>('select');
  const [inspectorTab, setInspectorTab] = useState<'params' | 'bom' | 'fea' | 'view'>('params');
  const [displayStyle, setDisplayStyle] = useState<InventorDisplayStyle>('shaded_edges');
  const [showGrid, setShowGrid] = useState(true);
  const [showAxes, setShowAxes] = useState(true);
  const [showCG, setShowCG] = useState(false);
  const [showBounds, setShowBounds] = useState(false);
  const [showMates, setShowMates] = useState(false);
  const [showFeaHeatmap, setShowFeaHeatmap] = useState(false);
  const [showInterferences, setShowInterferences] = useState(false);
  const [interferences, setInterferences] = useState<InventorInterferencePair[]>([]);
  const [isolatedPartId, setIsolatedPartId] = useState<string | null>(null);
  const [snapMm, setSnapMm] = useState<0 | 5 | 10>(0);
  const [browserSearch, setBrowserSearch] = useState('');
  const [blueprintSvg, setBlueprintSvg] = useState<string | null>(null);
  const [isLightViewport, setIsLightViewport] = useState(false);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [sectionAxis, setSectionAxis] = useState<InventorSectionAxis>('none');
  const [sectionOffset, setSectionOffset] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  // Measure tool state
  const [measurePts, setMeasurePts] = useState<THREE.Vector3[]>([]);

  // Pattern & FEA UI state
  const [patCount, setPatCount] = useState(4);
  const [patRadius, setPatRadius] = useState(36);
  const [patAxis, setPatAxis] = useState<'x' | 'y' | 'z'>('x');
  const [feaLoadN, setFeaLoadN] = useState(2500);

  // Add Mate state
  const [newMateKind, setNewMateKind] = useState<InventorMate['kind']>('concentric');
  const [newMateTargetId, setNewMateTargetId] = useState('');

  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showSampleMenu, setShowSampleMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [triangleCount, setTriangleCount] = useState(0);
  const [envelopeSize, setEnvelopeSize] = useState<[number, number, number]>([0, 0, 0]);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    transformControls: TransformControls;
    assemblyRoot: THREE.Group;
    overlayGroup: THREE.Group;
    gridHelper: THREE.GridHelper;
    axesHelper: THREE.AxesHelper;
    isSoftwareGl: boolean;
    clipPlane: THREE.Plane;
    requestRender: () => void;
    partGroups: Map<string, THREE.Group>;
  } | null>(null);

  const assemblyRef = useRef(assembly);
  assemblyRef.current = assembly;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;
  const selectedPartIdRef = useRef(selectedPartId);
  selectedPartIdRef.current = selectedPartId;

  const flashStatus = useCallback((msg: string) => setStatusBanner(msg), []);

  useEffect(() => {
    if (!statusBanner) return;
    const t = window.setTimeout(() => setStatusBanner(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusBanner]);

  // Autosave
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(assembly));
      } catch {
        // quota exceeded
      }
    }, 600);
    return () => window.clearTimeout(t);
  }, [assembly]);

  const commitParts = useCallback((updater: (parts: InventorPart[]) => InventorPart[]) => {
    setAssembly((prev) => {
      const nextParts = updater(prev.parts);
      setUndoStack((u) => [...u.slice(-(MAX_UNDO - 1)), prev.parts]);
      setRedoStack([]);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        parts: nextParts,
      };
    });
  }, []);

  const updatePart = useCallback(
    (partId: string, updater: (p: InventorPart) => InventorPart) => {
      commitParts((parts) => parts.map((p) => (p.id === partId ? updater(p) : p)));
    },
    [commitParts]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const last = u[u.length - 1];
      setAssembly((prev) => {
        setRedoStack((r) => [...r, prev.parts]);
        return { ...prev, parts: last, updatedAt: new Date().toISOString() };
      });
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setAssembly((prev) => {
        setUndoStack((u) => [...u, prev.parts]);
        return { ...prev, parts: next, updatedAt: new Date().toISOString() };
      });
      return r.slice(0, -1);
    });
  }, []);

  const fitCamera = useCallback((preset: InventorViewPreset = 'iso') => {
    const st = threeRef.current;
    if (!st) return;
    const box = new THREE.Box3().setFromObject(st.assemblyRoot);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    if (box.isEmpty()) {
      center.set(0, 0, 0);
      size.set(140, 90, 140);
    } else {
      box.getCenter(center);
      box.getSize(size);
    }
    const maxDim = Math.max(size.x, size.y, size.z, 40);
    const fovRad = THREE.MathUtils.degToRad(st.camera.fov);
    const dist = (maxDim / (2 * Math.tan(fovRad / 2))) * 1.65;
    const info = VIEW_PRESETS.find((v) => v.id === preset) ?? VIEW_PRESETS[0];
    const dir = new THREE.Vector3(...info.dir).normalize();

    st.controls.target.copy(center);
    st.camera.position.copy(center).addScaledVector(dir, dist);
    st.camera.near = Math.max(0.5, maxDim * 0.005);
    st.camera.far = Math.max(5000, maxDim * 45);
    st.camera.updateProjectionMatrix();
    st.controls.update();
    st.requestRender();
  }, []);

  const commitPartsRef = useRef(commitParts);
  commitPartsRef.current = commitParts;

  // Initialize Three.js Studio Viewport once
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#111822');

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);
    renderer.setSize(width, height);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.5, 5000);
    camera.position.set(185, 155, 205);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 12;
    controls.maxDistance = 2600;

    // Interactive TransformControls Gizmo
    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setSize(0.75);
    const tcHelper = transformControls.getHelper();
    scene.add(tcHelper);

    // Studio Lighting Rig
    scene.add(new THREE.HemisphereLight('#e2e8f0', '#334155', 0.92));

    const keyLight = new THREE.DirectionalLight('#ffffff', 2.05);
    keyLight.position.set(200, 280, 200);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    const sc = 220;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.camera.near = 20;
    keyLight.shadow.camera.far = 1000;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#7dd3fc', 0.85);
    rimLight.position.set(-190, 100, -170);
    scene.add(rimLight);

    const gridHelper = new THREE.GridHelper(380, 38, 0xf59e0b, 0x263244);
    gridHelper.position.y = -21;
    scene.add(gridHelper);

    const axesHelper = new THREE.AxesHelper(65);
    scene.add(axesHelper);

    const assemblyRoot = new THREE.Group();
    scene.add(assemblyRoot);

    const overlayGroup = new THREE.Group();
    scene.add(overlayGroup);

    const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 10000);

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let animTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty || isPlayingRef.current) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);
    transformControls.addEventListener('change', requestRender);
    transformControls.addEventListener('dragging-changed', (ev) => {
      const dragging = Boolean(ev.value);
      controls.enabled = !dragging;
      if (!dragging) {
        const obj = transformControls.object;
        const pid = obj?.userData?.partId as string | undefined;
        if (obj && pid) {
          const newPos: [number, number, number] = [
            Math.round(obj.position.x * 10) / 10,
            Math.round(obj.position.y * 10) / 10,
            Math.round(obj.position.z * 10) / 10,
          ];
          const newRot: [number, number, number] = [
            Math.round(THREE.MathUtils.radToDeg(obj.rotation.x) * 10) / 10,
            Math.round(THREE.MathUtils.radToDeg(obj.rotation.y) * 10) / 10,
            Math.round(THREE.MathUtils.radToDeg(obj.rotation.z) * 10) / 10,
          ];
          commitPartsRef.current((prev) =>
            prev.map((p) => (p.id === pid ? { ...p, position: newPos, rotation: newRot } : p))
          );
        }
      }
    });

    // Raycast click-to-select & 3D Measure
    let downX = 0;
    let downY = 0;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (transformControls.dragging) return;
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(assemblyRoot.children, true);
      const meshHit = hits.find((h) => h.object instanceof THREE.Mesh && !h.object.userData.isEdge && h.object.userData.partId);

      if (activeToolRef.current === 'measure') {
        if (meshHit) {
          const hitPt = meshHit.point.clone();
          setMeasurePts((prev) => (prev.length >= 2 ? [hitPt] : [...prev, hitPt]));
        }
        return;
      }

      if (meshHit) {
        setSelectedPartId(String(meshHit.object.userData.partId));
      } else {
        setSelectedPartId(null);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver(() => {
      const nw = Math.max(container.clientWidth, 160);
      const nh = Math.max(container.clientHeight, 120);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    });
    ro.observe(container);

    let spinTimer = 0;
    const spinStep = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - animTime) / 1000);
      animTime = now;
      if (isPlayingRef.current) {
        const stCur = threeRef.current;
        if (stCur) {
          for (const part of assemblyRef.current.parts) {
            if (!part.spinAxis || part.spinAxis === 'none') continue;
            const grp = stCur.partGroups.get(part.id);
            if (!grp) continue;
            const spd = part.spinSpeed ?? 1.0;
            if (part.spinAxis === 'x') grp.rotation.x += spd * dt;
            else if (part.spinAxis === 'y') grp.rotation.y += spd * dt;
            else if (part.spinAxis === 'z') grp.rotation.z += spd * dt;
          }
          requestRender();
        }
      }
      spinTimer = window.setTimeout(spinStep, isSoftwareGl ? 120 : 32);
    };
    spinTimer = window.setTimeout(spinStep, 60);

    threeRef.current = {
      renderer,
      scene,
      camera,
      controls,
      transformControls,
      assemblyRoot,
      overlayGroup,
      gridHelper,
      axesHelper,
      isSoftwareGl,
      clipPlane,
      requestRender,
      partGroups: new Map(),
    };

    requestRender();

    return () => {
      disposed = true;
      window.clearTimeout(spinTimer);
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      transformControls.detach();
      transformControls.dispose();
      controls.dispose();
      disposeThreeObject(assemblyRoot);
      disposeThreeObject(overlayGroup);
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      threeRef.current = null;
    };
  }, []);

  // Theme & scene helpers
  useEffect(() => {
    const st = threeRef.current;
    if (!st) return;
    st.scene.background = new THREE.Color(isLightViewport ? '#e8eef5' : '#111822');
    st.gridHelper.visible = showGrid;
    st.axesHelper.visible = showAxes;
    st.requestRender();
  }, [isLightViewport, showGrid, showAxes]);

  const massProps = useMemo(() => computeAssemblyMassProperties(assembly), [assembly]);
  const bomRows = useMemo(() => buildAssemblyBomRows(assembly), [assembly]);

  const feaRows = useMemo(() => {
    return assembly.parts
      .filter((p) => !p.suppressed)
      .map((p) => {
        const mat = INVENTOR_MATERIALS[p.materialId] ?? INVENTOR_MATERIALS.steel_1020;
        const { radius, innerRadius, width, thickness } = p.params;
        let areaMm2 = 120;
        if (['cylinder_shaft', 'threaded_rod', 'hex_bolt', 'worm_screw'].includes(p.kind)) {
          areaMm2 = Math.PI * Math.max(4, radius * radius);
        } else if (['flange', 'bearing_ring', 'pulley_belt', 'washer_flat', 'hex_nut', 'hex_standoff', 'coupling_jaw'].includes(p.kind)) {
          areaMm2 = Math.PI * Math.max(20, radius * radius - innerRadius * innerRadius) * 0.4;
        } else if (['i_beam', 'u_channel', 'bracket_l', 'extrude_box', 'linear_rail'].includes(p.kind)) {
          areaMm2 = Math.max(40, width * thickness * 1.4);
        } else {
          areaMm2 = Math.max(30, radius * thickness * 2);
        }
        const stressMPa = feaLoadN / Math.max(10, areaMm2);
        const sf = mat.yieldMPa / Math.max(0.01, stressMPa);
        const status: 'ok' | 'warn' | 'fail' = sf >= 2 ? 'ok' : sf >= 1.1 ? 'warn' : 'fail';
        return {
          id: p.id,
          name: p.name,
          material: mat.shortName,
          areaMm2,
          stressMPa,
          yieldMPa: mat.yieldMPa,
          sf,
          status,
        };
      });
  }, [assembly.parts, feaLoadN]);

  // Rebuild 3D geometry & overlays
  useEffect(() => {
    const st = threeRef.current;
    if (!st) return;

    st.transformControls.detach();
    st.transformControls.setTranslationSnap(snapMm > 0 ? snapMm : null);
    st.transformControls.setRotationSnap(snapMm > 0 ? THREE.MathUtils.degToRad(snapMm * 1.5) : null);

    disposeThreeObject(st.assemblyRoot);
    st.assemblyRoot.clear();
    st.partGroups.clear();

    const clippingActive = sectionAxis !== 'none';
    const clipPlanes = clippingActive ? [st.clipPlane] : [];
    const isWire = displayStyle === 'wireframe';
    const isXray = displayStyle === 'xray';
    const showEdges = displayStyle === 'shaded_edges';

    const feaColorMap = new Map<string, string>();
    if (showFeaHeatmap) {
      for (const r of feaRows) {
        feaColorMap.set(
          r.id,
          r.status === 'ok' ? '#10b981' : r.status === 'warn' ? '#f59e0b' : '#ef4444'
        );
      }
    }

    const visibleParts = assembly.parts.filter((p) => {
      if (!p.visible || p.suppressed) return false;
      if (isolatedPartId && p.id !== isolatedPartId) return false;
      return true;
    });

    const centroid = new THREE.Vector3();
    if (visibleParts.length > 0) {
      for (const p of visibleParts) {
        centroid.x += p.position[0];
        centroid.y += p.position[1];
        centroid.z += p.position[2];
      }
      centroid.divideScalar(visibleParts.length);
    }

    let tris = 0;
    for (const part of visibleParts) {
      const grp = buildInventorPartGroup(part, {
        wireframe: isWire,
        xray: isXray,
        showEdges,
        selected: part.id === selectedPartId,
        isLightViewport,
        clippingPlanes: clipPlanes,
        overrideColor: feaColorMap.get(part.id),
      });

      if (explodeFactor > 0) {
        const basePos = new THREE.Vector3(part.position[0], part.position[1], part.position[2]);
        const offsetVec = basePos.clone().sub(centroid);
        if (offsetVec.lengthSq() < 1) offsetVec.set(0, 1, 0);
        grp.position.copy(basePos).addScaledVector(offsetVec, explodeFactor * 1.4);
      }

      grp.traverse((child) => {
        if (child instanceof THREE.Mesh && !child.userData.isEdge) {
          const idx = child.geometry.getIndex();
          const pos = child.geometry.getAttribute('position');
          if (pos) tris += idx ? idx.count / 3 : pos.count / 3;
        }
      });

      st.partGroups.set(part.id, grp);
      st.assemblyRoot.add(grp);
    }

    // Attach TransformControls when Move/Rotate tool is active & part selected & NOT grounded
    const selObj = assembly.parts.find((p) => p.id === selectedPartId);
    if (
      explodeFactor === 0 &&
      selectedPartId &&
      selObj &&
      !selObj.grounded &&
      (activeTool === 'move' || activeTool === 'rotate')
    ) {
      const targetGrp = st.partGroups.get(selectedPartId);
      if (targetGrp) {
        st.transformControls.setMode(activeTool === 'move' ? 'translate' : 'rotate');
        st.transformControls.attach(targetGrp);
      }
    }

    const box = new THREE.Box3().setFromObject(st.assemblyRoot);
    let cutCoord = 0;
    if (!box.isEmpty()) {
      const sz = new THREE.Vector3();
      box.getSize(sz);
      setEnvelopeSize([sz.x, sz.y, sz.z]);
      st.gridHelper.position.y = Math.min(-21, box.min.y - 2);

      if (clippingActive) {
        const normal =
          sectionAxis === 'x'
            ? new THREE.Vector3(-1, 0, 0)
            : sectionAxis === 'y'
            ? new THREE.Vector3(0, -1, 0)
            : new THREE.Vector3(0, 0, -1);
        const minC =
          sectionAxis === 'x' ? box.min.x : sectionAxis === 'y' ? box.min.y : box.min.z;
        const maxC =
          sectionAxis === 'x' ? box.max.x : sectionAxis === 'y' ? box.max.y : box.max.z;
        const mid = (minC + maxC) / 2;
        const span = Math.max(10, (maxC - minC) / 2 + 5);
        cutCoord = mid + sectionOffset * span;
        st.clipPlane.set(normal, cutCoord);
      } else {
        st.clipPlane.set(new THREE.Vector3(-1, 0, 0), 10000);
      }
    } else {
      setEnvelopeSize([0, 0, 0]);
    }

    // Interference check (runs on demand when toggled or on Análise tab)
    const detected = detectAssemblyInterferences(visibleParts, st.partGroups, 1.5);
    setInterferences(detected);

    // Rebuild Overlays (CG marker, Bounding Box, Mates links, Section plane quad, Interferences, Measure)
    disposeThreeObject(st.overlayGroup);
    st.overlayGroup.clear();

    if (showBounds && !box.isEmpty()) {
      const bh = new THREE.Box3Helper(box, new THREE.Color('#38bdf8'));
      st.overlayGroup.add(bh);
    }

    // Translucent Section Plane indicator quad
    if (clippingActive && !box.isEmpty()) {
      const sz = new THREE.Vector3();
      const ct = new THREE.Vector3();
      box.getSize(sz);
      box.getCenter(ct);
      const pw = Math.max(sz.x, sz.z, 60) * 1.25;
      const ph = Math.max(sz.y, sz.z, 60) * 1.25;
      const quad = new THREE.Mesh(
        new THREE.PlaneGeometry(pw, ph),
        new THREE.MeshBasicMaterial({
          color: '#f43f5e',
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      if (sectionAxis === 'x') {
        quad.rotation.y = Math.PI / 2;
        quad.position.set(cutCoord, ct.y, ct.z);
      } else if (sectionAxis === 'y') {
        quad.rotation.x = Math.PI / 2;
        quad.position.set(ct.x, cutCoord, ct.z);
      } else {
        quad.position.set(ct.x, ct.y, cutCoord);
      }
      st.overlayGroup.add(quad);
    }

    // Interference Box3 highlights
    if (showInterferences && detected.length > 0) {
      const hitIds = new Set<string>();
      for (const h of detected) {
        hitIds.add(h.partAId);
        hitIds.add(h.partBId);
      }
      for (const pid of hitIds) {
        const g = st.partGroups.get(pid);
        if (!g) continue;
        const b = new THREE.Box3().setFromObject(g);
        if (!b.isEmpty()) {
          st.overlayGroup.add(new THREE.Box3Helper(b, new THREE.Color('#ef4444')));
        }
      }
    }

    // Visual Mates connector lines
    if (showMates && assembly.mates.length > 0) {
      const mateMat = new THREE.LineBasicMaterial({ color: '#fbbf24', depthTest: false });
      for (const mate of assembly.mates) {
        const gA = st.partGroups.get(mate.partAId);
        const gB = st.partGroups.get(mate.partBId);
        if (!gA || !gB) continue;
        const pA = gA.position.clone();
        const pB = gB.position.clone();
        const geo = new THREE.BufferGeometry().setFromPoints([pA, pB]);
        const line = new THREE.Line(geo, mateMat);
        line.renderOrder = 990;
        st.overlayGroup.add(line);
      }
    }

    if (showCG && massProps.totalMassKg > 0) {
      const [cx, cy, cz] = massProps.centerOfMass;
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(3.5, 16, 12),
        new THREE.MeshBasicMaterial({ color: '#f59e0b', depthTest: false })
      );
      sphere.position.set(cx, cy, cz);
      sphere.renderOrder = 999;
      st.overlayGroup.add(sphere);

      const crossGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(cx - 16, cy, cz),
        new THREE.Vector3(cx + 16, cy, cz),
        new THREE.Vector3(cx, cy - 16, cz),
        new THREE.Vector3(cx, cy + 16, cz),
        new THREE.Vector3(cx, cy, cz - 16),
        new THREE.Vector3(cx, cy, cz + 16),
      ]);
      const cross = new THREE.LineSegments(
        crossGeo,
        new THREE.LineBasicMaterial({ color: '#f59e0b', depthTest: false })
      );
      cross.renderOrder = 999;
      st.overlayGroup.add(cross);
    }

    if (measurePts.length > 0) {
      const ptMat = new THREE.MeshBasicMaterial({ color: '#22d3ee', depthTest: false });
      for (const p of measurePts) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), ptMat);
        s.position.copy(p);
        s.renderOrder = 1000;
        st.overlayGroup.add(s);
      }
      if (measurePts.length === 2) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints(measurePts);
        const line = new THREE.Line(
          lineGeo,
          new THREE.LineBasicMaterial({ color: '#22d3ee', depthTest: false })
        );
        line.renderOrder = 1000;
        st.overlayGroup.add(line);
      }
    }

    setTriangleCount(Math.round(tris));
    st.requestRender();
  }, [
    assembly.parts,
    assembly.mates,
    displayStyle,
    selectedPartId,
    isolatedPartId,
    activeTool,
    snapMm,
    isLightViewport,
    explodeFactor,
    sectionAxis,
    sectionOffset,
    showBounds,
    showCG,
    showMates,
    showFeaHeatmap,
    showInterferences,
    feaRows,
    massProps,
    measurePts,
  ]);

  // Initial fit
  const initialFitDoneRef = useRef(false);
  useEffect(() => {
    if (!initialFitDoneRef.current && threeRef.current && assembly.parts.length > 0) {
      initialFitDoneRef.current = true;
      fitCamera('iso');
    }
  }, [assembly.parts.length, fitCamera]);

  const selectedPart = useMemo(
    () => assembly.parts.find((p) => p.id === selectedPartId) ?? null,
    [assembly.parts, selectedPartId]
  );

  const duplicatePart = useCallback(
    (part: InventorPart) => {
      const clone: InventorPart = {
        ...part,
        id: makeInventorId('prt'),
        partNumber: `${part.partNumber}-C`,
        name: `${part.name} (Cópia)`,
        position: [part.position[0] + 35, part.position[1], part.position[2]],
        params: { ...part.params },
      };
      commitParts((prev) => [...prev, clone]);
      setSelectedPartId(clone.id);
      flashStatus(`Duplicado: ${clone.name}`);
    },
    [commitParts, flashStatus]
  );

  const deletePart = useCallback(
    (partId: string) => {
      commitParts((prev) => prev.filter((p) => p.id !== partId));
      setSelectedPartId((cur) => (cur === partId ? null : cur));
      flashStatus('Peça removida da montagem.');
    },
    [commitParts, flashStatus]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && k === 'd' && selectedPart) {
        e.preventDefault();
        duplicatePart(selectedPart);
      } else if (k === 'q') {
        setActiveTool('select');
      } else if (k === 'w') {
        setActiveTool('move');
      } else if (k === 'e') {
        setActiveTool('rotate');
      } else if (k === 'm') {
        setActiveTool('measure');
        setMeasurePts([]);
      } else if (k === 'g') {
        setSnapMm((cur) => (cur === 0 ? 5 : cur === 5 ? 10 : 0));
      } else if (k === 'i') {
        setIsolatedPartId((cur) =>
          cur ? null : selectedPartIdRef.current
        );
      } else if (k === 'f') {
        fitCamera('iso');
      } else if (k === ' ') {
        e.preventDefault();
        setIsPlaying((v) => !v);
      } else if ((k === 'delete' || k === 'backspace') && selectedPartIdRef.current) {
        deletePart(selectedPartIdRef.current);
      } else if (k === 'escape') {
        setActiveTool('select');
        setMeasurePts([]);
        setIsolatedPartId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo, duplicatePart, deletePart, fitCamera, selectedPart]);

  const addFeaturePart = (kind: InventorFeatureKind) => {
    const idx = assembly.parts.length + 1;
    const part: InventorPart = {
      id: makeInventorId('prt'),
      partNumber: `WAZ-${String(idx).padStart(3, '0')}`,
      name: `${INVENTOR_FEATURE_LABELS[kind]} ${idx}`,
      kind,
      materialId: 'steel_1020',
      visible: true,
      suppressed: false,
      position: [idx * 10 - 20, 14, 0],
      rotation: [0, 0, 0],
      qty: 1,
      spinAxis: kind === 'spur_gear' || kind === 'pulley_belt' || kind === 'cylinder_shaft' ? 'y' : 'none',
      spinSpeed: 1.0,
      params: defaultParamsForKind(kind),
    };
    commitParts((prev) => [...prev, part]);
    setSelectedPartId(part.id);
    setInspectorTab('params');
    setShowAddMenu(false);
    flashStatus(`Peça adicionada: ${part.name}`);
  };

  const dropPartToGround = (partId: string) => {
    const st = threeRef.current;
    const grp = st?.partGroups.get(partId);
    if (!grp) return;
    const box = new THREE.Box3().setFromObject(grp);
    if (box.isEmpty()) return;
    const dy = -box.min.y;
    updatePart(partId, (p) => ({
      ...p,
      position: [p.position[0], Math.round((p.position[1] + dy) * 10) / 10, p.position[2]],
    }));
    flashStatus('Peça apoiada em Y = 0 mm.');
  };

  const mirrorPart = (partId: string, axis: 'x' | 'z') => {
    updatePart(partId, (p) => ({
      ...p,
      position: [
        axis === 'x' ? -p.position[0] : p.position[0],
        p.position[1],
        axis === 'z' ? -p.position[2] : p.position[2],
      ],
    }));
    flashStatus(`Peça espelhada no eixo ${axis.toUpperCase()}.`);
  };

  const addMate = () => {
    if (!selectedPart || !newMateTargetId || selectedPart.id === newMateTargetId) return;
    const target = assembly.parts.find((p) => p.id === newMateTargetId);
    if (!target) return;
    const mate: InventorMate = {
      id: makeInventorId('mate'),
      name: `${selectedPart.partNumber} / ${target.partNumber}`,
      kind: newMateKind,
      partAId: selectedPart.id,
      partBId: target.id,
    };
    setAssembly((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      mates: [...prev.mates, mate],
    }));
    flashStatus(`Restrição "${newMateKind}" adicionada.`);
  };

  const deleteMate = (mateId: string) => {
    setAssembly((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      mates: prev.mates.filter((m) => m.id !== mateId),
    }));
  };

  const loadSample = (sampleId: string) => {
    const found = INVENTOR_SAMPLES.find((s) => s.id === sampleId);
    if (!found) return;
    const next = found.create();
    setAssembly(next);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedPartId(next.parts[0]?.id ?? null);
    setExplodeFactor(0);
    setSectionAxis('none');
    setMeasurePts([]);
    setShowSampleMenu(false);
    window.setTimeout(() => fitCamera('iso'), 40);
    flashStatus(`Modelo carregado: ${found.label}`);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as InventorAssembly;
        if (parsed && Array.isArray(parsed.parts)) {
          setAssembly(parsed);
          setSelectedPartId(parsed.parts[0]?.id ?? null);
          setUndoStack([]);
          setRedoStack([]);
          window.setTimeout(() => fitCamera('iso'), 40);
          flashStatus(`Projeto importado: ${parsed.name}`);
        } else {
          flashStatus('Arquivo JSON inválido para o CAD WAZ.');
        }
      } catch {
        flashStatus('Erro ao ler arquivo JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportStl = () => {
    const st = threeRef.current;
    if (!st) return;
    const stl = exportGroupToStl(st.assemblyRoot, assembly.name);
    const safe = assembly.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadInventorFile(stl, `${safe}.stl`, 'model/stl');
    setShowExportMenu(false);
    flashStatus('Exportado em STL (pronto para impressão 3D / slicer).');
  };

  const handleExportObj = () => {
    const st = threeRef.current;
    if (!st) return;
    const obj = exportGroupToObj(st.assemblyRoot, assembly.name);
    const safe = assembly.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadInventorFile(obj, `${safe}.obj`, 'text/plain');
    setShowExportMenu(false);
    flashStatus('Exportado em Wavefront OBJ.');
  };

  const handleExportJson = () => {
    const safe = assembly.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadInventorFile(JSON.stringify(assembly, null, 2), `${safe}.cadwaz.json`, 'application/json');
    setShowExportMenu(false);
    flashStatus('Projeto paramétrico salvo em .cadwaz.json.');
  };

  const handleExportBom = () => {
    const safe = assembly.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadInventorFile(exportBomCsv(assembly), `${safe}_BOM.csv`, 'text/csv;charset=utf-8');
    setShowExportMenu(false);
    flashStatus('Lista de Materiais (BOM) exportada em CSV.');
  };

  const handleExportPng = () => {
    const st = threeRef.current;
    if (!st) return;
    st.renderer.render(st.scene, st.camera);
    const url = st.renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${assembly.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setShowExportMenu(false);
    flashStatus('Renderização exportada em PNG.');
  };

  const handleOpenBlueprint = () => {
    const st = threeRef.current;
    if (!st) return;
    const svg = exportBlueprintSvg(assembly, st.partGroups, {
      totalMassKg: massProps.totalMassKg,
      totalCostBRL: massProps.totalCostBRL,
      totalSurfaceCm2: massProps.totalSurfaceCm2,
      centerOfMass: massProps.centerOfMass,
    });
    setBlueprintSvg(svg);
    setShowExportMenu(false);
  };

  const handleDownloadBlueprint = () => {
    if (!blueprintSvg) return;
    const safe = assembly.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadInventorFile(blueprintSvg, `${safe}_Prancha_ABNT.svg`, 'image/svg+xml;charset=utf-8');
    flashStatus('Prancha técnica ABNT (SVG) baixada.');
  };

  const filteredParts = useMemo(() => {
    const q = browserSearch.trim().toLowerCase();
    if (!q) return assembly.parts;
    return assembly.parts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.partNumber.toLowerCase().includes(q) ||
        INVENTOR_FEATURE_LABELS[p.kind].toLowerCase().includes(q)
    );
  }, [assembly.parts, browserSearch]);

  const measureInfo = useMemo(() => {
    if (measurePts.length !== 2) return null;
    const [a, b] = measurePts;
    return {
      dist: a.distanceTo(b),
      dx: Math.abs(b.x - a.x),
      dy: Math.abs(b.y - a.y),
      dz: Math.abs(b.z - a.z),
    };
  }, [measurePts]);

  const uiPanel = isLightViewport
    ? 'bg-white border-slate-300 text-slate-900'
    : 'bg-[#10161f] border-white/10 text-slate-100';
  const uiSurface = isLightViewport
    ? 'bg-slate-100 border-slate-300 text-slate-800'
    : 'bg-[#0b1017] border-white/10 text-slate-200';
  const uiMuted = isLightViewport ? 'text-slate-500' : 'text-slate-400';

  return (
    <div className={`flex h-full w-full flex-col overflow-hidden select-none text-xs ${uiSurface}`}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.cadwaz.json,.inv3d.json"
        className="hidden"
        onChange={handleImportJson}
      />

      {/* Top Ribbon Toolbar */}
      <header className={`flex items-center gap-1 px-2.5 py-1.5 border-b shrink-0 overflow-x-auto ${uiPanel}`}>
        <div className="flex items-center gap-1.5 pr-2 mr-1 border-r border-white/10 shrink-0">
          <div className="h-6 w-6 rounded bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-400">
            <Box className="h-3.5 w-3.5" />
          </div>
          <div className="leading-tight">
            <div className="font-bold text-[11.5px] tracking-tight">CAD WAZ</div>
            <div className={`text-[9px] font-mono ${uiMuted}`}>Paramétrico 3D · IPT/IAM</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            const blank = createBlankPartAssembly('Nova Peça CAD WAZ');
            setAssembly(blank);
            setSelectedPartId(blank.parts[0]?.id ?? null);
            setUndoStack([]);
            setRedoStack([]);
            window.setTimeout(() => fitCamera('iso'), 40);
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-white/10 hover:bg-white/10 shrink-0 whitespace-nowrap"
          title="Nova peça / montagem"
        >
          <FilePlus2 className="h-3.5 w-3.5 text-sky-400" />
          Novo
        </button>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowSampleMenu((v) => !v);
              setShowAddMenu(false);
              setShowExportMenu(false);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-white/10 hover:bg-white/10 whitespace-nowrap"
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-400" />
            Exemplos
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>
          {showSampleMenu && (
            <div className={`absolute left-0 top-full mt-1 w-64 rounded-md border shadow-2xl z-30 py-1 ${uiPanel}`}>
              {INVENTOR_SAMPLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => loadSample(s.id)}
                  className="w-full text-left px-3 py-1.5 hover:bg-sky-500/20 text-[11px]"
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-white/10 hover:bg-white/10 shrink-0 whitespace-nowrap"
          title="Importar .cadwaz.json ou .inv3d.json"
        >
          <Upload className="h-3.5 w-3.5" />
          Abrir
        </button>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowExportMenu((v) => !v);
              setShowAddMenu(false);
              setShowSampleMenu(false);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar
            <ChevronDown className="h-3 w-3" />
          </button>
          {showExportMenu && (
            <div className={`absolute left-0 top-full mt-1 w-56 rounded-md border shadow-2xl z-30 py-1 ${uiPanel}`}>
              <button type="button" onClick={handleOpenBlueprint} className="w-full text-left px-3 py-1.5 hover:bg-amber-500/20 flex items-center gap-2 text-[11px]">
                <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-400" /> Prancha 2D (IDW / SVG)
              </button>
              <button type="button" onClick={handleExportStl} className="w-full text-left px-3 py-1.5 hover:bg-amber-500/20 flex items-center gap-2 text-[11px]">
                <Box className="h-3.5 w-3.5 text-amber-400" /> STL (Impressão 3D)
              </button>
              <button type="button" onClick={handleExportObj} className="w-full text-left px-3 py-1.5 hover:bg-amber-500/20 flex items-center gap-2 text-[11px]">
                <Box className="h-3.5 w-3.5 text-sky-400" /> Wavefront OBJ
              </button>
              <button type="button" onClick={handleExportBom} className="w-full text-left px-3 py-1.5 hover:bg-amber-500/20 flex items-center gap-2 text-[11px]">
                <Table2 className="h-3.5 w-3.5 text-emerald-400" /> BOM / Custo (CSV)
              </button>
              <button type="button" onClick={handleExportJson} className="w-full text-left px-3 py-1.5 hover:bg-amber-500/20 flex items-center gap-2 text-[11px]">
                <FileJson className="h-3.5 w-3.5 text-violet-400" /> Projeto (.cadwaz.json)
              </button>
              <button type="button" onClick={handleExportPng} className="w-full text-left px-3 py-1.5 hover:bg-amber-500/20 flex items-center gap-2 text-[11px]">
                <Maximize2 className="h-3.5 w-3.5 text-slate-400" /> Renderização PNG
              </button>
            </div>
          )}
        </div>

        <div className="h-5 w-px bg-white/10 mx-0.5 shrink-0" />

        {/* Add mechanical part (16 types) */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowAddMenu((v) => !v);
              setShowSampleMenu(false);
              setShowExportMenu(false);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300 font-medium hover:bg-sky-500/30 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Inserir ({FEATURE_KINDS.length})
            <ChevronDown className="h-3 w-3" />
          </button>
          {showAddMenu && (
            <div className={`absolute left-0 top-full mt-1 w-60 max-h-80 overflow-y-auto rounded-md border shadow-2xl z-30 py-1 ${uiPanel}`}>
              {FEATURE_KINDS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => addFeaturePart(k)}
                  className="w-full text-left px-3 py-1.5 hover:bg-sky-500/20 text-[11px]"
                >
                  {INVENTOR_FEATURE_LABELS[k]}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Gizmo / Measure Tools */}
        <div className="flex items-center gap-0.5 px-1 py-0.5 rounded border border-white/10 bg-black/20 shrink-0">
          {(
            [
              { id: 'select', icon: MousePointer2, title: 'Selecionar (Q)' },
              { id: 'move', icon: Move, title: 'Gizmo Mover 3D (W)' },
              { id: 'rotate', icon: RotateCw, title: 'Gizmo Rotacionar 3D (E)' },
              { id: 'measure', icon: Ruler, title: 'Medir distância 3D ponto-a-ponto (M)' },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTool(t.id);
                  if (t.id !== 'measure') setMeasurePts([]);
                }}
                title={t.title}
                className={`p-1 rounded transition-colors ${
                  active ? 'bg-amber-500 text-slate-950' : 'hover:bg-white/10 opacity-75 hover:opacity-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={undoStack.length === 0}
          onClick={handleUndo}
          className="p-1.5 rounded hover:bg-white/10 disabled:opacity-30 shrink-0"
          title="Desfazer (Ctrl+Z)"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={redoStack.length === 0}
          onClick={handleRedo}
          className="p-1.5 rounded hover:bg-white/10 disabled:opacity-30 shrink-0"
          title="Refazer (Ctrl+Y)"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>

        <div className="h-5 w-px bg-white/10 mx-0.5 shrink-0" />

        <select
          value={displayStyle}
          onChange={(e) => setDisplayStyle(e.target.value as InventorDisplayStyle)}
          className={`px-2 py-1 rounded border text-[11px] shrink-0 ${
            isLightViewport ? 'bg-white border-slate-300' : 'bg-[#0b1017] border-white/10'
          }`}
          title="Estilo visual 3D"
        >
          <option value="shaded_edges">Sombreado + Arestas</option>
          <option value="shaded">Sombreado PBR</option>
          <option value="wireframe">Aramado</option>
          <option value="xray">Raio-X</option>
        </select>

        <button
          type="button"
          onClick={() => setIsPlaying((v) => !v)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border shrink-0 whitespace-nowrap ${
            isPlaying
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : 'border-white/10 hover:bg-white/10'
          }`}
          title="Simular cinemática (Espaço)"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {isPlaying ? 'Pausar' : 'Simular'}
        </button>

        <button
          type="button"
          onClick={() => setSnapMm((cur) => (cur === 0 ? 5 : cur === 5 ? 10 : 0))}
          className={`inline-flex items-center gap-1 px-1.5 py-1 rounded border text-[10px] font-mono shrink-0 ${
            snapMm > 0 ? 'border-cyan-400/60 text-cyan-300 bg-cyan-500/15' : 'border-transparent hover:bg-white/10 opacity-65'
          }`}
          title="Snap do Gizmo (G): Off / 5mm / 10mm"
        >
          <Magnet className="h-3 w-3" />
          {snapMm > 0 ? `${snapMm}` : 'Snap'}
        </button>

        <button
          type="button"
          onClick={() => setIsolatedPartId((cur) => (cur ? null : selectedPartId))}
          className={`p-1.5 rounded border shrink-0 ${
            isolatedPartId ? 'border-amber-400/60 text-amber-300 bg-amber-500/15' : 'border-transparent hover:bg-white/10 opacity-65'
          }`}
          title="Isolar peça selecionada (I)"
        >
          <Focus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={handleOpenBlueprint}
          className="inline-flex items-center gap-1 px-1.5 py-1 rounded border border-cyan-400/35 text-cyan-300 hover:bg-cyan-500/15 text-[10px] font-mono shrink-0"
          title="Gerar Prancha Técnica 2D (IDW / ABNT SVG)"
        >
          <FileSpreadsheet className="h-3 w-3" />
          2D
        </button>

        <button
          type="button"
          onClick={() => setShowCG((v) => !v)}
          className={`px-1.5 py-1 rounded border text-[10px] font-mono shrink-0 ${
            showCG ? 'border-amber-400/60 text-amber-300 bg-amber-500/15' : 'border-transparent hover:bg-white/10 opacity-65'
          }`}
          title="Exibir Centro de Gravidade (CG)"
        >
          CG
        </button>

        <button
          type="button"
          onClick={() => setShowBounds((v) => !v)}
          className={`p-1.5 rounded border shrink-0 ${
            showBounds ? 'border-sky-400/60 text-sky-300 bg-sky-500/15' : 'border-transparent hover:bg-white/10 opacity-65'
          }`}
          title="Exibir Caixa Envolvente (Envelope)"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setShowGrid((v) => !v)}
          className={`p-1.5 rounded border shrink-0 ${
            showGrid ? 'border-sky-400/50 text-sky-400 bg-sky-500/10' : 'border-transparent hover:bg-white/10 opacity-60'
          }`}
          title="Alternar grade"
        >
          <Grid3X3 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setIsLightViewport((v) => !v)}
          className="p-1.5 rounded hover:bg-white/10 shrink-0"
          title="Alternar tema claro/escuro do viewport"
        >
          <SunMoon className="h-3.5 w-3.5" />
        </button>
      </header>

      {/* Main Split Body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Model Browser */}
        <aside className={`w-60 shrink-0 flex flex-col border-r overflow-hidden ${uiPanel}`}>
          <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider">
              <Layers className="h-3.5 w-3.5 text-amber-400" />
              Navegador
            </span>
            <span className={`text-[10px] font-mono tabular-nums ${uiMuted}`}>
              {assembly.parts.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            <div className="px-2 py-1 rounded bg-white/5 border border-white/10">
              <div className="font-semibold truncate text-[11px]">{assembly.name}</div>
              <div className={`text-[9.5px] font-mono ${uiMuted}`}>
                {assembly.mode === 'assembly' ? 'Montagem (IAM)' : 'Peça (IPT)'} · {assembly.units}
              </div>
            </div>

            <div className="relative">
              <Search className="h-3 w-3 absolute left-2 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                type="text"
                value={browserSearch}
                onChange={(e) => setBrowserSearch(e.target.value)}
                placeholder="Filtrar peças…"
                className="w-full pl-6 pr-2 py-1 rounded bg-black/25 border border-white/10 text-[10.5px] outline-none focus:border-amber-400/50"
              />
            </div>

            <div className="space-y-1">
              <div className={`px-1 text-[9.5px] uppercase tracking-wider flex items-center justify-between ${uiMuted}`}>
                <span>Peças / Componentes</span>
                {isolatedPartId && (
                  <button
                    type="button"
                    onClick={() => setIsolatedPartId(null)}
                    className="text-amber-400 hover:underline lowercase"
                  >
                    sair isol.
                  </button>
                )}
              </div>
              {filteredParts.map((part) => {
                const isSel = part.id === selectedPartId;
                const mat = INVENTOR_MATERIALS[part.materialId];
                return (
                  <div
                    key={part.id}
                    onClick={() => setSelectedPartId(part.id)}
                    className={`group flex items-center gap-1.5 px-2 py-1.5 rounded border cursor-pointer transition-colors ${
                      isSel
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                        : 'border-transparent hover:bg-white/5'
                    } ${part.suppressed ? 'opacity-45 line-through' : ''}`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0 border border-white/25"
                      style={{ backgroundColor: part.colorOverride || mat.color }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="truncate text-[11px] leading-tight">{part.name}</div>
                      <div className={`text-[9px] font-mono truncate ${uiMuted}`}>
                        {part.partNumber} · {mat.shortName}
                        {part.qty > 1 ? ` ×${part.qty}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updatePart(part.id, (p) => ({ ...p, grounded: !p.grounded }));
                      }}
                      className={`p-0.5 rounded ${part.grounded ? 'text-amber-400 opacity-100' : 'opacity-40 hover:opacity-100'}`}
                      title={part.grounded ? 'Desafixar peça (permitir gizmo)' : 'Fixar peça (travar gizmo)'}
                    >
                      {part.grounded ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updatePart(part.id, (p) => ({ ...p, visible: !p.visible }));
                      }}
                      className="p-0.5 rounded opacity-60 hover:opacity-100"
                      title={part.visible ? 'Ocultar peça' : 'Mostrar peça'}
                    >
                      {part.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-amber-400" />}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Mates / Restrições */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className={`px-1 text-[9.5px] uppercase tracking-wider flex items-center justify-between gap-1 ${uiMuted}`}>
                <span className="inline-flex items-center gap-1">
                  <Link2 className="h-3 w-3" />
                  Restrições ({assembly.mates.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowMates((v) => !v)}
                  className={`text-[9px] px-1 rounded ${showMates ? 'bg-amber-500/25 text-amber-300' : 'hover:bg-white/10'}`}
                  title="Exibir linhas das restrições em 3D"
                >
                  {showMates ? '3D On' : '3D Off'}
                </button>
              </div>
              {assembly.mates.map((m) => (
                <div
                  key={m.id}
                  className={`px-2 py-1 rounded bg-white/5 text-[10px] font-mono flex items-center justify-between gap-1 ${uiMuted}`}
                >
                  <span className="truncate">{m.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[8.5px] uppercase text-amber-400">{m.kind}</span>
                    <button
                      type="button"
                      onClick={() => deleteMate(m.id)}
                      className="hover:text-rose-400 opacity-60 hover:opacity-100"
                      title="Remover restrição"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  </div>
                </div>
              ))}
              {selectedPart && assembly.parts.length >= 2 && (
                <div className="space-y-1 pt-1">
                  <div className="flex gap-1">
                    <select
                      value={newMateKind}
                      onChange={(e) => setNewMateKind(e.target.value as InventorMate['kind'])}
                      className="w-1/2 px-1 py-0.5 rounded bg-black/35 border border-white/10 text-[9.5px]"
                    >
                      <option value="coincident">Coincidente</option>
                      <option value="concentric">Concêntrico</option>
                      <option value="parallel">Paralelo</option>
                      <option value="tangent">Tangente</option>
                      <option value="lock">Trava</option>
                    </select>
                    <select
                      value={newMateTargetId}
                      onChange={(e) => setNewMateTargetId(e.target.value)}
                      className="w-1/2 px-1 py-0.5 rounded bg-black/35 border border-white/10 text-[9.5px]"
                    >
                      <option value="">Com peça…</option>
                      {assembly.parts
                        .filter((p) => p.id !== selectedPart.id)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.partNumber}
                          </option>
                        ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={!newMateTargetId}
                    onClick={addMate}
                    className="w-full py-1 rounded border border-amber-400/40 text-amber-300 hover:bg-amber-500/15 text-[9.5px] disabled:opacity-35"
                  >
                    + Adicionar Mate
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Center WebGL Viewport */}
        <main className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
          <div ref={viewportRef} className="h-full w-full" />

          {/* ViewCube Presets */}
          <div
            className={`absolute top-2.5 right-2.5 flex flex-wrap gap-1 max-w-[196px] p-1 rounded border backdrop-blur-md ${
              isLightViewport
                ? 'bg-white/85 border-slate-300 text-slate-800'
                : 'bg-[#0b1017]/80 border-white/15 text-slate-200'
            }`}
          >
            {VIEW_PRESETS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => fitCamera(v.id)}
                className="px-1.5 py-0.5 rounded text-[9.5px] font-mono hover:bg-amber-500/25 hover:text-amber-300"
              >
                {v.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => fitCamera('iso')}
              className="p-0.5 rounded hover:bg-sky-500/25 text-sky-400"
              title="Enquadrar (F)"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>

          {/* Measure Readout Banner */}
          {activeTool === 'measure' && (
            <div className="absolute top-2.5 left-2.5 px-3 py-1.5 rounded border border-cyan-400/60 bg-[#0b1017]/90 text-cyan-200 font-mono text-[10.5px] space-y-0.5">
              <div className="font-semibold flex items-center gap-1.5">
                <Crosshair className="h-3.5 w-3.5 text-cyan-400" />
                Medição 3D ({measurePts.length}/2 pontos)
              </div>
              {measureInfo ? (
                <div className="tabular-nums">
                  Dist: <strong className="text-white">{measureInfo.dist.toFixed(2)} mm</strong> · ΔX:{measureInfo.dx.toFixed(1)} · ΔY:{measureInfo.dy.toFixed(1)} · ΔZ:{measureInfo.dz.toFixed(1)}
                </div>
              ) : (
                <div className="opacity-75 text-[10px]">
                  Clique em dois pontos da superfície 3D para medir.
                </div>
              )}
            </div>
          )}

          {/* Status Toast */}
          {statusBanner && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded border border-amber-400/50 bg-[#0b1017]/90 text-amber-300 text-[11px] font-mono shadow-lg pointer-events-none">
              {statusBanner}
            </div>
          )}

          {/* Bottom Stats Pill */}
          <div
            className={`absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded border backdrop-blur-md font-mono text-[10px] flex flex-wrap items-center gap-3 tabular-nums ${
              isLightViewport
                ? 'bg-white/85 border-slate-300 text-slate-700'
                : 'bg-[#0b1017]/80 border-white/15 text-slate-300'
            }`}
          >
            <span>Tri: {triangleCount.toLocaleString('pt-BR')}</span>
            <span className="text-amber-400 font-semibold">
              {massProps.totalMassKg.toFixed(2)} kg
            </span>
            <span className="text-emerald-400">
              R$ {massProps.totalCostBRL.toFixed(0)}
            </span>
            <span>
              Env: {envelopeSize[0].toFixed(0)}×{envelopeSize[1].toFixed(0)}×{envelopeSize[2].toFixed(0)} mm
            </span>
            {explodeFactor > 0 && (
              <span className="text-sky-400">Expl.: {Math.round(explodeFactor * 100)}%</span>
            )}
            {sectionAxis !== 'none' && (
              <span className="text-rose-400">Corte: {sectionAxis.toUpperCase()}</span>
            )}
            {interferences.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setInspectorTab('fea');
                  setShowInterferences(true);
                }}
                className="inline-flex items-center gap-1 text-rose-400 hover:underline"
              >
                <AlertTriangle className="h-3 w-3" />
                {interferences.length} interf.
              </button>
            )}
          </div>
        </main>

        {/* Right Parametric Inspector */}
        <aside className={`w-72 shrink-0 flex flex-col border-l overflow-hidden ${uiPanel}`}>
          <div className="grid grid-cols-4 border-b border-white/10 shrink-0 text-[10px] font-medium">
            {(
              [
                { id: 'params', label: 'Params', icon: SlidersHorizontal },
                { id: 'bom', label: 'BOM', icon: Table2 },
                { id: 'fea', label: 'Análise', icon: Activity },
                { id: 'view', label: 'Vista', icon: Scissors },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInspectorTab(tab.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 border-b-2 transition-colors ${
                    inspectorTab === tab.id
                      ? 'border-amber-400 text-amber-400'
                      : 'border-transparent opacity-65 hover:opacity-100'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            {inspectorTab === 'params' && (
              <>
                {!selectedPart ? (
                  <div className={`py-8 text-center text-[11px] ${uiMuted}`}>
                    Clique em uma peça 3D ou no navegador lateral para editar suas dimensões.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={selectedPart.name}
                        onChange={(e) =>
                          updatePart(selectedPart.id, (p) => ({ ...p, name: e.target.value }))
                        }
                        className="w-full px-2 py-1 rounded bg-black/30 border border-white/10 font-semibold text-xs"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={selectedPart.partNumber}
                          onChange={(e) =>
                            updatePart(selectedPart.id, (p) => ({ ...p, partNumber: e.target.value }))
                          }
                          className="px-2 py-1 rounded bg-black/30 border border-white/10 font-mono text-[10.5px]"
                        />
                        <input
                          type="number"
                          min={1}
                          value={selectedPart.qty}
                          onChange={(e) =>
                            updatePart(selectedPart.id, (p) => ({
                              ...p,
                              qty: Math.max(1, Math.round(Number(e.target.value) || 1)),
                            }))
                          }
                          className="px-2 py-1 rounded bg-black/30 border border-white/10 font-mono text-[10.5px] tabular-nums"
                          title="Quantidade no BOM"
                        />
                      </div>
                      <div className={`text-[10px] font-mono ${uiMuted}`}>
                        {INVENTOR_FEATURE_LABELS[selectedPart.kind]} ·{' '}
                        {computePartVolumeCm3(selectedPart).toFixed(1)} cm³ ·{' '}
                        <span className="text-amber-400">
                          {computePartMassKg(selectedPart).toFixed(3)} kg
                        </span>
                      </div>
                    </div>

                    {/* Material + Color Override */}
                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      <label className={`text-[9.5px] uppercase tracking-wider ${uiMuted}`}>
                        Material & Acabamento
                      </label>
                      <div className="flex gap-1.5">
                        <select
                          value={selectedPart.materialId}
                          onChange={(e) =>
                            updatePart(selectedPart.id, (p) => ({
                              ...p,
                              materialId: e.target.value as InventorMaterialId,
                              colorOverride: undefined,
                            }))
                          }
                          className="flex-1 min-w-0 px-2 py-1.5 rounded bg-black/40 border border-white/10 text-[10.5px]"
                        >
                          {INVENTOR_MATERIAL_LIST.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.densityGCm3})
                            </option>
                          ))}
                        </select>
                        <input
                          type="color"
                          value={
                            selectedPart.colorOverride ||
                            INVENTOR_MATERIALS[selectedPart.materialId].color
                          }
                          onChange={(e) =>
                            updatePart(selectedPart.id, (p) => ({
                              ...p,
                              colorOverride: e.target.value,
                            }))
                          }
                          className="h-7 w-7 rounded border border-white/15 bg-transparent cursor-pointer shrink-0"
                          title="Cor personalizada"
                        />
                      </div>
                      <div className={`flex justify-between text-[9px] font-mono ${uiMuted}`}>
                        <span>σy: {INVENTOR_MATERIALS[selectedPart.materialId].yieldMPa} MPa</span>
                        <span>R$ {INVENTOR_MATERIALS[selectedPart.materialId].costPerKgBRL}/kg</span>
                      </div>
                    </div>

                    {/* Parametric Dimensions */}
                    <div className="space-y-2 pt-2 border-t border-white/10">
                      <div className={`text-[9.5px] uppercase tracking-wider ${uiMuted}`}>
                        Dimensões Paramétricas (mm)
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(['extrude_box', 'bracket_l', 'u_channel', 'i_beam', 'linear_rail'].includes(selectedPart.kind)
                          ? [
                              { k: 'width', label: 'Largura', min: 10, max: 320 },
                              { k: 'height', label: 'Altura', min: 4, max: 240 },
                              { k: 'depth', label: 'Comprim.', min: 8, max: 400 },
                              { k: 'thickness', label: 'Espessura', min: 2, max: 50 },
                            ]
                          : selectedPart.kind === 'spur_gear' || selectedPart.kind === 'bevel_gear'
                          ? [
                              { k: 'teeth', label: 'Dentes (Z)', min: 8, max: 64 },
                              { k: 'module', label: 'Módulo (m)', min: 1, max: 8 },
                              { k: 'thickness', label: 'Largura', min: 4, max: 60 },
                              { k: 'innerRadius', label: 'Furo (r)', min: 2, max: 40 },
                            ]
                          : selectedPart.kind === 'worm_screw'
                          ? [
                              { k: 'radius', label: 'Raio Ext.', min: 5, max: 40 },
                              { k: 'height', label: 'Comprim.', min: 20, max: 220 },
                              { k: 'pitch', label: 'Passo', min: 3, max: 20 },
                              { k: 'coils', label: 'Voltas', min: 2, max: 16 },
                            ]
                          : selectedPart.kind === 'flange'
                          ? [
                              { k: 'radius', label: 'Raio Ext.', min: 15, max: 140 },
                              { k: 'innerRadius', label: 'Furo (r)', min: 4, max: 80 },
                              { k: 'thickness', label: 'Espessura', min: 4, max: 40 },
                              { k: 'boltCount', label: 'Nº Furos', min: 3, max: 16 },
                            ]
                          : selectedPart.kind === 'spring_coil'
                          ? [
                              { k: 'radius', label: 'Raio Médio', min: 4, max: 60 },
                              { k: 'thickness', label: 'Fio Ø', min: 1, max: 10 },
                              { k: 'pitch', label: 'Passo', min: 3, max: 25 },
                              { k: 'coils', label: 'Espiras', min: 2, max: 16 },
                            ]
                          : selectedPart.kind === 'threaded_rod'
                          ? [
                              { k: 'radius', label: 'Raio Ext.', min: 3, max: 40 },
                              { k: 'height', label: 'Comprim.', min: 20, max: 260 },
                              { k: 'pitch', label: 'Passo Rosca', min: 2, max: 12 },
                            ]
                          : selectedPart.kind === 'hex_nut' || selectedPart.kind === 'washer_flat' || selectedPart.kind === 'pulley_belt'
                          ? [
                              { k: 'radius', label: 'Raio Ext.', min: 5, max: 120 },
                              { k: 'innerRadius', label: 'Furo (r)', min: 2, max: 80 },
                              { k: 'thickness', label: 'Espessura', min: 1, max: 60 },
                            ]
                          : [
                              { k: 'radius', label: 'Raio', min: 3, max: 120 },
                              { k: 'innerRadius', label: 'Raio Int.', min: 0, max: 80 },
                              { k: 'height', label: 'Altura', min: 8, max: 220 },
                              { k: 'thickness', label: 'Espessura', min: 2, max: 50 },
                            ]
                        ).map((field) => {
                          const key = field.k as keyof InventorPart['params'];
                          return (
                            <label key={field.k} className="space-y-0.5">
                              <span className={`text-[9.5px] ${uiMuted}`}>{field.label}</span>
                              <input
                                type="number"
                                step="any"
                                min={field.min}
                                max={field.max}
                                value={selectedPart.params[key]}
                                onChange={(e) => {
                                  const v = Number(e.target.value);
                                  if (!Number.isFinite(v)) return;
                                  updatePart(selectedPart.id, (p) => ({
                                    ...p,
                                    params: { ...p.params, [key]: Math.max(field.min, Math.min(field.max, v)) },
                                  }));
                                }}
                                className="w-full px-2 py-1 rounded bg-black/30 border border-white/10 font-mono text-[10.5px] tabular-nums"
                              />
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Position & Rotation */}
                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      <div className="flex items-center justify-between">
                        <span className={`text-[9.5px] uppercase tracking-wider ${uiMuted}`}>Posição (mm)</span>
                        <button
                          type="button"
                          onClick={() => dropPartToGround(selectedPart.id)}
                          className="inline-flex items-center gap-0.5 text-[9px] text-sky-400 hover:underline"
                        >
                          <ArrowDownToLine className="h-2.5 w-2.5" /> Chão (Y=0)
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                          <label key={axis} className="space-y-0.5">
                            <span className={`text-[9px] font-mono ${uiMuted}`}>{axis}</span>
                            <input
                              type="number"
                              step="1"
                              value={selectedPart.position[idx]}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                updatePart(selectedPart.id, (p) => {
                                  const pos: [number, number, number] = [...p.position];
                                  pos[idx] = val;
                                  return { ...p, position: pos };
                                });
                              }}
                              className="w-full px-1.5 py-1 rounded bg-black/30 border border-white/10 font-mono text-[10px] tabular-nums"
                            />
                          </label>
                        ))}
                      </div>
                      <div className={`text-[9.5px] uppercase tracking-wider pt-1 ${uiMuted}`}>Rotação (°)</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['RX', 'RY', 'RZ'] as const).map((axis, idx) => (
                          <label key={axis} className="space-y-0.5">
                            <span className={`text-[9px] font-mono ${uiMuted}`}>{axis}</span>
                            <input
                              type="number"
                              step="5"
                              value={selectedPart.rotation[idx]}
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0;
                                updatePart(selectedPart.id, (p) => {
                                  const rot: [number, number, number] = [...p.rotation];
                                  rot[idx] = val;
                                  return { ...p, rotation: rot };
                                });
                              }}
                              className="w-full px-1.5 py-1 rounded bg-black/30 border border-white/10 font-mono text-[10px] tabular-nums"
                            />
                          </label>
                        ))}
                      </div>
                    </div>

                    {/* Patterns (Circular / Linear) */}
                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      <div className={`text-[9.5px] uppercase tracking-wider ${uiMuted}`}>
                        Padrão / Matriz de Cópias
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                        <label className="space-y-0.5">
                          <span className={uiMuted}>Qtd</span>
                          <input
                            type="number"
                            min={2}
                            max={16}
                            value={patCount}
                            onChange={(e) => setPatCount(Math.max(2, Math.min(16, Number(e.target.value) || 4)))}
                            className="w-full px-1.5 py-1 rounded bg-black/30 border border-white/10 font-mono tabular-nums"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className={uiMuted}>Raio/Passo</span>
                          <input
                            type="number"
                            min={5}
                            value={patRadius}
                            onChange={(e) => setPatRadius(Math.max(5, Number(e.target.value) || 30))}
                            className="w-full px-1.5 py-1 rounded bg-black/30 border border-white/10 font-mono tabular-nums"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className={uiMuted}>Eixo Lin.</span>
                          <select
                            value={patAxis}
                            onChange={(e) => setPatAxis(e.target.value as 'x' | 'y' | 'z')}
                            className="w-full px-1 py-1 rounded bg-black/35 border border-white/10 font-mono"
                          >
                            <option value="x">X</option>
                            <option value="y">Y</option>
                            <option value="z">Z</option>
                          </select>
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const created = buildCircularPatternParts(selectedPart, patCount, patRadius);
                            commitParts((prev) => [...prev, ...created]);
                            flashStatus(`Matriz circular: ${created.length} instâncias geradas.`);
                          }}
                          className="py-1 rounded border border-sky-400/40 text-sky-300 hover:bg-sky-500/15 text-[10px]"
                        >
                          Circular
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const created = buildLinearPatternParts(selectedPart, patCount, patRadius, patAxis);
                            commitParts((prev) => [...prev, ...created]);
                            flashStatus(`Matriz linear: +${created.length} cópias em ${patAxis.toUpperCase()}.`);
                          }}
                          className="py-1 rounded border border-sky-400/40 text-sky-300 hover:bg-sky-500/15 text-[10px]"
                        >
                          Linear
                        </button>
                      </div>
                    </div>

                    {/* Quick Actions */}
                    <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => mirrorPart(selectedPart.id, 'x')}
                        className="py-1 rounded border border-white/10 hover:bg-white/10 text-[10px]"
                      >
                        Espelhar X
                      </button>
                      <button
                        type="button"
                        onClick={() => mirrorPart(selectedPart.id, 'z')}
                        className="py-1 rounded border border-white/10 hover:bg-white/10 text-[10px]"
                      >
                        Espelhar Z
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicatePart(selectedPart)}
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                      >
                        <Copy className="h-3 w-3" />
                        Duplicar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updatePart(selectedPart.id, (p) => ({ ...p, suppressed: !p.suppressed }))
                        }
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                      >
                        {selectedPart.suppressed ? 'Reativar' : 'Suprimir'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePart(selectedPart.id)}
                        className="col-span-2 flex items-center justify-center gap-1 py-1.5 rounded border border-rose-500/30 text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remover peça
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {inspectorTab === 'bom' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className={`text-[10px] uppercase tracking-wider ${uiMuted}`}>
                    BOM & Propriedades
                  </span>
                  <button
                    type="button"
                    onClick={handleExportBom}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px]"
                  >
                    <Download className="h-3 w-3" /> CSV
                  </button>
                </div>

                <div className="rounded border border-white/10 bg-black/25 p-2 font-mono text-[10px] space-y-1">
                  <div className="flex justify-between">
                    <span className={uiMuted}>Massa total</span>
                    <span className="text-amber-400 font-semibold tabular-nums">
                      {massProps.totalMassKg.toFixed(3)} kg
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className={uiMuted}>Volume / Área Sup.</span>
                    <span className="tabular-nums">
                      {massProps.totalVolumeCm3.toFixed(1)} cm³ · {massProps.totalSurfaceCm2.toFixed(0)} cm²
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className={uiMuted}>Custo estimado*</span>
                    <span className="text-emerald-400 tabular-nums">
                      R$ {massProps.totalCostBRL.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className={uiMuted}>Inércia Ix/Iy/Iz</span>
                    <span className="tabular-nums">
                      {massProps.inertiaXKgCm2.toFixed(0)}/{massProps.inertiaYKgCm2.toFixed(0)}/{massProps.inertiaZKgCm2.toFixed(0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className={uiMuted}>Centro Grav. (mm)</span>
                    <span className="tabular-nums">
                      ({massProps.centerOfMass.map((v) => v.toFixed(0)).join(', ')})
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-white/10">
                    <span className={uiMuted}>Impressão 3D (PLA)</span>
                    <span className="text-cyan-400 tabular-nums">
                      ~{massProps.printFilamentGrams.toFixed(0)}g · ~{massProps.printTimeHours.toFixed(1)}h
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {bomRows.map((r) => (
                    <div
                      key={r.partId}
                      onClick={() => setSelectedPartId(r.partId)}
                      className="rounded border border-white/10 p-2 hover:bg-white/5 cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate text-[11px]">{r.name}</span>
                        <span className="font-mono text-[9.5px] text-amber-400 tabular-nums shrink-0">
                          {r.totalMassKg.toFixed(2)} kg
                        </span>
                      </div>
                      <div className={`flex justify-between font-mono text-[9.5px] ${uiMuted}`}>
                        <span>
                          {r.partNumber} · {r.materialName} ×{r.qty}
                        </span>
                        <span className="tabular-nums">{r.massSharePct.toFixed(1)}%</span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${Math.min(100, Math.max(2, r.massSharePct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {inspectorTab === 'fea' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className={`text-[10px] uppercase tracking-wider ${uiMuted}`}>
                    Estimativa de Tensão / SF
                  </div>
                  <label className="block space-y-1">
                    <span className={`text-[10px] ${uiMuted}`}>Carga aplicada (Newtons)</span>
                    <input
                      type="number"
                      min={100}
                      step={100}
                      value={feaLoadN}
                      onChange={(e) => setFeaLoadN(Math.max(100, Number(e.target.value) || 1000))}
                      className="w-full px-2 py-1 rounded bg-black/35 border border-white/10 font-mono text-[11px] tabular-nums"
                    />
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[10.5px] pt-0.5">
                    <input
                      type="checkbox"
                      checked={showFeaHeatmap}
                      onChange={(e) => setShowFeaHeatmap(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    Mapa de cores σ/SF no 3D
                  </label>
                  <p className={`text-[9.5px] leading-snug ${uiMuted}`}>
                    Cálculo preliminar analítico (σ = F / A) vs σy. Não substitui FEA certificado.
                  </p>
                </div>

                {/* Interference Detection */}
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] uppercase tracking-wider flex items-center gap-1 ${uiMuted}`}>
                      <AlertTriangle className="h-3 w-3 text-amber-400" />
                      Interferências ({interferences.length})
                    </span>
                    <label className="inline-flex items-center gap-1 text-[9.5px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showInterferences}
                        onChange={(e) => setShowInterferences(e.target.checked)}
                        className="accent-rose-500"
                      />
                      Realçar 3D
                    </label>
                  </div>
                  {interferences.length === 0 ? (
                    <div className="rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-1.5 text-[10px] text-emerald-300">
                      Nenhuma colisão de caixas envolventes detectada.
                    </div>
                  ) : (
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {interferences.map((hit, idx) => (
                        <div
                          key={`${hit.partAId}-${hit.partBId}-${idx}`}
                          onClick={() => setSelectedPartId(hit.partAId)}
                          className="rounded border border-rose-500/35 bg-rose-500/10 px-2 py-1.5 cursor-pointer hover:bg-rose-500/20 space-y-0.5 text-[9.5px]"
                        >
                          <div className="font-semibold text-rose-200 truncate">
                            {hit.partAName} × {hit.partBName}
                          </div>
                          <div className="font-mono text-rose-300/80 tabular-nums">
                            Sobrep.: {hit.overlapMm.map((v) => v.toFixed(1)).join('×')} mm ({hit.overlapVolCm3.toFixed(1)} cm³)
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  {feaRows.map((row) => (
                    <div
                      key={row.id}
                      onClick={() => setSelectedPartId(row.id)}
                      className="rounded border border-white/10 p-2 hover:bg-white/5 cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium truncate text-[10.5px]">{row.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono text-[8.5px] font-bold uppercase ${
                            row.status === 'ok'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : row.status === 'warn'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          SF {row.sf >= 99 ? '99+' : row.sf.toFixed(1)}
                        </span>
                      </div>
                      <div className={`flex justify-between font-mono text-[9px] ${uiMuted}`}>
                        <span>{row.material}</span>
                        <span>
                          {row.stressMPa.toFixed(1)} / {row.yieldMPa} MPa
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {inspectorTab === 'view' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] font-mono">
                    <span className="uppercase tracking-wider">Vista Explodida</span>
                    <span className="text-sky-400 tabular-nums">{Math.round(explodeFactor * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={explodeFactor}
                    onChange={(e) => setExplodeFactor(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setExplodeFactor(0)}
                      className="flex-1 py-1 rounded border border-white/10 hover:bg-white/10 text-[10px]"
                    >
                      Montado
                    </button>
                    <button
                      type="button"
                      onClick={() => setExplodeFactor(0.65)}
                      className="flex-1 py-1 rounded border border-white/10 hover:bg-white/10 text-[10px]"
                    >
                      Explodido
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className={`text-[10px] uppercase tracking-wider ${uiMuted}`}>
                    Plano de Corte (Seção)
                  </div>
                  <div className="grid grid-cols-4 gap-1 text-[10px] font-mono">
                    {(['none', 'x', 'y', 'z'] as const).map((ax) => (
                      <button
                        key={ax}
                        type="button"
                        onClick={() => setSectionAxis(ax)}
                        className={`py-1 rounded border uppercase ${
                          sectionAxis === ax
                            ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                            : 'border-white/10 hover:bg-white/10'
                        }`}
                      >
                        {ax === 'none' ? 'Off' : ax}
                      </button>
                    ))}
                  </div>
                  {sectionAxis !== 'none' && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[9.5px] font-mono">
                        <span>Posição do plano</span>
                        <span className="tabular-nums">{sectionOffset.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={-0.95}
                        max={0.95}
                        step={0.05}
                        value={sectionOffset}
                        onChange={(e) => setSectionOffset(Number(e.target.value))}
                        className="w-full accent-rose-500"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className={`text-[10px] uppercase tracking-wider ${uiMuted}`}>
                    Auxiliares & Atalhos
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                    <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} className="accent-sky-500" />
                    Grade de referência (mm)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                    <input type="checkbox" checked={showAxes} onChange={(e) => setShowAxes(e.target.checked)} className="accent-sky-500" />
                    Eixos de origem XYZ
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                    <input type="checkbox" checked={showCG} onChange={(e) => setShowCG(e.target.checked)} className="accent-amber-500" />
                    Centro de gravidade (CG)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                    <input type="checkbox" checked={showBounds} onChange={(e) => setShowBounds(e.target.checked)} className="accent-sky-500" />
                    Caixa envolvente (Envelope)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                    <input type="checkbox" checked={showMates} onChange={(e) => setShowMates(e.target.checked)} className="accent-amber-500" />
                    Linhas de restrição (Mates)
                  </label>
                  <div className={`pt-2 border-t border-white/10 text-[9.5px] font-mono space-y-0.5 ${uiMuted}`}>
                    <div>Q Sel · W Mover · E Girar · M Medir</div>
                    <div>G Snap · I Isolar · F Enquadrar · Del Apagar</div>
                    <div>Espaço Simular · Ctrl+Z/Y Desfazer · Ctrl+D Dup.</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* 2D ABNT Blueprint Modal (IDW) */}
      {blueprintSvg && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex flex-col w-full max-w-5xl max-h-full rounded-lg border border-white/15 bg-[#0f1620] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <FileSpreadsheet className="h-4 w-4 text-cyan-400" />
                Prancha Técnica 2D (IDW / ABNT) — {assembly.name}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadBlueprint}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-cyan-500 text-slate-950 font-semibold text-[11px] hover:bg-cyan-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar SVG
                </button>
                <button
                  type="button"
                  onClick={() => setBlueprintSvg(null)}
                  className="p-1 rounded hover:bg-white/10 text-slate-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-200 p-4 flex items-center justify-center">
              <img
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(blueprintSvg)}`}
                alt="Prancha Técnica 2D ABNT"
                className="max-w-full max-h-[70vh] shadow-xl bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
