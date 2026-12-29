import * as THREE from 'three';
import { INVENTOR_MATERIALS, createPartStandardMaterial } from './materials';
import {
  INVENTOR_FEATURE_LABELS,
  type InventorAssembly,
  type InventorBomRow,
  type InventorInterferencePair,
  type InventorPart,
} from './types';

function makeMeshedGroup(
  geometries: THREE.BufferGeometry[],
  material: THREE.Material,
  showEdges: boolean,
  edgeColor: number,
  partId: string,
  extraMeshes?: THREE.Mesh[]
): THREE.Group {
  const group = new THREE.Group();
  group.userData.partId = partId;
  const edgeMat = new THREE.LineBasicMaterial({
    color: edgeColor,
    transparent: true,
    opacity: 0.55,
  });

  for (const geo of geometries) {
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.partId = partId;
    group.add(mesh);

    if (showEdges) {
      const edges = new THREE.EdgesGeometry(geo, 24);
      const line = new THREE.LineSegments(edges, edgeMat);
      line.userData.isEdge = true;
      line.userData.partId = partId;
      group.add(line);
    }
  }

  if (extraMeshes) {
    for (const m of extraMeshes) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.partId = partId;
      group.add(m);
    }
  }

  return group;
}

/** Build involute-approximated spur gear with central bore, keyway, and raised hub */
function buildSpurGearGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { teeth, module: mod, thickness, innerRadius, bevel } = part.params;
  const z = Math.max(8, Math.min(80, Math.round(teeth)));
  const m = Math.max(0.8, mod);
  const rp = (z * m) / 2;
  const ra = rp + m * 0.95;
  const rf = Math.max(innerRadius + 3, rp - m * 1.18);
  const step = (Math.PI * 2) / z;

  const shape = new THREE.Shape();
  for (let i = 0; i < z; i += 1) {
    const a0 = i * step;
    const a1 = a0 + step * 0.16;
    const a2 = a0 + step * 0.30;
    const a3 = a0 + step * 0.50;
    const a4 = a0 + step * 0.64;

    const p0 = [Math.cos(a0) * rf, Math.sin(a0) * rf] as const;
    const p1 = [Math.cos(a1) * rf, Math.sin(a1) * rf] as const;
    const p2 = [Math.cos(a2) * ra, Math.sin(a2) * ra] as const;
    const p3 = [Math.cos(a3) * ra, Math.sin(a3) * ra] as const;
    const p4 = [Math.cos(a4) * rf, Math.sin(a4) * rf] as const;

    if (i === 0) shape.moveTo(p0[0], p0[1]);
    else shape.lineTo(p0[0], p0[1]);
    shape.lineTo(p1[0], p1[1]);
    shape.lineTo(p2[0], p2[1]);
    shape.lineTo(p3[0], p3[1]);
    shape.lineTo(p4[0], p4[1]);
  }
  shape.closePath();

  const bore = Math.max(0, Math.min(rf - 2.5, innerRadius));
  if (bore > 0.5) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, bore, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const bev = Math.min(bevel, thickness * 0.18, m * 0.35);
  const gearGeo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(2, thickness - bev * 2),
    bevelEnabled: bev > 0.05,
    bevelThickness: bev,
    bevelSize: bev * 0.5,
    bevelSegments: 2,
    curveSegments: 8,
  });
  gearGeo.rotateX(-Math.PI / 2);
  gearGeo.translate(0, -thickness / 2 + bev, 0);

  // Raised central hub boss for authentic mechanical silhouette
  const geos: THREE.BufferGeometry[] = [gearGeo];
  if (bore > 0.5 && rf > bore + 5) {
    const hubOuter = Math.min(rf - 2, bore + Math.max(5, m * 2.2));
    const hubShape = new THREE.Shape();
    hubShape.absarc(0, 0, hubOuter, 0, Math.PI * 2, false);
    const hubHole = new THREE.Path();
    hubHole.absarc(0, 0, bore, 0, Math.PI * 2, true);
    hubShape.holes.push(hubHole);
    const hubH = thickness + Math.min(6, thickness * 0.35);
    const hubGeo = new THREE.ExtrudeGeometry(hubShape, {
      depth: hubH,
      bevelEnabled: true,
      bevelThickness: 0.6,
      bevelSize: 0.5,
      bevelSegments: 2,
      curveSegments: 28,
    });
    hubGeo.rotateX(-Math.PI / 2);
    hubGeo.translate(0, -hubH / 2, 0);
    geos.push(hubGeo);
  }

  return geos;
}

/** Build machined flange with central bore, bolt-circle PCD holes, and raised neck */
function buildFlangeGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { radius, innerRadius, thickness, boltCount, boltCircle, bevel } = part.params;
  const rOut = Math.max(12, radius);
  const rIn = Math.max(2, Math.min(rOut - 6, innerRadius));
  const pcd = Math.max(rIn + 5, Math.min(rOut - 5, boltCircle));
  const nBolts = Math.max(3, Math.min(16, Math.round(boltCount)));
  const boltR = Math.max(2, Math.min((rOut - rIn) * 0.22, 5.5));

  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOut, 0, Math.PI * 2, false);

  const centerHole = new THREE.Path();
  centerHole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
  shape.holes.push(centerHole);

  for (let i = 0; i < nBolts; i += 1) {
    const ang = (i / nBolts) * Math.PI * 2;
    const h = new THREE.Path();
    h.absarc(Math.cos(ang) * pcd, Math.sin(ang) * pcd, boltR, 0, Math.PI * 2, true);
    shape.holes.push(h);
  }

  const bev = Math.min(bevel, thickness * 0.2);
  const disc = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(2, thickness),
    bevelEnabled: bev > 0.05,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
    curveSegments: 32,
  });
  disc.rotateX(-Math.PI / 2);

  // Raised weld-neck collar
  const neckShape = new THREE.Shape();
  neckShape.absarc(0, 0, Math.min(rOut - boltR * 1.4, rIn + 8), 0, Math.PI * 2, false);
  const nHole = new THREE.Path();
  nHole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
  neckShape.holes.push(nHole);
  const neck = new THREE.ExtrudeGeometry(neckShape, {
    depth: Math.max(3, thickness * 0.65),
    bevelEnabled: true,
    bevelThickness: 0.7,
    bevelSize: 0.6,
    bevelSegments: 2,
    curveSegments: 28,
  });
  neck.rotateX(-Math.PI / 2);
  neck.translate(0, thickness, 0);

  return [disc, neck];
}

/** Build gusseted L-bracket with mounting holes */
function buildBracketLGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { width, height, depth, thickness, bevel } = part.params;
  const w = Math.max(20, width);
  const h = Math.max(20, height);
  const d = Math.max(14, depth);
  const t = Math.max(3, Math.min(w * 0.35, h * 0.35, thickness));

  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(w, 0);
  shape.lineTo(w, t);
  shape.lineTo(t, t);
  shape.lineTo(t, h);
  shape.lineTo(0, h);
  shape.closePath();

  const bev = Math.min(bevel, t * 0.25);
  const body = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: bev > 0.05,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
  });
  body.translate(0, 0, -d / 2);

  // Center triangular reinforcement gusset rib
  const ribShape = new THREE.Shape();
  ribShape.moveTo(t, t);
  ribShape.lineTo(w * 0.72, t);
  ribShape.lineTo(t, h * 0.72);
  ribShape.closePath();
  const ribT = Math.max(3, t * 0.6);
  const rib = new THREE.ExtrudeGeometry(ribShape, {
    depth: ribT,
    bevelEnabled: true,
    bevelThickness: 0.5,
    bevelSize: 0.5,
    bevelSegments: 1,
  });
  rib.translate(0, 0, -ribT / 2);

  return [body, rib];
}

/** Build hex bolt with head, flange washer, shank, and chamfered tip */
function buildHexBoltGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { radius, height, thickness } = part.params;
  const shankR = Math.max(2, radius);
  const headR = shankR * 1.75;
  const headH = Math.max(3, thickness);
  const shankH = Math.max(8, height);

  const hex = new THREE.Shape();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * headR;
    const y = Math.sin(a) * headR;
    if (i === 0) hex.moveTo(x, y);
    else hex.lineTo(x, y);
  }
  hex.closePath();

  const headGeo = new THREE.ExtrudeGeometry(hex, {
    depth: headH,
    bevelEnabled: true,
    bevelThickness: 0.7,
    bevelSize: 0.6,
    bevelSegments: 2,
  });
  headGeo.rotateX(-Math.PI / 2);
  headGeo.translate(0, 0, 0);

  const washerGeo = new THREE.CylinderGeometry(headR * 1.05, headR * 1.05, 1.4, 24);
  washerGeo.translate(0, -0.7, 0);

  const shankGeo = new THREE.CylinderGeometry(shankR, shankR * 0.92, shankH, 20);
  shankGeo.translate(0, -shankH / 2 - 1.2, 0);

  return [headGeo, washerGeo, shankGeo];
}

