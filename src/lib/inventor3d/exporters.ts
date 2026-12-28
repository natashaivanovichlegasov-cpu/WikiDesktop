import * as THREE from 'three';
import { buildAssemblyBomRows } from './geometryBuilder';
import { type InventorAssembly } from './types';

function triggerDownload(content: Blob | string, filename: string, mimeType: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      cb.cross(ab).normalize();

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
  return [header, ...body].join('\n');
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
