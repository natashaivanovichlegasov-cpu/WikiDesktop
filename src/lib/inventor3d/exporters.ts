import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildAssemblyBomRows } from './geometryBuilder';
import { type InventorAssembly, type InventorInterferencePair } from './types';

function triggerDownload(content: Blob | string, filename: string, mimeType: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
    URL.revokeObjectURL(url);
  }, 3000);
}

/** Export Three.js assembly root as ASCII STL (compatible with PrusaSlicer, Cura, Bambu Studio) */
export function exportGroupToStl(root: THREE.Object3D, name: string): string {
  root.updateMatrixWorld(true);
  const lines: string[] = [`solid ${name.replace(/[^a-zA-Z0-9_-]/g, '_')}`];
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj.userData.isEdge) return;
    const geo = obj.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) return;
    const idx = geo.getIndex();
    const triCount = idx ? idx.count / 3 : pos.count / 3;

    for (let i = 0; i < triCount; i += 1) {
      const i0 = idx ? idx.getX(i * 3) : i * 3;
      const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
      const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;

      vA.fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);

      cb.subVectors(vC, vB);
      ab.subVectors(vA, vB);
      cb.cross(ab);
      if (cb.lengthSq() > 1e-12) cb.normalize();
      else cb.set(0, 0, 1);

      lines.push(`  facet normal ${cb.x.toFixed(6)} ${cb.y.toFixed(6)} ${cb.z.toFixed(6)}`);
      lines.push('    outer loop');
      lines.push(`      vertex ${vA.x.toFixed(4)} ${vA.y.toFixed(4)} ${vA.z.toFixed(4)}`);
      lines.push(`      vertex ${vB.x.toFixed(4)} ${vB.y.toFixed(4)} ${vB.z.toFixed(4)}`);
      lines.push(`      vertex ${vC.x.toFixed(4)} ${vC.y.toFixed(4)} ${vC.z.toFixed(4)}`);
      lines.push('    endloop');
      lines.push('  endfacet');
    }
  });

  lines.push(`endsolid ${name.replace(/[^a-zA-Z0-9_-]/g, '_')}`);
  return lines.join('\n');
}

/** Export Three.js assembly or single part as compact Binary STL (ideal for Cura/PrusaSlicer/Bambu Studio) */
export function exportGroupToStlBinary(root: THREE.Object3D): ArrayBuffer {
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  let totalTris = 0;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj.userData.isEdge) return;
    const pos = obj.geometry.getAttribute('position');
    if (!pos) return;
    const idx = obj.geometry.getIndex();
    const count = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    if (count > 0) {
      meshes.push(obj);
      totalTris += count;
    }
  });

  const buffer = new ArrayBuffer(84 + totalTris * 50);
  const view = new DataView(buffer);
  const headerText = 'CAD WAZ v5 Binary STL Export (units: mm)';
  for (let i = 0; i < Math.min(80, headerText.length); i += 1) {
    view.setUint8(i, headerText.charCodeAt(i));
  }
  view.setUint32(80, totalTris, true);

  let offset = 84;
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();

  for (const obj of meshes) {
    const geo = obj.geometry;
    const pos = geo.getAttribute('position');
    const idx = geo.getIndex();
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    for (let i = 0; i < triCount; i += 1) {
      const i0 = idx ? idx.getX(i * 3) : i * 3;
      const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
      const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;

      vA.fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);

      cb.subVectors(vC, vB);
      ab.subVectors(vA, vB);
      cb.cross(ab);
      if (cb.lengthSq() > 1e-12) cb.normalize();
      else cb.set(0, 0, 1);

      view.setFloat32(offset, cb.x, true); offset += 4;
      view.setFloat32(offset, cb.y, true); offset += 4;
      view.setFloat32(offset, cb.z, true); offset += 4;

      view.setFloat32(offset, vA.x, true); offset += 4;
      view.setFloat32(offset, vA.y, true); offset += 4;
      view.setFloat32(offset, vA.z, true); offset += 4;

      view.setFloat32(offset, vB.x, true); offset += 4;
      view.setFloat32(offset, vB.y, true); offset += 4;
      view.setFloat32(offset, vB.z, true); offset += 4;

      view.setFloat32(offset, vC.x, true); offset += 4;
      view.setFloat32(offset, vC.y, true); offset += 4;
      view.setFloat32(offset, vC.z, true); offset += 4;

      view.setUint16(offset, 0, true); offset += 2;
    }
  }
  return buffer;
}