/** Build deep-groove ball bearing (outer race, inner race, steel balls) */
function buildBearingGeometries(part: InventorPart): {
  geos: THREE.BufferGeometry[];
  extra: THREE.Mesh[];
} {
  const { radius, innerRadius, thickness, boltCount } = part.params;
  const rOut = Math.max(12, radius);
  const rIn = Math.max(4, Math.min(rOut - 6, innerRadius));
  const w = Math.max(5, thickness);
  const rMid = (rOut + rIn) / 2;
  const band = (rOut - rIn) * 0.24;

  const makeRing = (ro: number, ri: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, ro, 0, Math.PI * 2, false);
    const h = new THREE.Path();
    h.absarc(0, 0, ri, 0, Math.PI * 2, true);
    s.holes.push(h);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: w,
      bevelEnabled: true,
      bevelThickness: 0.6,
      bevelSize: 0.5,
      bevelSegments: 2,
      curveSegments: 32,
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -w / 2, 0);
    return g;
  };

  const outerRace = makeRing(rOut, rMid + band * 0.55);
  const innerRace = makeRing(rMid - band * 0.55, rIn);

  const ballCount = Math.max(5, Math.min(16, Math.round(boltCount)));
  const ballR = Math.max(1.5, Math.min(w * 0.36, (rOut - rIn) * 0.27));
  const ballMat = new THREE.MeshStandardMaterial({
    color: '#e6edf5',
    metalness: 0.98,
    roughness: 0.08,
  });
  const extra: THREE.Mesh[] = [];
  const ballGeo = new THREE.SphereGeometry(ballR, 14, 12);
  for (let i = 0; i < ballCount; i += 1) {
    const a = (i / ballCount) * Math.PI * 2;
    const m = new THREE.Mesh(ballGeo, ballMat);
    m.position.set(Math.cos(a) * rMid, 0, Math.sin(a) * rMid);
    extra.push(m);
  }

  return { geos: [outerRace, innerRace], extra };
}

/** Build helical compression spring using TubeGeometry */
function buildSpringGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { radius, thickness, pitch, coils } = part.params;
  const r = Math.max(4, radius);
  const wireR = Math.max(0.8, thickness * 0.5);
  const c = Math.max(2, Math.min(16, coils));
  const p = Math.max(wireR * 2.4, pitch);

  const pts: THREE.Vector3[] = [];
  const totalSteps = Math.round(c * 24);
  for (let i = 0; i <= totalSteps; i += 1) {
    const t = i / 24;
    const a = t * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * r, t * p, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, totalSteps, wireR, 10, false);
  return [tube];
}

/** Build swept 90° industrial pipe elbow */
function buildPipeElbowGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { radius, innerRadius, thickness } = part.params;
  const bendR = Math.max(18, radius);
  const pipeR = Math.max(6, innerRadius + thickness);

  const pts: THREE.Vector3[] = [];
  const steps = 20;
  for (let i = 0; i <= steps; i += 1) {
    const ang = (i / steps) * (Math.PI / 2);
    pts.push(new THREE.Vector3(bendR - Math.cos(ang) * bendR, Math.sin(ang) * bendR, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const pipe = new THREE.TubeGeometry(curve, 28, pipeR, 20, false);
  return [pipe];
}

/** Build stepped precision shaft via LatheGeometry */
function buildShaftGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { radius, height } = part.params;
  const r = Math.max(3, radius);
  const h = Math.max(16, height);
  const half = h / 2;

  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0, -half),
    new THREE.Vector2(r * 0.82, -half),
    new THREE.Vector2(r * 0.92, -half + 2),
    new THREE.Vector2(r * 0.92, -half * 0.45),
    new THREE.Vector2(r * 1.12, -half * 0.42),
    new THREE.Vector2(r * 1.12, half * 0.42),
    new THREE.Vector2(r * 0.9, half * 0.45),
    new THREE.Vector2(r * 0.9, half - 2),
    new THREE.Vector2(r * 0.78, half),
    new THREE.Vector2(0, half),
  ];
  const lathe = new THREE.LatheGeometry(profile, 32);
  return [lathe];
}

/** Build tapered cone nozzle / reducer via LatheGeometry */
function buildConeNozzleGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { radius, innerRadius, height, thickness } = part.params;
  const rBase = Math.max(10, radius);
  const rTip = Math.max(4, Math.min(rBase - 3, innerRadius));
  const h = Math.max(14, height);
  const wall = Math.max(1.5, Math.min(rTip * 0.5, thickness));

  const profile: THREE.Vector2[] = [
    new THREE.Vector2(rBase - wall, -h / 2),
    new THREE.Vector2(rBase + 3, -h / 2),
    new THREE.Vector2(rBase + 3, -h / 2 + 5),
    new THREE.Vector2(rBase, -h / 2 + 6),
    new THREE.Vector2(rTip + wall, h / 2 - 4),
    new THREE.Vector2(rTip + wall + 1.5, h / 2),
    new THREE.Vector2(rTip, h / 2),
    new THREE.Vector2(rBase - wall, -h / 2),
  ];
  const lathe = new THREE.LatheGeometry(profile, 32);
  return [lathe];
}

/** Build chamfered extruded block with optional central machined bore */
function buildExtrudeBoxGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { width, height, depth, innerRadius, bevel } = part.params;
  const w = Math.max(8, width);
  const h = Math.max(4, height);
  const d = Math.max(8, depth);
  const bev = Math.min(bevel, h * 0.25, w * 0.08, d * 0.08);

  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -d / 2);
  shape.lineTo(w / 2, -d / 2);
  shape.lineTo(w / 2, d / 2);
  shape.lineTo(-w / 2, d / 2);
  shape.closePath();

  const maxHole = Math.min(w, d) * 0.36;
  if (innerRadius > 1 && innerRadius < maxHole) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, innerRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(2, h - bev * 2),
    bevelEnabled: bev > 0.05,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -h / 2 + bev, 0);
  return [geo];
}

/** Build beveled hex nut with inner bore */
function buildHexNutGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { radius, innerRadius, thickness, bevel } = part.params;
  const rOut = Math.max(5, radius);
  const rIn = Math.max(1.5, Math.min(rOut * 0.72, innerRadius));
  const h = Math.max(3, thickness);
  const bev = Math.min(bevel, h * 0.22);

  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * rOut;
    const y = Math.sin(a) * rOut;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1.5, h - bev * 2),
    bevelEnabled: bev > 0.05,
    bevelThickness: bev,
    bevelSize: bev * 0.65,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -h / 2 + bev, 0);
  return [geo];
}

/** Build precision flat washer */
function buildWasherGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { radius, innerRadius, thickness, bevel } = part.params;
  const rOut = Math.max(5, radius);
  const rIn = Math.max(2, Math.min(rOut - 2, innerRadius));
  const h = Math.max(1, thickness);
  const bev = Math.min(bevel, h * 0.25);

  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOut, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.5, h),
    bevelEnabled: bev > 0.05,
    bevelThickness: bev,
    bevelSize: bev * 0.5,
    bevelSegments: 1,
    curveSegments: 32,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -h / 2, 0);
  return [geo];
}

/** Build V-belt pulley via LatheGeometry */
function buildPulleyBeltGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { radius, innerRadius, thickness } = part.params;
  const rOut = Math.max(14, radius);
  const rIn = Math.max(3, Math.min(rOut * 0.55, innerRadius));
  const w = Math.max(10, thickness);
  const hw = w / 2;
  const grooveBottom = Math.max(rIn + 4, rOut * 0.72);
  const hubR = Math.min(grooveBottom - 1.5, rIn + 7);

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rIn, -hw),
    new THREE.Vector2(hubR, -hw),
    new THREE.Vector2(hubR, -hw * 0.65),
    new THREE.Vector2(rOut, -hw * 0.85),
    new THREE.Vector2(rOut, -hw * 0.55),
    new THREE.Vector2(grooveBottom, -hw * 0.14),
    new THREE.Vector2(grooveBottom, hw * 0.14),
    new THREE.Vector2(rOut, hw * 0.55),
    new THREE.Vector2(rOut, hw * 0.85),
    new THREE.Vector2(hubR, hw * 0.65),
    new THREE.Vector2(hubR, hw),
    new THREE.Vector2(rIn, hw),
    new THREE.Vector2(rIn, -hw),
  ];
  return [new THREE.LatheGeometry(pts, 36)];
}

/** Build structural U-channel beam */
function buildUChannelGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { width, height, depth, thickness, bevel } = part.params;
  const w = Math.max(16, width);
  const h = Math.max(12, height);
  const d = Math.max(20, depth);
  const t = Math.max(2, Math.min(w * 0.25, h * 0.3, thickness));

  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(w / 2, h);
  shape.lineTo(w / 2 - t, h);
  shape.lineTo(w / 2 - t, t);
  shape.lineTo(-w / 2 + t, t);
  shape.lineTo(-w / 2 + t, h);
  shape.lineTo(-w / 2, h);
  shape.closePath();

  const bev = Math.min(bevel, t * 0.18);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: bev > 0.05,
    bevelThickness: bev,
    bevelSize: bev * 0.5,
    bevelSegments: 1,
  });
  geo.translate(0, -h / 2, -d / 2);
  return [geo];
}

/** Build structural I-beam */
function buildIBeamGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { width, height, depth, thickness, bevel } = part.params;
  const w = Math.max(18, width);
  const h = Math.max(22, height);
  const d = Math.max(24, depth);
  const t = Math.max(2, Math.min(w * 0.28, h * 0.22, thickness));

  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2 + t);
  shape.lineTo(t / 2, -h / 2 + t);
  shape.lineTo(t / 2, h / 2 - t);
  shape.lineTo(w / 2, h / 2 - t);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2 - t);
  shape.lineTo(-t / 2, h / 2 - t);
  shape.lineTo(-t / 2, -h / 2 + t);
  shape.lineTo(-w / 2, -h / 2 + t);
  shape.closePath();

  const bev = Math.min(bevel, t * 0.18);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: bev > 0.05,
    bevelThickness: bev,
    bevelSize: bev * 0.5,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -d / 2);
  return [geo];
}

/** Build turned threaded lead-screw / rod via LatheGeometry */
function buildThreadedRodGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const { radius, height, pitch } = part.params;
  const rOut = Math.max(3, radius);
  const h = Math.max(20, height);
  const p = Math.max(2, Math.min(12, pitch));
  const rIn = Math.max(rOut * 0.72, rOut - p * 0.42);
  const count = Math.max(4, Math.min(36, Math.floor(h / p)));
  const half = (count * p) / 2;

  const pts: THREE.Vector2[] = [new THREE.Vector2(0, -half)];
  for (let i = 0; i < count; i += 1) {
    const y0 = -half + i * p;
    pts.push(new THREE.Vector2(rIn, y0));
    pts.push(new THREE.Vector2(rOut, y0 + p * 0.35));
    pts.push(new THREE.Vector2(rOut, y0 + p * 0.55));
    pts.push(new THREE.Vector2(rIn, y0 + p * 0.9));
  }
  pts.push(new THREE.Vector2(0, half));
  return [new THREE.LatheGeometry(pts, 24)];
}

export function buildBevelGearGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const teeth = Math.max(8, Math.min(48, Math.round(part.params.teeth)));
  const mod = Math.max(0.8, part.params.module);
  const rp = (teeth * mod) / 2;
  const rBottom = rp + mod * 0.9;
  const rTop = rBottom * 0.58;
  const h = Math.max(8, part.params.thickness);
  const bore = Math.max(0, Math.min(rTop * 0.65, part.params.innerRadius));

  const cone = new THREE.CylinderGeometry(rTop, rBottom, h, Math.max(24, teeth * 2));
  const geos: THREE.BufferGeometry[] = [cone];

  const toothLen = h * 0.92;
  const toothDepth = mod * 1.65;
  const toothThick = Math.max(1.2, (Math.PI * rp) / teeth * 0.44);
  const slopeAng = Math.atan2(rBottom - rTop, h);

  for (let i = 0; i < teeth; i += 1) {
    const a = (i / teeth) * Math.PI * 2;
    const midR = (rBottom + rTop) * 0.5;
    const tooth = new THREE.BoxGeometry(toothDepth, toothLen, toothThick);
    tooth.rotateZ(slopeAng);
    tooth.translate(midR, 0, 0);
    tooth.rotateY(a);
    geos.push(tooth);
  }

  if (bore > 1.5) {
    const hub = new THREE.CylinderGeometry(bore + 4, bore + 4, h * 0.35, 24);
    hub.translate(0, -h * 0.52, 0);
    geos.push(hub);
  }
  return geos;
}

function buildWormScrewGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const r = Math.max(5, part.params.radius);
  const h = Math.max(20, part.params.height);
  const pitch = Math.max(3, part.params.pitch);
  const coils = Math.max(2, Math.min(18, part.params.coils));
  const threadR = Math.max(1.2, pitch * 0.28);

  const core = new THREE.CylinderGeometry(r * 0.78, r * 0.78, h, 24);
  const pts: THREE.Vector3[] = [];
  const totalH = Math.min(h * 0.84, coils * pitch);
  const steps = Math.max(60, Math.round(coils * 24));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const ang = t * coils * Math.PI * 2;
    const y = -totalH / 2 + t * totalH;
    pts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const thread = new THREE.TubeGeometry(curve, steps, threadR, 10, false);

  const j1 = new THREE.CylinderGeometry(r * 0.52, r * 0.52, 12, 20);
  j1.translate(0, h / 2 + 6, 0);
  const j2 = new THREE.CylinderGeometry(r * 0.52, r * 0.52, 12, 20);
  j2.translate(0, -h / 2 - 6, 0);
  return [core, thread, j1, j2];
}

function buildHexStandoffGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const r = Math.max(4, part.params.radius);
  const inner = Math.max(0, Math.min(r * 0.65, part.params.innerRadius));
  const h = Math.max(8, part.params.height);
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  if (inner > 0.8) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: Math.min(0.6, part.params.bevel),
    bevelSize: Math.min(0.5, part.params.bevel * 0.8),
    bevelSegments: 2,
  });
  g.center();
  g.rotateX(Math.PI / 2);
  return [g];
}

function buildPipeTeeGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const outer = Math.max(8, part.params.radius);
  const h = Math.max(outer * 2.4, part.params.height);
  const branchL = h * 0.55;
  const flgR = outer * 1.48;
  const flgT = Math.max(4, part.params.thickness);

  const run = new THREE.CylinderGeometry(outer, outer, h, 28);
  const branch = new THREE.CylinderGeometry(outer, outer, branchL, 28);
  branch.rotateZ(Math.PI / 2);
  branch.translate(branchL / 2, 0, 0);

  const fTop = new THREE.CylinderGeometry(flgR, flgR, flgT, 28);
  fTop.translate(0, h / 2 - flgT / 2, 0);
  const fBot = new THREE.CylinderGeometry(flgR, flgR, flgT, 28);
  fBot.translate(0, -h / 2 + flgT / 2, 0);
  const fSide = new THREE.CylinderGeometry(flgR, flgR, flgT, 28);
  fSide.rotateZ(Math.PI / 2);
  fSide.translate(branchL - flgT / 2, 0, 0);

  return [run, branch, fTop, fBot, fSide];
}

function buildCouplingJawGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const r = Math.max(10, part.params.radius);
  const inner = Math.max(2, Math.min(r * 0.65, part.params.innerRadius));
  const h = Math.max(24, part.params.height);
  const hubH = h * 0.34;
  const jawH = h * 0.24;

  const makeHubShape = () => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, r, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
    sh.holes.push(hole);
    return sh;
  };

  const botHub = new THREE.ExtrudeGeometry(makeHubShape(), { depth: hubH, bevelEnabled: true, bevelThickness: 0.7, bevelSize: 0.7, bevelSegments: 2 });
  botHub.center();
  botHub.rotateX(Math.PI / 2);
  botHub.translate(0, -h / 2 + hubH / 2, 0);

  const topHub = new THREE.ExtrudeGeometry(makeHubShape(), { depth: hubH, bevelEnabled: true, bevelThickness: 0.7, bevelSize: 0.7, bevelSegments: 2 });
  topHub.center();
  topHub.rotateX(Math.PI / 2);
  topHub.translate(0, h / 2 - hubH / 2, 0);

  const geos: THREE.BufferGeometry[] = [botHub, topHub];

  // Spider elastomer insert rings & lugs
  const spider = new THREE.CylinderGeometry(r * 0.92, r * 0.92, jawH * 0.72, 20);
  geos.push(spider);

  for (let i = 0; i < 3; i += 1) {
    const aBot = (i / 3) * Math.PI * 2;
    const jawB = new THREE.BoxGeometry(r * 0.5, jawH, r * 0.42);
    jawB.translate(Math.cos(aBot) * r * 0.72, -jawH * 0.12, Math.sin(aBot) * r * 0.72);
    jawB.rotateY(0);
    geos.push(jawB);

    const aTop = aBot + Math.PI / 3;
    const jawT = new THREE.BoxGeometry(r * 0.5, jawH, r * 0.42);
    jawT.translate(Math.cos(aTop) * r * 0.72, jawH * 0.12, Math.sin(aTop) * r * 0.72);
    geos.push(jawT);
  }
  return geos;
}

function buildLinearRailGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const w = Math.max(12, part.params.width);
  const h = Math.max(10, part.params.height);
  const l = Math.max(40, part.params.depth);
  const nBolts = Math.max(2, Math.min(12, Math.round(part.params.boltCount)));
  const boltR = Math.max(1.8, Math.min(w * 0.2, part.params.innerRadius || 3));

  const main = new THREE.BoxGeometry(w, h * 0.72, l);
  main.translate(0, -h * 0.14, 0);
  const topLip = new THREE.BoxGeometry(w * 1.12, h * 0.28, l);
  topLip.translate(0, h * 0.36, 0);
  const grooveL = new THREE.BoxGeometry(w * 0.18, h * 0.22, l);
  grooveL.translate(-w * 0.46, h * 0.12, 0);
  const grooveR = new THREE.BoxGeometry(w * 0.18, h * 0.22, l);
  grooveR.translate(w * 0.46, h * 0.12, 0);

  const geos: THREE.BufferGeometry[] = [main, topLip, grooveL, grooveR];
  for (let i = 0; i < nBolts; i += 1) {
    const z = nBolts === 1 ? 0 : -l * 0.42 + (i / (nBolts - 1)) * (l * 0.84);
    const cb = new THREE.CylinderGeometry(boltR, boltR, h + 0.8, 16);
    cb.translate(0, 0, z);
    geos.push(cb);
  }
  return geos;
}