/** Export Three.js assembly root as binary glTF 2.0 (.glb) for Blender/Fusion/Unity/Web viewers */
export function exportGroupToGlb(root: THREE.Object3D): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const cleanRoot = new THREE.Group();
    cleanRoot.name = root.name || 'CAD_WAZ_Assembly';
    root.updateMatrixWorld(true);

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj.userData.isEdge) return;
      const cloned = obj.clone();
      cloned.applyMatrix4(obj.matrixWorld);
      cleanRoot.add(cloned);
    });

    if (cleanRoot.children.length === 0) {
      reject(new Error('Nenhuma malha 3D visível para exportar.'));
      return;
    }

    const exporter = new GLTFExporter();
    exporter.parse(
      cleanRoot,
      (res) => {
        if (res instanceof ArrayBuffer) resolve(res);
        else resolve(new TextEncoder().encode(JSON.stringify(res)).buffer);
      },
      (err) => reject(err instanceof Error ? err : new Error('Falha ao gerar arquivo GLB.')),
      { binary: true, onlyVisible: true }
    );
  });
}

/** Export Three.js assembly root as Wavefront OBJ */
export function exportGroupToObj(root: THREE.Object3D, name: string): string {
  root.updateMatrixWorld(true);
  const lines: string[] = [`# CAD WAZ Export — ${name}`];
  let vertexOffset = 1;
  const v = new THREE.Vector3();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj.userData.isEdge) return;
    const geo = obj.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) return;
    lines.push(`o ${(obj.name || 'Part').replace(/\s+/g, '_')}`);
    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      lines.push(`v ${v.x.toFixed(4)} ${v.y.toFixed(4)} ${v.z.toFixed(4)}`);
    }
    const idx = geo.getIndex();
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let i = 0; i < triCount; i += 1) {
      const a = (idx ? idx.getX(i * 3) : i * 3) + vertexOffset;
      const b = (idx ? idx.getX(i * 3 + 1) : i * 3 + 1) + vertexOffset;
      const c = (idx ? idx.getX(i * 3 + 2) : i * 3 + 2) + vertexOffset;
      lines.push(`f ${a} ${b} ${c}`);
    }
    vertexOffset += pos.count;
  });

  return lines.join('\n');
}

export function exportBomCsv(assembly: InventorAssembly): string {
  const rows = buildAssemblyBomRows(assembly);
  const header = 'Codigo,Nome,Tipo,Material,Qtd,Volume_cm3,AreaSuperficie_cm2,MassaUnit_kg,MassaTotal_kg,Custo_BRL,Participacao_pct';
  const body = rows.map(
    (r) =>
      `"${r.partNumber}","${r.name.replace(/"/g, '""')}","${r.kindLabel}","${r.materialName}",${r.qty},${r.volumeCm3.toFixed(2)},${r.surfaceAreaCm2.toFixed(1)},${r.unitMassKg.toFixed(4)},${r.totalMassKg.toFixed(4)},${r.costBRL.toFixed(2)},${r.massSharePct.toFixed(1)}`
  );
  // Prepend UTF-8 BOM so Microsoft Excel renders Portuguese accents properly
  return '\uFEFF' + [header, ...body].join('\n');
}

/** Generate a printable self-contained HTML Engineering Specification Report */
export function exportEngineeringReportHtml(
  assembly: InventorAssembly,
  summary: {
    totalMassKg: number;
    totalVolumeCm3: number;
    totalSurfaceCm2: number;
    totalCostBRL: number;
    centerOfMass: [number, number, number];
    inertiaXKgCm2: number;
    inertiaYKgCm2: number;
    inertiaZKgCm2: number;
    printFilamentGrams: number;
    printTimeHours: number;
    envelopeMm: [number, number, number];
  },
  feaRows: ReadonlyArray<{
    name: string;
    material: string;
    stressMPa: number;
    yieldMPa: number;
    sf: number;
    status: string;
  }>,
  interferences: ReadonlyArray<InventorInterferencePair>,
  feaLoadN: number
): string {
  const bomRows = buildAssemblyBomRows(assembly);
  const dateStr = new Date().toLocaleString('pt-BR');
  const bomHtml = bomRows
    .map(
      (r) => `<tr>
        <td><code>${escapeXml(r.partNumber)}</code></td>
        <td>${escapeXml(r.name)}</td>
        <td>${escapeXml(r.kindLabel)}</td>
        <td>${escapeXml(r.materialName)}</td>
        <td style="text-align:right">${r.qty}</td>
        <td style="text-align:right">${r.volumeCm3.toFixed(1)}</td>
        <td style="text-align:right">${r.totalMassKg.toFixed(3)}</td>
        <td style="text-align:right">R$ ${r.costBRL.toFixed(2)}</td>
      </tr>`
    )
    .join('\n');

  const feaHtml = feaRows
    .map(
      (r) => `<tr>
        <td>${escapeXml(r.name)}</td>
        <td>${escapeXml(r.material)}</td>
        <td style="text-align:right">${r.stressMPa.toFixed(1)} MPa</td>
        <td style="text-align:right">${r.yieldMPa} MPa</td>
        <td style="text-align:right;font-weight:700;color:${
          r.status === 'ok' ? '#047857' : r.status === 'warn' ? '#b45309' : '#be123c'
        }">${r.sf >= 99 ? '99+' : r.sf.toFixed(2)}</td>
      </tr>`
    )
    .join('\n');

  const intHtml =
    interferences.length === 0
      ? '<p style="color:#047857">Nenhuma colisão de caixas envolventes detectada.</p>'
      : `<ul>${interferences
          .map(
            (h) =>
              `<li><strong>${escapeXml(h.partAName)} × ${escapeXml(h.partBName)}</strong> — Sobreposição: ${h.overlapMm
                .map((v) => v.toFixed(1))
                .join('×')} mm (${h.overlapVolCm3.toFixed(1)} cm³)</li>`
          )
          .join('')}</ul>`;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<title>Relatório de Engenharia — ${escapeXml(assembly.name)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 960px; margin: 28px auto; padding: 0 20px; color: #0f172a; line-height: 1.45; }
  header { border-bottom: 3px solid #d97706; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
  h1 { margin: 0; font-size: 22px; }
  h2 { font-size: 14px; text-transform: uppercase; letter-spacing: .06em; color: #334155; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 24px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; }
  .label { font-size: 11px; color: #64748b; text-transform: uppercase; }
  .val { font-family: monospace; font-size: 15px; font-weight: 700; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #0f172a; color: #fff; font-weight: 600; }
  tbody tr:nth-child(even) { background: #f8fafc; }
  @media print { body { margin: 0; } }
</style>
</head>
<body>
  <header>
    <div>
      <div style="font-size:11px;color:#b45309;font-weight:700">CAD WAZ v5 · RELATÓRIO TÉCNICO</div>
      <h1>${escapeXml(assembly.name)}</h1>
      <div style="font-size:12px;color:#475569">${escapeXml(assembly.description || 'Montagem paramétrica 3D')}</div>
    </div>
    <div style="text-align:right;font-size:11px;color:#64748b;font-family:monospace">
      <div>Gerado em: ${dateStr}</div>
      <div>Peças: ${assembly.parts.length} · Unidades: ${assembly.units}</div>
    </div>
  </header>

  <div class="grid">
    <div class="card"><div class="label">Massa Total</div><div class="val">${summary.totalMassKg.toFixed(3)} kg</div></div>
    <div class="card"><div class="label">Custo Estimado</div><div class="val" style="color:#047857">R$ ${summary.totalCostBRL.toFixed(2)}</div></div>
    <div class="card"><div class="label">Envelope (L×A×P)</div><div class="val">${summary.envelopeMm.map((v) => v.toFixed(0)).join('×')} mm</div></div>
    <div class="card"><div class="label">Impressão 3D (PLA)</div><div class="val">${summary.printFilamentGrams.toFixed(0)}g · ${summary.printTimeHours.toFixed(1)}h</div></div>
    <div class="card"><div class="label">Volume Total</div><div class="val">${summary.totalVolumeCm3.toFixed(1)} cm³</div></div>
    <div class="card"><div class="label">Área Superficial</div><div class="val">${summary.totalSurfaceCm2.toFixed(0)} cm²</div></div>
    <div class="card"><div class="label">Centro Grav. (mm)</div><div class="val">(${summary.centerOfMass.map((v) => v.toFixed(0)).join(', ')})</div></div>
    <div class="card"><div class="label">Inércia Ix/Iy/Iz</div><div class="val">${summary.inertiaXKgCm2.toFixed(0)}/${summary.inertiaYKgCm2.toFixed(0)}/${summary.inertiaZKgCm2.toFixed(0)}</div></div>
  </div>

  <h2>Lista de Materiais (BOM)</h2>
  <table>
    <thead><tr><th>Código</th><th>Nome</th><th>Geometria</th><th>Material</th><th>Qtd</th><th>Vol (cm³)</th><th>Massa (kg)</th><th>Custo</th></tr></thead>
    <tbody>${bomHtml}</tbody>
  </table>

  <h2>Análise Preliminar de Tensão (F = ${feaLoadN} N)</h2>
  <table>
    <thead><tr><th>Peça</th><th>Material</th><th>σ Estimada</th><th>σy Escoamento</th><th>Fator Seg. (SF)</th></tr></thead>
    <tbody>${feaHtml}</tbody>
  </table>
  <p style="font-size:11px;color:#64748b">Nota: estimativa analítica preliminar (σ = F / A). Não substitui simulação FEA certificada.</p>

  <h2>Detecção de Interferências (Box3)</h2>
  ${intHtml}
</body>
</html>`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Generate a technical 2D orthographic blueprint sheet (IDW / ABNT A3-ratio SVG) from real 3D part bounds */
export function exportBlueprintSvg(
  assembly: InventorAssembly,
  partGroups: Map<string, THREE.Group>,
  summary: { totalMassKg: number; totalCostBRL: number; totalSurfaceCm2: number; centerOfMass: [number, number, number] }
): string {
  const W = 1189;
  const H = 841;
  const active = assembly.parts.filter((p) => p.visible && !p.suppressed);
  const partBoxes: Array<{ part: InventorAssembly['parts'][number]; box: THREE.Box3 }> = [];
  const totalBox = new THREE.Box3();

  for (const part of active) {
    const grp = partGroups.get(part.id);
    if (!grp) continue;
    grp.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(grp);
    if (!b.isEmpty()) {
      partBoxes.push({ part, box: b });
      totalBox.union(b);
    }
  }

  if (totalBox.isEmpty()) {
    totalBox.set(new THREE.Vector3(-50, -50, -50), new THREE.Vector3(50, 50, 50));
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  totalBox.getSize(size);
  totalBox.getCenter(center);

  const maxSpan = Math.max(size.x, size.y, size.z, 20);
  const scale = Math.min(240 / Math.max(size.x, size.z, 20), 210 / Math.max(size.y, size.z, 20), 2.8);
  const scaleLabel = scale >= 1 ? `~${scale.toFixed(1)}:1` : `~1:${(1 / scale).toFixed(1)}`;

  const renderProj = (
    title: string,
    cx: number,
    cy: number,
    mapFn: (v: THREE.Vector3) => [number, number],
    dimW: number,
    dimH: number,
    labelW: string,
    labelH: string
  ) => {
    const halfW = (dimW * scale) / 2;
    const halfH = (dimH * scale) / 2;
    const rects = partBoxes
      .map(({ part, box }) => {
        const mn = mapFn(box.min);
        const mx = mapFn(box.max);
        const x0 = Math.min(mn[0], mx[0]);
        const y0 = Math.min(mn[1], mx[1]);
        const rw = Math.max(1.5, Math.abs(mx[0] - mn[0]));
        const rh = Math.max(1.5, Math.abs(mx[1] - mn[1]));
        const fill = part.kind.includes('gear') || part.kind === 'bearing_ring' ? '#e2e8f0' : '#f1f5f9';
        return `<rect x="${(cx + x0).toFixed(1)}" y="${(cy + y0).toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" fill="${fill}" stroke="#0f172a" stroke-width="1.2"/>`;
      })
      .join('\n    ');

    // Centerlines
    const cl = `
      <line x1="${(cx - halfW - 14).toFixed(1)}" y1="${cy}" x2="${(cx + halfW + 14).toFixed(1)}" y2="${cy}" stroke="#94a3b8" stroke-width="0.6" stroke-dasharray="8 3 2 3"/>
      <line x1="${cx}" y1="${(cy - halfH - 14).toFixed(1)}" x2="${cx}" y2="${(cy + halfH + 14).toFixed(1)}" stroke="#94a3b8" stroke-width="0.6" stroke-dasharray="8 3 2 3"/>`;

    // Dimension lines
    const dimY = cy + halfH + 22;
    const dimX = cx + halfW + 22;
    const dims = `
      <line x1="${(cx - halfW).toFixed(1)}" y1="${dimY}" x2="${(cx + halfW).toFixed(1)}" y2="${dimY}" stroke="#0284c7" stroke-width="0.9"/>
      <line x1="${(cx - halfW).toFixed(1)}" y1="${(cy + halfH + 4).toFixed(1)}" x2="${(cx - halfW).toFixed(1)}" y2="${dimY + 5}" stroke="#0284c7" stroke-width="0.7"/>
      <line x1="${(cx + halfW).toFixed(1)}" y1="${(cy + halfH + 4).toFixed(1)}" x2="${(cx + halfW).toFixed(1)}" y2="${dimY + 5}" stroke="#0284c7" stroke-width="0.7"/>
      <text x="${cx}" y="${dimY - 4}" text-anchor="middle" font-family="monospace" font-size="10" fill="#0369a1">${labelW}</text>
      <line x1="${dimX}" y1="${(cy - halfH).toFixed(1)}" x2="${dimX}" y2="${(cy + halfH).toFixed(1)}" stroke="#0284c7" stroke-width="0.9"/>
      <text x="${dimX + 6}" y="${cy + 3}" text-anchor="start" font-family="monospace" font-size="10" fill="#0369a1">${labelH}</text>`;

    return `
  <g>
    <text x="${cx}" y="${cy - halfH - 22}" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#0f172a" letter-spacing="1">${escapeXml(title)}</text>
    ${cl}
    ${rects}
    ${dims}
  </g>`;
  };

  // Isometric box projection
  const isoCx = 580;
  const isoCy = 570;
  const isoScale = Math.min(180 / maxSpan, 1.8);
  const isoPt = (x: number, y: number, z: number): [number, number] => {
    const dx = x - center.x;
    const dy = y - center.y;
    const dz = z - center.z;
    const px = isoCx + (dx - dz) * 0.866 * isoScale;
    const py = isoCy + ((dx + dz) * 0.5 - dy) * isoScale;
    return [px, py];
  };
  const isoBoxes = partBoxes
    .map(({ box }) => {
      const x0 = box.min.x, x1 = box.max.x;
      const y0 = box.min.y, y1 = box.max.y;
      const z0 = box.min.z, z1 = box.max.z;
      const p001 = isoPt(x0, y0, z1);
      const p101 = isoPt(x1, y0, z1);
      const p111 = isoPt(x1, y1, z1);
      const p011 = isoPt(x0, y1, z1);
      const p100 = isoPt(x1, y0, z0);
      const p110 = isoPt(x1, y1, z0);
      const p010 = isoPt(x0, y1, z0);
      const poly = (pts: [number, number][], fill: string) =>
        `<polygon points="${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}" fill="${fill}" stroke="#334155" stroke-width="0.9"/>`;
      return [
        poly([p011, p111, p110, p010], '#e2e8f0'),
        poly([p101, p100, p110, p111], '#cbd5e1'),
        poly([p001, p101, p111, p011], '#f8fafc'),
      ].join('');
    })
    .join('\n    ');

  const bomRows = buildAssemblyBomRows(assembly).slice(0, 14);
  const bomTableRows = bomRows
    .map((r, i) => {
      const y = 76 + i * 20;
      return `
      <line x1="775" y1="${y}" x2="1160" y2="${y}" stroke="#cbd5e1" stroke-width="0.6"/>
      <text x="781" y="${y - 5}" font-family="monospace" font-size="8.5" fill="#0f172a">${escapeXml(r.partNumber.slice(0, 10))}</text>
      <text x="845" y="${y - 5}" font-family="sans-serif" font-size="8.5" fill="#0f172a">${escapeXml(r.name.slice(0, 22))}</text>
      <text x="1005" y="${y - 5}" font-family="sans-serif" font-size="8" fill="#475569">${escapeXml(r.materialName.slice(0, 10))}</text>
      <text x="1072" y="${y - 5}" text-anchor="end" font-family="monospace" font-size="8.5" fill="#0f172a">${r.qty}</text>
      <text x="1115" y="${y - 5}" text-anchor="end" font-family="monospace" font-size="8.5" fill="#0f172a">${r.totalMassKg.toFixed(2)}</text>
      <text x="1156" y="${y - 5}" text-anchor="end" font-family="monospace" font-size="8.5" fill="#047857">${r.costBRL.toFixed(0)}</text>`;
    })
    .join('');

  const dateStr = new Date().toLocaleDateString('pt-BR');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="background:#ffffff">
  <!-- Sheet border ABNT A3 -->
  <rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
  <rect x="28" y="28" width="${W - 56}" height="${H - 56}" fill="none" stroke="#0f172a" stroke-width="0.9"/>

  <!-- Subtle drafting grid -->
  <g stroke="#f1f5f9" stroke-width="0.7">
    ${Array.from({ length: 18 }, (_, i) => `<line x1="${28 + (i + 1) * 60}" y1="28" x2="${28 + (i + 1) * 60}" y2="813"/>`).join('')}
    ${Array.from({ length: 13 }, (_, i) => `<line x1="28" y1="${28 + (i + 1) * 60}" x2="1161" y2="${28 + (i + 1) * 60}"/>`).join('')}
  </g>

  <!-- Orthographic Views -->
  ${renderProj(
    'VISTA FRONTAL (XY)',
    220,
    240,
    (v) => [(v.x - center.x) * scale, -(v.y - center.y) * scale],
    size.x,
    size.y,
    `L = ${size.x.toFixed(1)} mm`,
    `A = ${size.y.toFixed(1)} mm`
  )}
  ${renderProj(
    'VISTA SUPERIOR (XZ)',
    220,
    570,
    (v) => [(v.x - center.x) * scale, (v.z - center.z) * scale],
    size.x,
    size.z,
    `L = ${size.x.toFixed(1)} mm`,
    `P = ${size.z.toFixed(1)} mm`
  )}
  ${renderProj(
    'LATERAL DIREITA (ZY)',
    580,
    240,
    (v) => [-(v.z - center.z) * scale, -(v.y - center.y) * scale],
    size.z,
    size.y,
    `P = ${size.z.toFixed(1)} mm`,
    `A = ${size.y.toFixed(1)} mm`
  )}

  <!-- Isometric Projection -->
  <g>
    <text x="${isoCx}" y="445" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#0f172a" letter-spacing="1">PROJEÇÃO ISOMÉTRICA (ESQUEMÁTICA)</text>
    ${isoBoxes}
  </g>

  <!-- BOM Table -->
  <rect x="775" y="36" width="385" height="340" fill="#ffffff" stroke="#0f172a" stroke-width="1.2"/>
  <rect x="775" y="36" width="385" height="22" fill="#0f172a"/>
  <text x="781" y="51" font-family="sans-serif" font-size="9.5" font-weight="700" fill="#ffffff">LISTA DE MATERIAIS (BOM) — ${bomRows.length} ITENS</text>
  <rect x="775" y="58" width="385" height="18" fill="#e2e8f0"/>
  <text x="781" y="70" font-family="monospace" font-size="8" font-weight="700" fill="#0f172a">COD</text>
  <text x="845" y="70" font-family="sans-serif" font-size="8" font-weight="700" fill="#0f172a">DESCRIÇÃO</text>
  <text x="1005" y="70" font-family="sans-serif" font-size="8" font-weight="700" fill="#0f172a">MAT.</text>
  <text x="1072" y="70" text-anchor="end" font-family="monospace" font-size="8" font-weight="700" fill="#0f172a">QTD</text>
  <text x="1115" y="70" text-anchor="end" font-family="monospace" font-size="8" font-weight="700" fill="#0f172a">KG</text>
  <text x="1156" y="70" text-anchor="end" font-family="monospace" font-size="8" font-weight="700" fill="#0f172a">R$</text>
  ${bomTableRows}

  <!-- Title Block / Carimbo ABNT -->
  <rect x="775" y="670" width="385" height="140" fill="#f8fafc" stroke="#0f172a" stroke-width="1.5"/>
  <line x1="775" y1="712" x2="1160" y2="712" stroke="#0f172a" stroke-width="1"/>
  <line x1="775" y1="752" x2="1160" y2="752" stroke="#0f172a" stroke-width="1"/>
  <line x1="970" y1="712" x2="970" y2="810" stroke="#0f172a" stroke-width="1"/>
  <line x1="1065" y1="752" x2="1065" y2="810" stroke="#0f172a" stroke-width="1"/>

  <text x="786" y="690" font-family="sans-serif" font-size="9" font-weight="700" fill="#b45309">CAD WAZ · DESENHO TÉCNICO (IDW / ABNT)</text>
  <text x="786" y="705" font-family="sans-serif" font-size="13" font-weight="800" fill="#0f172a">${escapeXml(assembly.name.slice(0, 38))}</text>

  <text x="786" y="727" font-family="monospace" font-size="8" fill="#64748b">ENVELOPE (L×A×P)</text>
  <text x="786" y="743" font-family="monospace" font-size="11" font-weight="700" fill="#0f172a">${size.x.toFixed(1)}×${size.y.toFixed(1)}×${size.z.toFixed(1)} mm</text>

  <text x="981" y="727" font-family="monospace" font-size="8" fill="#64748b">MASSA / ÁREA SUP.</text>
  <text x="981" y="743" font-family="monospace" font-size="11" font-weight="700" fill="#0f172a">${summary.totalMassKg.toFixed(2)} kg · ${summary.totalSurfaceCm2.toFixed(0)} cm²</text>

  <text x="786" y="768" font-family="monospace" font-size="8" fill="#64748b">CENTRO DE GRAVIDADE (mm)</text>
  <text x="786" y="784" font-family="monospace" font-size="10" fill="#0f172a">(${summary.centerOfMass.map((v) => v.toFixed(0)).join(', ')})</text>
  <text x="786" y="801" font-family="monospace" font-size="8" fill="#64748b">DATA: ${dateStr} · UNID: mm</text>

  <text x="981" y="768" font-family="monospace" font-size="8" fill="#64748b">ESCALA</text>
  <text x="981" y="788" font-family="monospace" font-size="12" font-weight="700" fill="#0f172a">${scaleLabel}</text>

  <text x="1075" y="768" font-family="monospace" font-size="8" fill="#64748b">CUSTO EST.</text>
  <text x="1075" y="788" font-family="monospace" font-size="12" font-weight="700" fill="#047857">R$ ${summary.totalCostBRL.toFixed(0)}</text>
</svg>`;
}

export function downloadInventorFile(content: Blob | string, filename: string, mime: string): void {
  triggerDownload(content, filename, mime);
}