/** Parametric linear toothed rack matching spur_gear module */
function buildRackGearGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const m = Math.max(0.8, part.params.module || 2.5);
  const z = Math.max(6, Math.min(48, Math.round(part.params.teeth || 18)));
  const pitch = Math.PI * m;
  const length = z * pitch;
  const backH = Math.max(6, part.params.height || 18);
  const thick = Math.max(4, part.params.thickness || 14);
  const addendum = m * 1.0;
  const dedendum = m * 1.25;
  const toothH = addendum + dedendum;

  const shape = new THREE.Shape();
  shape.moveTo(-length / 2, -backH);
  shape.lineTo(length / 2, -backH);
  shape.lineTo(length / 2, 0);

  for (let i = z - 1; i >= 0; i -= 1) {
    const xBase = -length / 2 + i * pitch;
    const x1 = xBase + pitch * 0.16;
    const x2 = xBase + pitch * 0.34;
    const x3 = xBase + pitch * 0.66;
    const x4 = xBase + pitch * 0.84;
    shape.lineTo(x4, 0);
    shape.lineTo(x3, toothH);
    shape.lineTo(x2, toothH);
    shape.lineTo(x1, 0);
  }
  shape.lineTo(-length / 2, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: part.params.bevel > 0,
    bevelThickness: Math.min(part.params.bevel, 0.8),
    bevelSize: Math.min(part.params.bevel, 0.6),
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thick / 2);
  return [geo];
}

/** Pillow block bearing pedestal housing with flanged mounting ears & central bore */
function buildPillowBlockGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const w = Math.max(44, part.params.width || 84);
  const h = Math.max(28, part.params.height || 48);
  const d = Math.max(12, part.params.depth || 26);
  const baseT = Math.max(6, Math.min(h * 0.32, part.params.thickness || 10));
  const outerR = Math.max(12, Math.min(h * 0.56, part.params.radius || 22));
  const boreR = Math.max(4, Math.min(outerR - 4, part.params.innerRadius || 10));
  const cy = Math.max(baseT + boreR + 4, h - outerR);

  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(w / 2, baseT);
  shape.lineTo(outerR * 1.15, baseT);
  shape.lineTo(outerR, cy);
  shape.absarc(0, cy, outerR, 0, Math.PI, false);
  shape.lineTo(-outerR * 1.15, baseT);
  shape.lineTo(-w / 2, baseT);
  shape.closePath();

  const bore = new THREE.Path();
  bore.absarc(0, cy, boreR, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  const body = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: part.params.bevel > 0,
    bevelThickness: Math.min(part.params.bevel, 1.2),
    bevelSize: Math.min(part.params.bevel, 0.9),
    bevelSegments: 2,
    curveSegments: 28,
  });
  body.translate(0, 0, -d / 2);

  // Subtle bearing inner sleeve collar + mounting bolt bosses
  const collar = new THREE.CylinderGeometry(boreR + 2.8, boreR + 2.8, d + 4, 24, 1, true);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, cy, 0);
  const boltBossL = new THREE.CylinderGeometry(4.2, 4.2, baseT + 1.2, 12);
  boltBossL.translate(-w * 0.37, baseT / 2, 0);
  const boltBossR = new THREE.CylinderGeometry(4.2, 4.2, baseT + 1.2, 12);
  boltBossR.translate(w * 0.37, baseT / 2, 0);

  return [body, collar, boltBossL, boltBossR];
}

/** Industrial valve handwheel with rim torus, hub, bore, and radial spokes */
function buildValveWheelGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const outerR = Math.max(18, part.params.radius || 42);
  const tubeR = Math.max(2.5, Math.min(outerR * 0.18, part.params.thickness || 6));
  const spokeCount = Math.max(3, Math.min(8, Math.round(part.params.boltCount || 5)));
  const hubR = Math.max(part.params.innerRadius + 4, outerR * 0.28);
  const hubH = Math.max(10, part.params.height || 18);

  const rim = new THREE.TorusGeometry(outerR - tubeR, tubeR, 16, 40);
  rim.rotateX(Math.PI / 2);

  const hubShape = new THREE.Shape();
  hubShape.absarc(0, 0, hubR, 0, Math.PI * 2, false);
  const innerHole = new THREE.Path();
  innerHole.absarc(0, 0, Math.max(2, Math.min(hubR - 2, part.params.innerRadius || 8)), 0, Math.PI * 2, true);
  hubShape.holes.push(innerHole);
  const hub = new THREE.ExtrudeGeometry(hubShape, {
    depth: hubH,
    bevelEnabled: true,
    bevelThickness: 0.9,
    bevelSize: 0.7,
    bevelSegments: 2,
    curveSegments: 24,
  });
  hub.rotateX(-Math.PI / 2);
  hub.translate(0, -hubH / 2, 0);

  const geos: THREE.BufferGeometry[] = [rim, hub];
  const spokeLen = outerR - tubeR - hubR * 0.65;
  for (let i = 0; i < spokeCount; i += 1) {
    const ang = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.CylinderGeometry(tubeR * 0.56, tubeR * 0.68, Math.max(6, spokeLen), 12);
    spoke.rotateZ(Math.PI / 2);
    spoke.translate(hubR * 0.65 + spokeLen / 2, 0, 0);
    spoke.rotateY(ang);
    geos.push(spoke);
  }
  return geos;
}

/** Parametric extruded finned heat sink */
function buildHeatSinkGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const w = Math.max(24, part.params.width || 96);
  const h = Math.max(12, part.params.height || 34);
  const d = Math.max(20, part.params.depth || 68);
  const baseT = Math.max(3, Math.min(h * 0.45, part.params.thickness || 6));
  const fins = Math.max(3, Math.min(28, Math.round(part.params.teeth || 11)));
  const finThick = Math.max(1.2, Math.min(w / (fins * 2.1), 3.6));
  const finH = Math.max(6, h - baseT);

  const base = new THREE.BoxGeometry(w, baseT, d);
  base.translate(0, baseT / 2, 0);
  const geos: THREE.BufferGeometry[] = [base];
  for (let i = 0; i < fins; i += 1) {
    const t = fins === 1 ? 0.5 : i / (fins - 1);
    const x = -w / 2 + finThick / 2 + t * (w - finThick);
    const fin = new THREE.BoxGeometry(finThick, finH, d);
    fin.translate(x, baseT + finH / 2, 0);
    geos.push(fin);
  }
  return geos;
}

/** Eccentric cam lobe with bore and boss */
function buildCamLobeGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const rBase = Math.max(10, part.params.radius || 24);
  const rPeak = rBase + Math.max(4, part.params.height || 18) * 0.58;
  const thick = Math.max(4, part.params.thickness || 14);
  const boreR = Math.max(2.5, Math.min(rBase - 3, part.params.innerRadius || 9));

  const shape = new THREE.Shape();
  const steps = 64;
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const lobe = Math.pow(Math.max(0, Math.cos(a)), 2.2) * (rPeak - rBase);
    const r = rBase + lobe;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, boreR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const body = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: part.params.bevel > 0,
    bevelThickness: Math.min(part.params.bevel, 1.0),
    bevelSize: Math.min(part.params.bevel, 0.8),
    bevelSegments: 2,
  });
  body.translate(0, 0, -thick / 2);

  const hub = new THREE.CylinderGeometry(boreR + 4.5, boreR + 4.5, thick + 6, 24);
  hub.rotateX(Math.PI / 2);
  return [body, hub];
}

/** Socket head cap screw (Parafuso Allen) with recessed hex head */
function buildHexSocketCapGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const shankR = Math.max(2, part.params.radius || 6);
  const shankH = Math.max(10, part.params.height || 36);
  const headR = shankR * 1.55;
  const headH = Math.max(4, part.params.thickness || 10);
  const sockR = shankR * 0.72;

  const headShape = new THREE.Shape();
  headShape.absarc(0, 0, headR, 0, Math.PI * 2, false);
  const hexHole = new THREE.Path();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * sockR;
    const y = Math.sin(a) * sockR;
    if (i === 0) hexHole.moveTo(x, y);
    else hexHole.lineTo(x, y);
  }
  hexHole.closePath();
  headShape.holes.push(hexHole);

  const headOuter = new THREE.ExtrudeGeometry(headShape, {
    depth: headH,
    bevelEnabled: true,
    bevelThickness: 0.7,
    bevelSize: 0.5,
    bevelSegments: 2,
    curveSegments: 24,
  });
  headOuter.rotateX(-Math.PI / 2);
  headOuter.translate(0, shankH / 2, 0);

  const headFloor = new THREE.CylinderGeometry(headR * 0.96, headR * 0.96, headH * 0.45, 24);
  headFloor.translate(0, shankH / 2 + headH * 0.22, 0);

  const shank = new THREE.CylinderGeometry(shankR, shankR * 0.98, shankH, 24);
  return [headOuter, headFloor, shank];
}

function buildKeywayHubGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const outerR = Math.max(12, part.params.radius || 26);
  const innerR = Math.max(4, Math.min(outerR - 4, part.params.innerRadius || 11));
  const len = Math.max(10, part.params.height || 34);
  const keyW = Math.max(3, Math.min(innerR * 0.85, part.params.thickness || 6));
  const keyDepth = Math.max(2, keyW * 0.55);

  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);

  // Inner bore with DIN 6885 rectangular keyway notch at +Y
  const halfW = keyW / 2;
  const sinA = Math.min(0.95, halfW / innerR);
  const notchAngle = Math.asin(sinA);
  const startA = Math.PI / 2 + notchAngle;
  const endA = Math.PI * 2 + Math.PI / 2 - notchAngle;

  const bore = new THREE.Path();
  bore.absarc(0, 0, innerR, startA, endA, false);
  const notchTop = innerR + keyDepth;
  bore.lineTo(halfW, notchTop);
  bore.lineTo(-halfW, notchTop);
  bore.closePath();
  shape.holes.push(bore);

  const hubGeo = new THREE.ExtrudeGeometry(shape, {
    depth: len,
    bevelEnabled: true,
    bevelThickness: Math.min(1.4, part.params.bevel || 0.8),
    bevelSize: Math.min(1.2, part.params.bevel || 0.7),
    bevelSegments: 2,
    curveSegments: 40,
  });
  hubGeo.rotateX(-Math.PI / 2);
  hubGeo.translate(0, -len / 2, 0);

  // Optional radial set-screw boss collar at base
  const collarShape = new THREE.Shape();
  collarShape.absarc(0, 0, outerR * 1.24, 0, Math.PI * 2, false);
  collarShape.holes.push(bore);
  const collarGeo = new THREE.ExtrudeGeometry(collarShape, {
    depth: Math.max(5, len * 0.24),
    bevelEnabled: true,
    bevelThickness: 0.6,
    bevelSize: 0.5,
    bevelSegments: 2,
    curveSegments: 40,
  });
  collarGeo.rotateX(-Math.PI / 2);
  collarGeo.translate(0, -len / 2, 0);

  return [hubGeo, collarGeo];
}

function buildTSlotProfileGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const w = Math.max(20, part.params.width || 40);
  const h = w;
  const len = Math.max(40, part.params.depth || 160);
  const boreR = Math.max(2.5, Math.min(w * 0.14, part.params.innerRadius || 4.2));
  const half = w / 2;
  const slotOpen = w * 0.2;
  const slotLip = w * 0.1;
  const slotInnerW = w * 0.44;
  const slotDepth = w * 0.24;
  const cornerR = Math.min(3, w * 0.075);

  const shape = new THREE.Shape();
  // Walk perimeter CCW with 4 T-slot notches (bottom, right, top, left)
  const addNotchPts = (pts: [number, number][]) => {
    for (const [x, y] of pts) shape.lineTo(x, y);
  };

  shape.moveTo(-half + cornerR, -half);
  // Bottom T-slot
  addNotchPts([
    [-slotOpen / 2, -half],
    [-slotOpen / 2, -half + slotLip],
    [-slotInnerW / 2, -half + slotLip],
    [-slotInnerW / 2, -half + slotDepth],
    [slotInnerW / 2, -half + slotDepth],
    [slotInnerW / 2, -half + slotLip],
    [slotOpen / 2, -half + slotLip],
    [slotOpen / 2, -half],
    [half - cornerR, -half],
  ]);
  shape.quadraticCurveTo(half, -half, half, -half + cornerR);
  // Right T-slot
  addNotchPts([
    [half, -slotOpen / 2],
    [half - slotLip, -slotOpen / 2],
    [half - slotLip, -slotInnerW / 2],
    [half - slotDepth, -slotInnerW / 2],
    [half - slotDepth, slotInnerW / 2],
    [half - slotLip, slotInnerW / 2],
    [half - slotLip, slotOpen / 2],
    [half, slotOpen / 2],
    [half, half - cornerR],
  ]);
  shape.quadraticCurveTo(half, half, half - cornerR, half);
  // Top T-slot
  addNotchPts([
    [slotOpen / 2, half],
    [slotOpen / 2, half - slotLip],
    [slotInnerW / 2, half - slotLip],
    [slotInnerW / 2, half - slotDepth],
    [-slotInnerW / 2, half - slotDepth],
    [-slotInnerW / 2, half - slotLip],
    [-slotOpen / 2, half - slotLip],
    [-slotOpen / 2, half],
    [-half + cornerR, half],
  ]);
  shape.quadraticCurveTo(-half, half, -half, half - cornerR);
  // Left T-slot
  addNotchPts([
    [-half, slotOpen / 2],
    [-half + slotLip, slotOpen / 2],
    [-half + slotLip, slotInnerW / 2],
    [-half + slotDepth, slotInnerW / 2],
    [-half + slotDepth, -slotInnerW / 2],
    [-half + slotLip, -slotInnerW / 2],
    [-half + slotLip, -slotOpen / 2],
    [-half, -slotOpen / 2],
    [-half, -half + cornerR],
  ]);
  shape.quadraticCurveTo(-half, -half, -half + cornerR, -half);

  // Center core bore
  const bore = new THREE.Path();
  bore.absarc(0, 0, boreR, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: len,
    bevelEnabled: true,
    bevelThickness: Math.min(0.8, part.params.bevel || 0.5),
    bevelSize: Math.min(0.5, part.params.bevel || 0.4),
    bevelSegments: 1,
    curveSegments: 16,
  });
  geo.translate(0, 0, -len / 2);
  // Keep vertical alignment consistent with other extrusions
  void h;
  return [geo];
}

function buildTimingPulleyGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const teeth = Math.max(10, Math.min(80, Math.round(part.params.teeth || 24)));
  const mod = Math.max(1, part.params.module || 2);
  const faceW = Math.max(8, part.params.thickness || 18);
  const boreR = Math.max(3, part.params.innerRadius || 8);
  const rp = (teeth * mod) / 2;
  const rRoot = Math.max(boreR + 4, rp - mod * 0.65);
  const rOut = rp + mod * 0.5;
  const flangeR = rOut + 3.2;

  const shape = new THREE.Shape();
  const steps = teeth * 4;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const angle = t * Math.PI * 2;
    const phase = (i % 4);
    const r = phase === 1 || phase === 2 ? rOut : rRoot;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, boreR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const beltGeo = new THREE.ExtrudeGeometry(shape, {
    depth: faceW,
    bevelEnabled: true,
    bevelThickness: 0.4,
    bevelSize: 0.3,
    bevelSegments: 1,
    curveSegments: 16,
  });
  beltGeo.rotateX(-Math.PI / 2);
  beltGeo.translate(0, -faceW / 2, 0);

  const mkFlange = (yPos: number) => {
    const fs = new THREE.Shape();
    fs.absarc(0, 0, flangeR, 0, Math.PI * 2, false);
    const fh = new THREE.Path();
    fh.absarc(0, 0, boreR, 0, Math.PI * 2, true);
    fs.holes.push(fh);
    const fg = new THREE.ExtrudeGeometry(fs, { depth: 1.8, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.3, bevelSegments: 1, curveSegments: 36 });
    fg.rotateX(-Math.PI / 2);
    fg.translate(0, yPos, 0);
    return fg;
  };

  const hubShape = new THREE.Shape();
  hubShape.absarc(0, 0, Math.max(boreR + 5, rRoot * 0.56), 0, Math.PI * 2, false);
  hubShape.holes.push(hole);
  const hubGeo = new THREE.ExtrudeGeometry(hubShape, { depth: faceW * 0.48, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.4, bevelSegments: 1, curveSegments: 32 });
  hubGeo.rotateX(-Math.PI / 2);
  hubGeo.translate(0, -faceW / 2 - faceW * 0.48, 0);

  return [beltGeo, mkFlange(-faceW / 2 - 1.8), mkFlange(faceW / 2), hubGeo];
}

function buildORingSealGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const majorR = Math.max(6, part.params.radius || 24);
  const csDia = Math.max(1.2, Math.min(majorR * 0.6, part.params.thickness || 3.5));
  const segs = Math.max(24, Math.min(96, Math.round(part.params.segments || 48)));
  const geo = new THREE.TorusGeometry(majorR, csDia / 2, 20, segs);
  geo.rotateX(Math.PI / 2);
  return [geo];
}

function buildChainSprocketGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const teeth = Math.max(8, Math.min(60, Math.round(part.params.teeth || 18)));
  const mod = Math.max(1.2, part.params.module || 3);
  const faceW = Math.max(4, part.params.thickness || 8);
  const boreR = Math.max(4, part.params.innerRadius || 11);
  const holes = Math.max(0, Math.min(10, Math.round(part.params.boltCount || 6)));
  const rp = (teeth * mod) / 2;
  const rRoot = Math.max(boreR + 7, rp - mod * 0.72);
  const rTip = rp + mod * 0.65;

  const shape = new THREE.Shape();
  const segs = teeth * 10;
  for (let i = 0; i <= segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const wave = Math.sin((i / 10) * Math.PI * 2);
    // Sharp roller-chain tooth profile with wide circular gullets
    const r = wave > 0.35 ? rRoot + (rTip - rRoot) * Math.pow((wave - 0.35) / 0.65, 0.7) : rRoot;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }

  const bore = new THREE.Path();
  bore.absarc(0, 0, boreR, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  const lR = rRoot * 0.62;
  const holeR = Math.max(3, Math.min((rRoot - boreR) * 0.24, lR * 0.32));
  if (holes > 0 && rRoot - boreR > 16) {
    for (let i = 0; i < holes; i += 1) {
      const a = (i / holes) * Math.PI * 2;
      const p = new THREE.Path();
      p.absarc(Math.cos(a) * lR, Math.sin(a) * lR, holeR, 0, Math.PI * 2, true);
      shape.holes.push(p);
    }
  }

  const plateGeo = new THREE.ExtrudeGeometry(shape, {
    depth: faceW,
    bevelEnabled: true,
    bevelThickness: 0.6,
    bevelSize: 0.4,
    bevelSegments: 2,
    curveSegments: 24,
  });
  plateGeo.rotateX(-Math.PI / 2);
  plateGeo.translate(0, -faceW / 2, 0);

  const hubShape = new THREE.Shape();
  hubShape.absarc(0, 0, boreR + Math.max(5, (rRoot - boreR) * 0.28), 0, Math.PI * 2, false);
  hubShape.holes.push(bore);
  const hubGeo = new THREE.ExtrudeGeometry(hubShape, {
    depth: faceW * 2.1,
    bevelEnabled: true,
    bevelThickness: 0.7,
    bevelSize: 0.5,
    bevelSegments: 2,
    curveSegments: 32,
  });
  hubGeo.rotateX(-Math.PI / 2);
  hubGeo.translate(0, -faceW * 1.05, 0);

  return [plateGeo, hubGeo];
}

function buildHingeLeafGeometries(part: InventorPart): THREE.BufferGeometry[] {
  const leafW = Math.max(20, part.params.width || 48);
  const leafH = Math.max(28, part.params.height || 64);
  const leafT = Math.max(2.5, part.params.thickness || 5);
  const knuckleR = Math.max(5, part.params.radius || 8);
  const pinR = Math.max(2, Math.min(knuckleR - 2, part.params.innerRadius || 4));
  const holeCount = Math.max(2, Math.min(5, Math.round(part.params.boltCount || 3)));

  const plateShape = new THREE.Shape();
  plateShape.moveTo(0, -leafH / 2);
  plateShape.lineTo(leafW - 4, -leafH / 2);
  plateShape.quadraticCurveTo(leafW, -leafH / 2, leafW, -leafH / 2 + 4);
  plateShape.lineTo(leafW, leafH / 2 - 4);
  plateShape.quadraticCurveTo(leafW, leafH / 2, leafW - 4, leafH / 2);
  plateShape.lineTo(0, leafH / 2);
  plateShape.closePath();

  const holeR = Math.max(2.2, Math.min(5, leafW * 0.085));
  for (let i = 0; i < holeCount; i += 1) {
    const t = holeCount === 1 ? 0.5 : i / (holeCount - 1);
    const y = -leafH * 0.34 + t * leafH * 0.68;
    const x = leafW * (i % 2 === 0 ? 0.64 : 0.42);
    const hole = new THREE.Path();
    hole.absarc(x, y, holeR, 0, Math.PI * 2, true);
    plateShape.holes.push(hole);
  }

  const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: leafT,
    bevelEnabled: true,
    bevelThickness: 0.5,
    bevelSize: 0.4,
    bevelSegments: 2,
    curveSegments: 20,
  });
  plateGeo.translate(0, 0, -leafT / 2);

  const geos: THREE.BufferGeometry[] = [plateGeo];
  const knuckles = 3;
  const kLen = leafH / 5.2;
  const kShape = new THREE.Shape();
  kShape.absarc(0, 0, knuckleR, 0, Math.PI * 2, false);
  const kHole = new THREE.Path();
  kHole.absarc(0, 0, pinR, 0, Math.PI * 2, true);
  kShape.holes.push(kHole);

  for (let i = 0; i < knuckles; i += 1) {
    const kg = new THREE.ExtrudeGeometry(kShape, {
      depth: kLen,
      bevelEnabled: true,
      bevelThickness: 0.4,
      bevelSize: 0.3,
      bevelSegments: 1,
      curveSegments: 24,
    });
    kg.rotateX(-Math.PI / 2);
    const yCenter = (i - 1) * (leafH * 0.38);
    kg.translate(0, yCenter - kLen / 2, 0);
    geos.push(kg);
  }

  const pinGeo = new THREE.CylinderGeometry(pinR * 0.94, pinR * 0.94, leafH * 1.04, 20);
  geos.push(pinGeo);
  return geos;
}

interface BuildPartOptions {
  wireframe: boolean;
  xray: boolean;
  showEdges: boolean;
  selected: boolean;
  isLightViewport: boolean;
  clippingPlanes?: THREE.Plane[];
  overrideColor?: string;
}

export function buildInventorPartGroup(
  part: InventorPart,
  opts: BuildPartOptions
): THREE.Group {
  const mat = createPartStandardMaterial(part.materialId, opts.overrideColor || part.colorOverride, {
    wireframe: opts.wireframe,
    xray: opts.xray,
    selected: opts.selected,
    clippingPlanes: opts.clippingPlanes,
  });
  const edgeColor = opts.selected
    ? 0x38bdf8
    : opts.isLightViewport
    ? 0x1e293b
    : 0x0f172a;

  let group: THREE.Group;
  switch (part.kind) {
    case 'spur_gear':
      group = makeMeshedGroup(buildSpurGearGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'bevel_gear':
      group = makeMeshedGroup(buildBevelGearGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'worm_screw':
      group = makeMeshedGroup(buildWormScrewGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'flange':
      group = makeMeshedGroup(buildFlangeGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'bracket_l':
      group = makeMeshedGroup(buildBracketLGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'hex_bolt':
      group = makeMeshedGroup(buildHexBoltGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'hex_nut':
      group = makeMeshedGroup(buildHexNutGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'washer_flat':
      group = makeMeshedGroup(buildWasherGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'hex_standoff':
      group = makeMeshedGroup(buildHexStandoffGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'pulley_belt':
      group = makeMeshedGroup(buildPulleyBeltGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'linear_rail':
      group = makeMeshedGroup(buildLinearRailGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'u_channel':
      group = makeMeshedGroup(buildUChannelGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'i_beam':
      group = makeMeshedGroup(buildIBeamGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'threaded_rod':
      group = makeMeshedGroup(buildThreadedRodGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'bearing_ring': {
      const { geos, extra } = buildBearingGeometries(part);
      group = makeMeshedGroup(geos, mat, opts.showEdges && !opts.wireframe, edgeColor, part.id, extra);
      break;
    }
    case 'coupling_jaw':
      group = makeMeshedGroup(buildCouplingJawGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'spring_coil':
      group = makeMeshedGroup(buildSpringGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'pipe_elbow':
      group = makeMeshedGroup(buildPipeElbowGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'pipe_tee':
      group = makeMeshedGroup(buildPipeTeeGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'cylinder_shaft':
      group = makeMeshedGroup(buildShaftGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'cone_nozzle':
      group = makeMeshedGroup(buildConeNozzleGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'rack_gear':
      group = makeMeshedGroup(buildRackGearGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'pillow_block':
      group = makeMeshedGroup(buildPillowBlockGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'valve_wheel':
      group = makeMeshedGroup(buildValveWheelGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'heat_sink':
      group = makeMeshedGroup(buildHeatSinkGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'cam_lobe':
      group = makeMeshedGroup(buildCamLobeGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'hex_socket_cap':
      group = makeMeshedGroup(buildHexSocketCapGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'keyway_hub':
      group = makeMeshedGroup(buildKeywayHubGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 't_slot_profile':
      group = makeMeshedGroup(buildTSlotProfileGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'timing_pulley':
      group = makeMeshedGroup(buildTimingPulleyGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'o_ring_seal':
      group = makeMeshedGroup(buildORingSealGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'chain_sprocket':
      group = makeMeshedGroup(buildChainSprocketGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'hinge_leaf':
      group = makeMeshedGroup(buildHingeLeafGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
    case 'extrude_box':
    default:
      group = makeMeshedGroup(buildExtrudeBoxGeometries(part), mat, opts.showEdges && !opts.wireframe, edgeColor, part.id);
      break;
  }

  group.name = part.name;
  group.position.set(part.position[0], part.position[1], part.position[2]);
  group.rotation.set(
    THREE.MathUtils.degToRad(part.rotation[0]),
    THREE.MathUtils.degToRad(part.rotation[1]),
    THREE.MathUtils.degToRad(part.rotation[2])
  );
  return group;
}

/** Analytical volume estimate in cm³ (dimensions in mm -> 1 cm³ = 1000 mm³) */
export function computePartVolumeCm3(part: InventorPart): number {
  const { width, height, depth, radius, innerRadius, thickness, teeth, module: mod, boltCount, pitch, coils } =
    part.params;
  let mm3 = 0;
  switch (part.kind) {
    case 'extrude_box': {
      const holeArea = innerRadius > 1 ? Math.PI * innerRadius * innerRadius : 0;
      mm3 = Math.max(0, width * depth - holeArea) * height;
      break;
    }
    case 'cylinder_shaft':
      mm3 = Math.PI * radius * radius * height;
      break;
    case 'spur_gear': {
      const rp = (teeth * mod) / 2;
      mm3 = Math.PI * Math.max(0, rp * rp - innerRadius * innerRadius) * thickness;
      break;
    }
    case 'bevel_gear': {
      const rp = (teeth * mod) / 2;
      const rB = rp + mod * 0.9;
      const rT = rB * 0.58;
      mm3 = ((Math.PI * thickness) / 3) * (rB * rB + rB * rT + rT * rT) * 0.88;
      break;
    }
    case 'worm_screw': {
      mm3 = Math.PI * Math.pow(radius * 0.86, 2) * height + coils * 2 * Math.PI * radius * Math.pow(pitch * 0.25, 2) * Math.PI;
      break;
    }
    case 'flange': {
      const boltR = Math.max(2, Math.min((radius - innerRadius) * 0.22, 5.5));
      const area = Math.PI * (radius * radius - innerRadius * innerRadius - boltCount * boltR * boltR);
      mm3 = Math.max(100, area) * thickness;
      break;
    }
    case 'bracket_l':
      mm3 = (width * thickness + (height - thickness) * thickness) * depth + 0.5 * (width * 0.6) * (height * 0.6) * thickness * 0.6;
      break;
    case 'hex_bolt': {
      const headR = radius * 1.75;
      mm3 = (3 * Math.sqrt(3) / 2) * headR * headR * thickness + Math.PI * radius * radius * height;
      break;
    }
    case 'hex_nut':
      mm3 = Math.max(50, ((3 * Math.sqrt(3)) / 2) * radius * radius - Math.PI * innerRadius * innerRadius) * thickness;
      break;
    case 'washer_flat':
      mm3 = Math.PI * Math.max(5, radius * radius - innerRadius * innerRadius) * thickness;
      break;
    case 'hex_standoff':
      mm3 = Math.max(40, ((3 * Math.sqrt(3)) / 2) * radius * radius - Math.PI * innerRadius * innerRadius) * height;
      break;
    case 'pulley_belt':
      mm3 = Math.PI * Math.max(20, radius * radius - innerRadius * innerRadius) * thickness * 0.78;
      break;
    case 'linear_rail':
      mm3 = Math.max(100, width * height * depth * 0.86 - boltCount * Math.PI * innerRadius * innerRadius * height);
      break;
    case 'u_channel':
      mm3 = (width * thickness + 2 * Math.max(0, height - thickness) * thickness) * depth;
      break;
    case 'i_beam':
      mm3 = (2 * width * thickness + Math.max(0, height - 2 * thickness) * thickness) * depth;
      break;
    case 'threaded_rod':
      mm3 = Math.PI * Math.pow(radius * 0.88, 2) * height;
      break;
    case 'bearing_ring':
      mm3 = Math.PI * Math.max(10, radius * radius - innerRadius * innerRadius) * thickness * 0.72;
      break;
    case 'coupling_jaw':
      mm3 = Math.PI * Math.max(20, radius * radius - innerRadius * innerRadius) * height * 0.78;
      break;
    case 'spring_coil': {
      const wireLen = coils * Math.hypot(2 * Math.PI * radius, pitch);
      const wireR = thickness * 0.5;
      mm3 = Math.PI * wireR * wireR * wireLen;
      break;
    }
    case 'pipe_elbow': {
      const arcLen = 0.5 * Math.PI * radius;
      const rOut = innerRadius + thickness;
      mm3 = Math.PI * Math.max(10, rOut * rOut - innerRadius * innerRadius) * arcLen;
      break;
    }
    case 'pipe_tee': {
      const rOut = Math.max(8, radius);
      const rIn = Math.min(rOut - 1.5, innerRadius);
      mm3 = Math.PI * Math.max(10, rOut * rOut - rIn * rIn) * (height + height * 0.55);
      break;
    }
    case 'cone_nozzle': {
      const rMid = (radius + innerRadius) / 2;
      mm3 = 2 * Math.PI * rMid * thickness * height;
      break;
    }
    case 'rack_gear': {
      const pitch = Math.PI * Math.max(0.8, mod);
      const len = Math.max(6, teeth) * pitch;
      mm3 = len * (height + mod * 1.1) * thickness;
      break;
    }
    case 'pillow_block': {
      const baseT = Math.max(6, thickness);
      const bodyVol = width * baseT * depth + Math.PI * Math.max(10, radius * radius - innerRadius * innerRadius) * depth * 0.72;
      mm3 = Math.max(200, bodyVol);
      break;
    }
    case 'valve_wheel': {
      const rimVol = 2 * Math.PI * Math.max(10, radius - thickness) * Math.PI * thickness * thickness;
      const spokesVol = boltCount * Math.PI * Math.pow(thickness * 0.62, 2) * Math.max(8, radius * 0.65);
      const hubVol = Math.PI * Math.max(12, Math.pow(innerRadius + 5, 2) - innerRadius * innerRadius) * height;
      mm3 = rimVol + spokesVol + hubVol;
      break;
    }
    case 'heat_sink': {
      const baseT = Math.max(3, Math.min(height * 0.45, thickness));
      const fins = Math.max(3, Math.min(28, Math.round(teeth)));
      const finT = Math.max(1.2, Math.min(width / (fins * 2.1), 3.6));
      mm3 = width * baseT * depth + fins * finT * Math.max(4, height - baseT) * depth;
      break;
    }
    case 'cam_lobe': {
      const rEff = radius + height * 0.22;
      mm3 = Math.PI * Math.max(10, rEff * rEff - innerRadius * innerRadius) * thickness;
      break;
    }
    case 'hex_socket_cap': {
      const headR = radius * 1.55;
      mm3 = Math.PI * radius * radius * height + Math.PI * headR * headR * thickness * 0.85;
      break;
    }
    case 'keyway_hub': {
      const collarH = Math.max(5, height * 0.24);
      const collarR = radius * 1.24;
      const boreArea = Math.PI * innerRadius * innerRadius + thickness * thickness * 0.55;
      mm3 =
        Math.max(10, Math.PI * radius * radius - boreArea) * height +
        Math.max(10, Math.PI * collarR * collarR - Math.PI * radius * radius) * collarH;
      break;
    }
    case 't_slot_profile': {
      // Cross-section fill ratio of typical 4040 extrusion is ~46% of bounding square
      mm3 = Math.max(100, width * width * 0.46 - Math.PI * innerRadius * innerRadius) * depth;
      break;
    }
    case 'timing_pulley': {
      const rp = (teeth * mod) / 2;
      mm3 = Math.PI * Math.max(15, rp * rp - innerRadius * innerRadius) * thickness * 1.15;
      break;
    }
    case 'o_ring_seal': {
      const rCs = Math.max(0.6, thickness / 2);
      mm3 = 2 * Math.PI * Math.PI * Math.max(4, radius) * rCs * rCs;
      break;
    }
    case 'chain_sprocket': {
      const rp = (teeth * mod) / 2;
      mm3 = Math.PI * Math.max(20, rp * rp - innerRadius * innerRadius) * thickness * 0.88;
      break;
    }
    case 'hinge_leaf': {
      mm3 = width * height * thickness + 3 * Math.PI * Math.max(4, radius * radius - innerRadius * innerRadius) * (height / 5.2);
      break;
    }
  }
  return Math.max(0.05, mm3 / 1000);
}

/** Approximate external surface area in cm² (useful for painting, galvanizing, 3D printing) */
export function computePartSurfaceAreaCm2(part: InventorPart): number {
  const volCm3 = computePartVolumeCm3(part);
  // Equivalent surface area using compactness factor scaled by geometry aspect
  const equivSphereArea = 4.836 * Math.pow(volCm3, 2 / 3);
  const slimFactor =
    part.kind === 'heat_sink' || part.kind === 't_slot_profile'
      ? 3.8
      : part.kind === 'u_channel' ||
        part.kind === 'i_beam' ||
        part.kind === 'linear_rail' ||
        part.kind === 'spring_coil' ||
        part.kind === 'threaded_rod' ||
        part.kind === 'worm_screw' ||
        part.kind === 'rack_gear'
      ? 2.6
      : part.kind === 'spur_gear' ||
        part.kind === 'bevel_gear' ||
        part.kind === 'flange' ||
        part.kind === 'valve_wheel' ||
        part.kind === 'timing_pulley' ||
        part.kind === 'chain_sprocket'
      ? 1.9
      : part.kind === 'washer_flat' ||
        part.kind === 'bracket_l' ||
        part.kind === 'pillow_block' ||
        part.kind === 'keyway_hub' ||
        part.kind === 'hinge_leaf'
      ? 2.2
      : 1.45;
  return Math.max(0.2, equivSphereArea * slimFactor);
}

export function computePartMassKg(part: InventorPart): number {
  const mat = INVENTOR_MATERIALS[part.materialId] ?? INVENTOR_MATERIALS.steel_1020;
  const volCm3 = computePartVolumeCm3(part);
  return (volCm3 * mat.densityGCm3) / 1000;
}

export interface AssemblyMassProperties {
  totalMassKg: number;
  totalVolumeCm3: number;
  totalSurfaceCm2: number;
  totalCostBRL: number;
  centerOfMass: [number, number, number];
  /** Preliminary approximate inertia (kg·cm²) around X, Y, Z axes */
  inertiaXKgCm2: number;
  inertiaYKgCm2: number;
  inertiaZKgCm2: number;
  /** Preliminary 3D print estimate (PLA 25% infill + perimeters) */
  printFilamentGrams: number;
  printTimeHours: number;
}

export function computeAssemblyMassProperties(assembly: InventorAssembly): AssemblyMassProperties {
  const active = assembly.parts.filter((p) => !p.suppressed);
  let totalMass = 0;
  let totalVol = 0;
  let totalSurf = 0;
  let totalCost = 0;
  let wx = 0;
  let wy = 0;
  let wz = 0;
  let ix = 0;
  let iy = 0;
  let iz = 0;

  for (const p of active) {
    const mat = INVENTOR_MATERIALS[p.materialId] ?? INVENTOR_MATERIALS.steel_1020;
    const vol = computePartVolumeCm3(p);
    const surf = computePartSurfaceAreaCm2(p);
    const qty = Math.max(1, Math.round(p.qty || 1));
    const unitMass = (vol * mat.densityGCm3) / 1000;
    const m = unitMass * qty;
    totalMass += m;
    totalVol += vol * qty;
    totalSurf += surf * qty;
    totalCost += m * mat.costPerKgBRL;
    wx += m * p.position[0];
    wy += m * p.position[1];
    wz += m * p.position[2];
  }

  const cx = totalMass > 1e-9 ? wx / totalMass : 0;
  const cy = totalMass > 1e-9 ? wy / totalMass : 0;
  const cz = totalMass > 1e-9 ? wz / totalMass : 0;

  for (const p of active) {
    const m = computePartMassKg(p) * Math.max(1, Math.round(p.qty || 1));
    const dxCm = (p.position[0] - cx) / 10;
    const dyCm = (p.position[1] - cy) / 10;
    const dzCm = (p.position[2] - cz) / 10;
    ix += m * (dyCm * dyCm + dzCm * dzCm);
    iy += m * (dxCm * dxCm + dzCm * dzCm);
    iz += m * (dxCm * dxCm + dyCm * dyCm);
  }

  // PLA density ~1.24 g/cm³ at ~42% effective fill (walls + 25% infill)
  const printFilamentGrams = totalVol * 0.42 * 1.24;
  const printTimeHours = Math.max(0.25, printFilamentGrams / 14);

  return {
    totalMassKg: totalMass,
    totalVolumeCm3: totalVol,
    totalSurfaceCm2: totalSurf,
    totalCostBRL: totalCost,
    centerOfMass: [cx, cy, cz],
    inertiaXKgCm2: ix,
    inertiaYKgCm2: iy,
    inertiaZKgCm2: iz,
    printFilamentGrams,
    printTimeHours,
  };
}

/** Pairwise world-space bounding-box interference / collision check across active parts */
export function detectAssemblyInterferences(
  parts: InventorPart[],
  partGroups: Map<string, THREE.Group>,
  minOverlapMm = 1.2
): InventorInterferencePair[] {
  const boxes: Array<{ part: InventorPart; box: THREE.Box3 }> = [];
  for (const part of parts) {
    if (!part.visible || part.suppressed) continue;
    const grp = partGroups.get(part.id);
    if (!grp) continue;
    grp.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(grp);
    if (!box.isEmpty()) boxes.push({ part, box });
  }

  const hits: InventorInterferencePair[] = [];
  const inter = new THREE.Box3();
  const sz = new THREE.Vector3();

  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      if (boxes[i].box.intersectsBox(boxes[j].box)) {
        inter.copy(boxes[i].box).intersect(boxes[j].box);
        inter.getSize(sz);
        if (sz.x > minOverlapMm && sz.y > minOverlapMm && sz.z > minOverlapMm) {
          hits.push({
            partAId: boxes[i].part.id,
            partAName: boxes[i].part.name,
            partBId: boxes[j].part.id,
            partBName: boxes[j].part.name,
            overlapMm: [sz.x, sz.y, sz.z],
            overlapVolCm3: (sz.x * sz.y * sz.z) / 1000,
          });
        }
      }
    }
  }
  return hits.sort((a, b) => b.overlapVolCm3 - a.overlapVolCm3);
}

/** Generate circular array of cloned parts around Y axis centered at [cx, cz] */
export function buildCircularPatternParts(
  source: InventorPart,
  count: number,
  radiusMm: number,
  centerX = 0,
  centerZ = 0
): InventorPart[] {
  const n = Math.max(2, Math.min(24, Math.round(count)));
  const r = Math.max(5, radiusMm);
  const out: InventorPart[] = [];
  for (let i = 0; i < n; i += 1) {
    const ang = (i / n) * Math.PI * 2;
    const deg = (ang * 180) / Math.PI;
    out.push({
      ...source,
      id: `waz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-${i}`,
      partNumber: `${source.partNumber}-P${i + 1}`,
      name: `${source.name} #${i + 1}`,
      position: [
        Math.round((centerX + Math.cos(ang) * r) * 10) / 10,
        source.position[1],
        Math.round((centerZ + Math.sin(ang) * r) * 10) / 10,
      ],
      rotation: [source.rotation[0], Math.round((source.rotation[1] + deg) * 10) / 10, source.rotation[2]],
      params: { ...source.params },
    });
  }
  return out;
}

/** Generate linear array of cloned parts along a selected axis */
export function buildLinearPatternParts(
  source: InventorPart,
  count: number,
  spacingMm: number,
  axis: 'x' | 'y' | 'z'
): InventorPart[] {
  const n = Math.max(2, Math.min(20, Math.round(count)));
  const out: InventorPart[] = [];
  for (let i = 1; i < n; i += 1) {
    const pos: [number, number, number] = [...source.position];
    const idx = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    pos[idx] = Math.round((pos[idx] + spacingMm * i) * 10) / 10;
    out.push({
      ...source,
      id: `waz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-${i}`,
      partNumber: `${source.partNumber}-L${i}`,
      name: `${source.name} (${i + 1})`,
      position: pos,
      rotation: [...source.rotation],
      params: { ...source.params },
    });
  }
  return out;
}

/** Create a mirrored clone of a part across X, Y, or Z plane (origin = 0) */
export function mirrorPartAcrossAxis(source: InventorPart, axis: 'x' | 'y' | 'z'): InventorPart {
  const pos: [number, number, number] = [...source.position];
  const rot: [number, number, number] = [...source.rotation];
  if (axis === 'x') {
    pos[0] = Math.round(-pos[0] * 10) / 10;
    rot[1] = Math.round(-rot[1] * 10) / 10;
    rot[2] = Math.round(-rot[2] * 10) / 10;
  } else if (axis === 'y') {
    pos[1] = Math.round(-pos[1] * 10) / 10;
    rot[0] = Math.round(-rot[0] * 10) / 10;
    rot[2] = Math.round(-rot[2] * 10) / 10;
  } else {
    pos[2] = Math.round(-pos[2] * 10) / 10;
    rot[0] = Math.round(-rot[0] * 10) / 10;
    rot[1] = Math.round(-rot[1] * 10) / 10;
  }
  return {
    ...source,
    id: `waz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-m${axis}`,
    partNumber: `${source.partNumber}-M${axis.toUpperCase()}`,
    name: `${source.name} (Esp. ${axis.toUpperCase()})`,
    grounded: false,
    position: pos,
    rotation: rot,
    params: { ...source.params },
  };
}

export interface GearPairMetrics {
  pitchDiameter1Mm: number;
  pitchDiameter2Mm: number;
  outerDiameter1Mm: number;
  outerDiameter2Mm: number;
  circularPitchMm: number;
  centerDistanceMm: number;
  transmissionRatio: number;
  outputRpm: number;
  outputTorqueNm: number;
  pitchVelocityMs: number;
  powerKw: number;
}

/** Standard involute spur gear pair kinematics & preliminary power/torque sizing */
export function computeGearPairMetrics(
  z1: number,
  z2: number,
  moduleMm: number,
  inputRpm: number,
  inputTorqueNm: number,
  efficiency = 0.96
): GearPairMetrics {
  const safeZ1 = Math.max(6, Math.round(z1));
  const safeZ2 = Math.max(6, Math.round(z2));
  const safeMod = Math.max(0.5, moduleMm);
  const safeRpm = Math.max(0, inputRpm);
  const safeTorque = Math.max(0, inputTorqueNm);
  const eta = Math.max(0.5, Math.min(1, efficiency));

  const d1 = safeMod * safeZ1;
  const d2 = safeMod * safeZ2;
  const ratio = safeZ2 / safeZ1;
  const outputRpm = safeRpm / ratio;
  const outputTorqueNm = safeTorque * ratio * eta;
  const pitchVelocityMs = (Math.PI * (d1 / 1000) * safeRpm) / 60;
  const powerKw = (safeTorque * safeRpm) / 9549.3;

  return {
    pitchDiameter1Mm: d1,
    pitchDiameter2Mm: d2,
    outerDiameter1Mm: d1 + 2 * safeMod,
    outerDiameter2Mm: d2 + 2 * safeMod,
    circularPitchMm: Math.PI * safeMod,
    centerDistanceMm: (d1 + d2) / 2,
    transmissionRatio: ratio,
    outputRpm,
    outputTorqueNm,
    pitchVelocityMs,
    powerKw,
  };
}

export function buildAssemblyBomRows(assembly: InventorAssembly): InventorBomRow[] {
  const active = assembly.parts.filter((p) => !p.suppressed);
  const raw = active.map((p) => {
    const mat = INVENTOR_MATERIALS[p.materialId] ?? INVENTOR_MATERIALS.steel_1020;
    const volumeCm3 = computePartVolumeCm3(p);
    const surfaceAreaCm2 = computePartSurfaceAreaCm2(p);
    const unitMassKg = (volumeCm3 * mat.densityGCm3) / 1000;
    const qty = Math.max(1, Math.round(p.qty || 1));
    const totalMassKg = unitMassKg * qty;
    return {
      partId: p.id,
      partNumber: p.partNumber,
      name: p.name,
      kindLabel: INVENTOR_FEATURE_LABELS[p.kind],
      materialName: mat.shortName,
      qty,
      volumeCm3,
      surfaceAreaCm2: surfaceAreaCm2 * qty,
      unitMassKg,
      totalMassKg,
      costBRL: totalMassKg * mat.costPerKgBRL,
      massSharePct: 0,
    };
  });
  const totalMass = raw.reduce((s, r) => s + r.totalMassKg, 0);
  return raw.map((r) => ({
    ...r,
    massSharePct: totalMass > 1e-9 ? (r.totalMassKg / totalMass) * 100 : 0,
  }));
}

export function disposeThreeObject(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
      child.geometry?.dispose();
      const mat = child.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    }
  });
}
