import React, { useMemo, useState } from 'react';
import {
  Blocks,
  Download,
  Filter,
  Grid3X3,
  Plus,
  Search,
  Sparkles,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  BUILTIN_CAD_BLOCKS,
  type CadLibraryBlock,
} from '../lib/cad/blockLibrary';
import { computeExtents, entityTypeLabelPt, formatArea, formatMeasure } from '../lib/cad/geometry';
import {
  type QuickSelectFilter,
  type StairOptions,
  type StructuralGridOptions,
  type TableOptions,
  computeTakeoffRows,
  exportTakeoffCsv,
  filterEntitiesByCriteria,
} from '../lib/cad/powerTools';
import { triggerDownload } from '../lib/cad/dxfExporter';
import {
  ACI_PALETTE,
  type CadDocument,
  type CadEntity,
  type CadLineType,
} from '../lib/cad/types';

function BlockMiniPreview({ entities }: { entities: CadEntity[] }) {
  const ext = useMemo(() => computeExtents(entities), [entities]);
  if (!ext) {
    return (
      <div className="h-14 w-full flex items-center justify-center text-[10px] text-slate-500">
        Vazio
      </div>
    );
  }
  const w = Math.max(ext.maxX - ext.minX, 0.4);
  const h = Math.max(ext.maxY - ext.minY, 0.4);
  const pad = Math.max(w, h) * 0.22;
  const vx = ext.minX - pad;
  const vy = -(ext.maxY + pad);
  const vw = w + pad * 2;
  const vh = h + pad * 2;
  const sw = Math.max(vw, vh) / 36;

  return (
    <svg
      viewBox={`${vx} ${vy} ${vw} ${vh}`}
      className="h-14 w-full"
      fill="none"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {entities.map((ent, idx) => {
        if (ent.type === 'LINE') {
          return (
            <line
              key={idx}
              x1={ent.start.x}
              y1={-ent.start.y}
              x2={ent.end.x}
              y2={-ent.end.y}
              strokeDasharray={ent.lineType === 'DASHED' || ent.lineType === 'CENTER' ? `${sw * 2.5} ${sw * 1.5}` : undefined}
            />
          );
        }
        if (ent.type === 'RECT') {
          return (
            <rect
              key={idx}
              x={Math.min(ent.x, ent.x + ent.width)}
              y={-Math.max(ent.y, ent.y + ent.height)}
              width={Math.abs(ent.width)}
              height={Math.abs(ent.height)}
            />
          );
        }
        if (ent.type === 'CIRCLE') {
          return (
            <circle
              key={idx}
              cx={ent.center.x}
              cy={-ent.center.y}
              r={Math.abs(ent.radius)}
              strokeDasharray={ent.lineType === 'DASHED' ? `${sw * 2} ${sw * 1.5}` : undefined}
            />
          );
        }
        if (ent.type === 'ARC') {
          const r = Math.abs(ent.radius);
          const sx = ent.center.x + Math.cos(ent.startAngle) * r;
          const sy = -(ent.center.y + Math.sin(ent.startAngle) * r);
          const ex = ent.center.x + Math.cos(ent.endAngle) * r;
          const ey = -(ent.center.y + Math.sin(ent.endAngle) * r);
          let sweep = ent.endAngle - ent.startAngle;
          while (sweep < 0) sweep += Math.PI * 2;
          const largeArc = sweep > Math.PI ? 1 : 0;
          return <path key={idx} d={`M ${sx} ${sy} A ${r} ${r} 0 ${largeArc} 0 ${ex} ${ey}`} />;
        }
        if (ent.type === 'ELLIPSE') {
          return (
            <ellipse
              key={idx}
              cx={ent.center.x}
              cy={-ent.center.y}
              rx={Math.abs(ent.radiusX)}
              ry={Math.abs(ent.radiusY)}
            />
          );
        }
        if (ent.type === 'POLYLINE' || ent.type === 'SPLINE' || ent.type === 'HATCH') {
          const pts = ent.points.map((p) => `${p.x},${-p.y}`).join(' ');
          return ent.type === 'HATCH' || ent.closed ? (
            <polygon key={idx} points={pts} />
          ) : (
            <polyline key={idx} points={pts} />
          );
        }
        if (ent.type === 'TEXT') {
          return (
            <text
              key={idx}
              x={ent.position.x}
              y={-ent.position.y}
              fontSize={Math.max(sw * 4, ent.height)}
              fill="currentColor"
              stroke="none"
              textAnchor="middle"
            >
              {ent.text}
            </text>
          );
        }
        return null;
      })}
    </svg>
  );
}

interface CadBlockLibraryModalProps {
  customBlocks: CadLibraryBlock[];
  hasSelection: boolean;
  defaultScale: number;
  defaultRotation: number;
  onSelectForInsert: (block: CadLibraryBlock, scale: number, rotationDeg: number) => void;
  onCreateFromSelection: (name: string) => void;
  onDeleteCustom: (blockId: string) => void;
  onClose: () => void;
}

export function CadBlockLibraryModal({
  customBlocks,
  hasSelection,
  defaultScale,
  defaultRotation,
  onSelectForInsert,
  onCreateFromSelection,
  onDeleteCustom,
  onClose,
}: CadBlockLibraryModalProps) {
  const [category, setCategory] = useState<string>('Todos');
  const [query, setQuery] = useState('');
  const [scale, setScale] = useState(defaultScale);
  const [rotation, setRotation] = useState(defaultRotation);
  const [newBlockName, setNewBlockName] = useState('');

  const allBlocks = useMemo(() => [...BUILTIN_CAD_BLOCKS, ...customBlocks], [customBlocks]);
  const categories = ['Todos', 'Arquitetura', 'Mobiliário', 'Elétrica', 'Mecânica', 'Personalizado'];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allBlocks.filter((b) => {
      if (category !== 'Todos' && b.category !== category) return false;
      if (q && !b.name.toLowerCase().includes(q) && !b.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allBlocks, category, query]);

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4">
      <div className="flex flex-col w-full max-w-3xl max-h-[88%] rounded-lg border border-white/15 bg-[#121822] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2 font-semibold text-xs">
            <Blocks className="h-4 w-4 text-sky-400" />
            <span>Biblioteca de Blocos CAD</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter & Insert Params */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-white/10 bg-black/20 text-[11px]">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="h-3.5 w-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar símbolo..."
              className="w-full pl-7 pr-2 py-1 rounded bg-black/35 border border-white/10 focus:outline-none focus:border-sky-400"
            />
          </div>
          <label className="flex items-center gap-1.5">
            <span className="text-slate-400">Escala:</span>
            <input
              type="number"
              min={0.1}
              max={20}
              step={0.1}
              value={scale}
              onChange={(e) => setScale(Math.max(0.1, Number(e.target.value) || 1))}
              className="w-16 px-1.5 py-1 rounded bg-black/35 border border-white/10 font-mono tabular-nums"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-slate-400">Rotação (°):</span>
            <select
              value={rotation}
              onChange={(e) => setRotation(Number(e.target.value))}
              className="px-1.5 py-1 rounded bg-[#0c121b] border border-white/10 font-mono"
            >
              <option value={0}>0°</option>
              <option value={90}>90°</option>
              <option value={180}>180°</option>
              <option value={270}>270°</option>
            </select>
          </label>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1 px-4 py-1.5 border-b border-white/10 overflow-x-auto text-[11px]">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1 rounded whitespace-nowrap shrink-0 transition-colors ${
                category === cat
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                  : 'text-slate-400 border border-transparent hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {filtered.map((blk) => (
            <div
              key={blk.id}
              className="group relative flex flex-col items-center rounded border border-white/10 bg-[#0c1118] hover:border-sky-400/60 hover:bg-sky-500/10 p-2.5 transition-colors cursor-pointer"
              onClick={() => onSelectForInsert(blk, scale, rotation)}
            >
              <div className="w-full text-sky-300">
                <BlockMiniPreview entities={blk.entities} />
              </div>
              <div className="mt-1.5 text-[11px] font-medium text-center leading-tight line-clamp-1">
                {blk.name}
              </div>
              <div className="text-[9.5px] font-mono text-slate-500">{blk.category}</div>
              {blk.isCustom && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteCustom(blk.id);
                  }}
                  className="absolute right-1.5 top-1.5 p-1 rounded bg-black/60 text-rose-400 opacity-0 group-hover:opacity-100 hover:bg-rose-500/20"
                  title="Excluir bloco personalizado"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="col-span-full py-10 text-center text-xs text-slate-400">
              Nenhum bloco encontrado neste filtro.
            </div>
          )}
        </div>

        {/* Create custom block from selection */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-t border-white/10 bg-black/25 text-xs">
          <input
            type="text"
            value={newBlockName}
            onChange={(e) => setNewBlockName(e.target.value)}
            placeholder={
              hasSelection ? 'Nome do novo bloco da seleção...' : 'Selecione entidades no desenho para criar bloco'
            }
            disabled={!hasSelection}
            className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded bg-black/35 border border-white/10 disabled:opacity-45 focus:outline-none focus:border-sky-400"
          />
          <button
            type="button"
            disabled={!hasSelection || !newBlockName.trim()}
            onClick={() => {
              onCreateFromSelection(newBlockName.trim());
              setNewBlockName('');
              setCategory('Personalizado');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 disabled:opacity-40 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Salvar seleção
          </button>
        </div>
      </div>
    </div>
  );
}

const TABLE_PRESETS: ReadonlyArray<{ label: string; title: string; cells: string[][] }> = [
  {
    label: 'Quadro de Áreas',
    title: 'QUADRO DE ÁREAS',
    cells: [
      ['AMBIENTE', 'ÁREA (m²)', 'PISO'],
      ['SALA / ESTAR', '24,50', 'PORCELANATO'],
      ['QUARTO 01', '12,80', 'LAMINADO'],
      ['COZINHA', '9,40', 'CERÂMICA'],
    ],
  },
  {
    label: 'Esquadrias',
    title: 'TABELA DE ESQUADRIAS',
    cells: [
      ['CÓD.', 'TIPO', 'L × H (m)'],
      ['P1', 'PORTA MAD.', '0,80 × 2,10'],
      ['J1', 'JANELA ALUM.', '1,20 × 1,20'],
      ['J2', 'MAXIM-AR', '0,60 × 0,60'],
    ],
  },
  {
    label: 'Lista de Materiais',
    title: 'LISTA DE MATERIAIS (BOM)',
    cells: [
      ['ITEM', 'DESCRIÇÃO', 'QTD.'],
      ['01', 'FLANGE ISO PN16', '02'],
      ['02', 'PARAFUSO M16', '08'],
      ['03', 'JUNTA VEDAÇÃO', '02'],
    ],
  },
];

interface CadTableModalProps {
  units: string;
  onConfirm: (opts: TableOptions) => void;
  onClose: () => void;
}

export function CadTableModal({ units, onConfirm, onClose }: CadTableModalProps) {
  const [title, setTitle] = useState(TABLE_PRESETS[0].title);
  const [cells, setCells] = useState<string[][]>(TABLE_PRESETS[0].cells.map((r) => [...r]));
  const [colWidth, setColWidth] = useState(units === 'm' ? 2.4 : 45);
  const [rowHeight, setRowHeight] = useState(units === 'm' ? 0.55 : 10);

  const setCell = (r: number, c: number, v: string) => {
    setCells((prev) => prev.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? v : cell)) : row)));
  };

  const addRow = () => {
    setCells((prev) => [...prev, new Array(prev[0]?.length ?? 3).fill('')]);
  };

  const removeLastRow = () => {
    setCells((prev) => (prev.length > 2 ? prev.slice(0, -1) : prev));
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4">
      <div className="flex flex-col w-full max-w-2xl max-h-[88%] rounded-lg border border-white/15 bg-[#121822] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2 font-semibold text-xs">
            <Table2 className="h-4 w-4 text-sky-400" />
            <span>Inserir Tabela Técnica</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] text-slate-400 mr-1">Modelos:</span>
            {TABLE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setTitle(p.title);
                  setCells(p.cells.map((r) => [...r]));
                }}
                className="px-2 py-1 rounded border border-white/10 bg-black/25 hover:bg-sky-500/20 hover:border-sky-400/40 text-[10.5px]"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="col-span-3 sm:col-span-1 space-y-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Título</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 focus:outline-none focus:border-sky-400"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Larg. coluna ({units})</span>
              <input
                type="number"
                min={0.5}
                step="any"
                value={colWidth}
                onChange={(e) => setColWidth(Math.max(0.5, Number(e.target.value) || 2))}
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Alt. linha ({units})</span>
              <input
                type="number"
                min={0.2}
                step="any"
                value={rowHeight}
                onChange={(e) => setRowHeight(Math.max(0.2, Number(e.target.value) || 0.5))}
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            {cells.map((row, r) => (
              <div key={r} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
                {row.map((val, c) => (
                  <input
                    key={c}
                    type="text"
                    value={val}
                    onChange={(e) => setCell(r, c, e.target.value)}
                    className={`px-2 py-1 rounded border text-[11px] font-mono focus:outline-none focus:border-sky-400 ${
                      r === 0
                        ? 'bg-sky-950/50 border-sky-400/30 font-semibold text-sky-200'
                        : 'bg-black/30 border-white/10'
                    }`}
                  />
                ))}
              </div>
            ))}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={addRow}
                className="px-2 py-1 rounded border border-white/10 hover:bg-white/10 text-[10.5px]"
              >
                + Linha
              </button>
              <button
                type="button"
                onClick={removeLastRow}
                className="px-2 py-1 rounded border border-white/10 hover:bg-white/10 text-[10.5px]"
              >
                − Última linha
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 px-4 py-2.5 border-t border-white/10">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded border border-white/10 hover:bg-white/5">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onConfirm({ title, colWidth, rowHeight, cells })}
            className="px-3 py-1.5 rounded bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400"
          >
            Posicionar no desenho
          </button>
        </div>
      </div>
    </div>
  );
}

interface CadTakeoffModalProps {
  doc: CadDocument;
  onPurge: () => void;
  onClose: () => void;
}

export function CadTakeoffModal({ doc, onPurge, onClose }: CadTakeoffModalProps) {
  const rows = useMemo(() => computeTakeoffRows(doc), [doc]);
  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          count: acc.count + r.count,
          length: acc.length + r.totalLength,
          area: acc.area + r.totalArea,
        }),
        { count: 0, length: 0, area: 0 }
      ),
    [rows]
  );

  const handleExportCsv = () => {
    const csv = exportTakeoffCsv(rows, doc.units);
    triggerDownload(csv, `${doc.name}_quantitativo.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4">
      <div className="flex flex-col w-full max-w-2xl max-h-[85%] rounded-lg border border-white/15 bg-[#121822] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2 font-semibold text-xs">
            <Table2 className="h-4 w-4 text-emerald-400" />
            <span>Quantitativo & Auditoria — {doc.name}</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-3">
          <table className="w-full text-left border-collapse text-[11px] font-mono">
            <thead>
              <tr className="border-b border-white/15 text-slate-400">
                <th className="py-1.5 px-2">Camada</th>
                <th className="py-1.5 px-2 text-right">Qtd.</th>
                <th className="py-1.5 px-2 text-right">Compr. total</th>
                <th className="py-1.5 px-2 text-right">Área total</th>
                <th className="py-1.5 px-2">Composição</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.layer} className="border-b border-white/5 hover:bg-white/5">
                  <td className="py-1.5 px-2 flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: r.color }} />
                    <span>{r.layer}</span>
                  </td>
                  <td className="py-1.5 px-2 text-right tabular-nums">{r.count}</td>
                  <td className="py-1.5 px-2 text-right tabular-nums">{formatMeasure(r.totalLength, doc.units)}</td>
                  <td className="py-1.5 px-2 text-right tabular-nums">
                    {r.totalArea > 1e-4 ? formatArea(r.totalArea, doc.units) : '—'}
                  </td>
                  <td className="py-1.5 px-2 text-slate-400 text-[10px] truncate max-w-[180px]">
                    {r.typesSummary}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-white/15 font-semibold text-sky-300">
                <td className="py-2 px-2">TOTAL</td>
                <td className="py-2 px-2 text-right tabular-nums">{totals.count}</td>
                <td className="py-2 px-2 text-right tabular-nums">{formatMeasure(totals.length, doc.units)}</td>
                <td className="py-2 px-2 text-right tabular-nums">{formatArea(totals.area, doc.units)}</td>
                <td className="py-2 px-2 text-slate-400 text-[10px]">{rows.length} camada(s)</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-white/10 bg-black/20">
          <button
            type="button"
            onClick={onPurge}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-amber-400/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-xs"
            title="Remove linhas nulas, duplicatas exatas e camadas vazias"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Purge / Auditar desenho
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 rounded border border-white/10 hover:bg-white/5 text-xs">
              Fechar
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar CSV
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CadFindReplaceModalProps {
  entities: CadEntity[];
  onFocusEntity: (entityId: string) => void;
  onReplaceAll: (findText: string, replaceText: string, matchCase: boolean) => void;
  onClose: () => void;
}

export function CadFindReplaceModal({
  entities,
  onFocusEntity,
  onReplaceAll,
  onClose,
}: CadFindReplaceModalProps) {
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);

  const textMatches = useMemo(() => {
    const q = findText.trim();
    const allTexts = entities.filter(
      (e): e is Extract<CadEntity, { type: 'TEXT' }> => e.type === 'TEXT'
    );
    if (!q) return allTexts.slice(0, 30);
    const needle = matchCase ? q : q.toLowerCase();
    return allTexts.filter((e) => (matchCase ? e.text : e.text.toLowerCase()).includes(needle));
  }, [entities, findText, matchCase]);

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4">
      <div className="flex flex-col w-full max-w-lg max-h-[82%] rounded-lg border border-white/15 bg-[#121822] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2 font-semibold text-xs">
            <Search className="h-4 w-4 text-sky-400" />
            <span>Buscar e Substituir Textos (FIND)</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5 text-xs border-b border-white/10">
          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">Buscar</span>
            <input
              type="text"
              autoFocus
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              placeholder="Ex.: SALA, Q1, R00..."
              className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 focus:outline-none focus:border-sky-400"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">Substituir por</span>
            <input
              type="text"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder="Novo texto..."
              className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 focus:outline-none focus:border-sky-400"
            />
          </label>
          <label className="flex items-center gap-2 cursor-pointer pt-0.5">
            <input
              type="checkbox"
              checked={matchCase}
              onChange={(e) => setMatchCase(e.target.checked)}
              className="accent-sky-500"
            />
            <span className="text-[11px] text-slate-300">Diferenciar maiúsculas/minúsculas</span>
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {textMatches.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onFocusEntity(item.id)}
              className="w-full text-left px-2.5 py-1.5 rounded hover:bg-sky-500/15 flex items-center justify-between gap-2 text-[11px]"
            >
              <span className="truncate font-mono">{item.text}</span>
              <span className="text-[9.5px] font-mono text-slate-500 shrink-0">{item.layer}</span>
            </button>
          ))}
          {textMatches.length === 0 && (
            <div className="py-6 text-center text-[11px] text-slate-500">
              Nenhum texto encontrado.
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-white/10 bg-black/20">
          <span className="text-[10.5px] font-mono text-slate-400 tabular-nums">
            {textMatches.length} ocorrência(s)
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 rounded border border-white/10 hover:bg-white/5 text-xs">
              Fechar
            </button>
            <button
              type="button"
              disabled={!findText.trim() || textMatches.length === 0}
              onClick={() => onReplaceAll(findText.trim(), replaceText, matchCase)}
              className="px-3 py-1.5 rounded bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 disabled:opacity-40 text-xs"
            >
              Substituir tudo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CadStairModalProps {
  units: string;
  onConfirm: (opts: StairOptions) => void;
  onClose: () => void;
}

export function CadStairModal({ units, onConfirm, onClose }: CadStairModalProps) {
  const [width, setWidth] = useState(units === 'm' ? 1.2 : 120);
  const [treadDepth, setTreadDepth] = useState(units === 'm' ? 0.28 : 28);
  const [steps, setSteps] = useState(12);
  const [showNumbers, setShowNumbers] = useState(true);

  const totalLen = width > 0 ? steps * treadDepth : 0;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-sm rounded-lg border border-white/15 bg-[#121822] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2 font-semibold text-xs">
            <Table2 className="h-4 w-4 text-sky-400" />
            <span>Gerador de Escada (STAIR)</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">Largura ({units})</span>
              <input
                type="number"
                min={0.4}
                step="any"
                value={width}
                onChange={(e) => setWidth(Math.max(0.4, Number(e.target.value) || 1))}
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">Piso ({units})</span>
              <input
                type="number"
                min={0.15}
                step="any"
                value={treadDepth}
                onChange={(e) => setTreadDepth(Math.max(0.15, Number(e.target.value) || 0.28))}
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">Degraus</span>
              <input
                type="number"
                min={2}
                max={40}
                value={steps}
                onChange={(e) => setSteps(Math.max(2, Math.min(40, Number(e.target.value) || 10)))}
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showNumbers}
              onChange={(e) => setShowNumbers(e.target.checked)}
              className="accent-sky-500"
            />
            <span className="text-[11px] text-slate-300">Numerar degraus automaticamente</span>
          </label>
          <div className="text-[10.5px] font-mono text-slate-400 tabular-nums pt-1 border-t border-white/10">
            Comprimento total estimado: {totalLen.toFixed(2)} {units}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 rounded border border-white/10 hover:bg-white/5">
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => onConfirm({ width, treadDepth, steps, showNumbers })}
              className="px-3 py-1.5 rounded bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400"
            >
              Posicionar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const ENTITY_TYPES_LIST: ReadonlyArray<CadEntity['type']> = [
  'LINE',
  'POLYLINE',
  'RECT',
  'CIRCLE',
  'ARC',
  'ELLIPSE',
  'SPLINE',
  'HATCH',
  'DIMENSION',
  'TEXT',
  'POINT',
];

interface CadQuickSelectModalProps {
  doc: CadDocument;
  visibleLayers: Set<string>;
  onApply: (matchedIds: string[], mode: 'replace' | 'add' | 'remove') => void;
  onClose: () => void;
}

export function CadQuickSelectModal({
  doc,
  visibleLayers,
  onApply,
  onClose,
}: CadQuickSelectModalProps) {
  const [type, setType] = useState<QuickSelectFilter['type']>('ALL');
  const [layer, setLayer] = useState<string>('ALL');
  const [color, setColor] = useState<string>('ALL');
  const [lineType, setLineType] = useState<QuickSelectFilter['lineType']>('ALL');
  const [minLenStr, setMinLenStr] = useState('');
  const [maxLenStr, setMaxLenStr] = useState('');
  const [onlyVisible, setOnlyVisible] = useState(true);
  const [mode, setMode] = useState<'replace' | 'add' | 'remove'>('replace');

  const matches = useMemo(() => {
    const minLength = minLenStr.trim() !== '' ? Number(minLenStr) : null;
    const maxLength = maxLenStr.trim() !== '' ? Number(maxLenStr) : null;
    return filterEntitiesByCriteria(
      doc.entities,
      { type, layer, color, lineType, minLength, maxLength },
      onlyVisible ? visibleLayers : undefined
    );
  }, [doc.entities, type, layer, color, lineType, minLenStr, maxLenStr, onlyVisible, visibleLayers]);

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-md rounded-lg border border-white/15 bg-[#121822] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2 font-semibold text-xs">
            <Filter className="h-4 w-4 text-sky-400" />
            <span>Seleção Rápida (QSELECT)</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Tipo de entidade</span>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as QuickSelectFilter['type'])}
                className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/10 font-mono text-[11px]"
              >
                <option value="ALL">Todos os tipos</option>
                {ENTITY_TYPES_LIST.map((t) => (
                  <option key={t} value={t}>
                    {entityTypeLabelPt(t)} ({t})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Camada</span>
              <select
                value={layer}
                onChange={(e) => setLayer(e.target.value)}
                className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/10 font-mono text-[11px]"
              >
                <option value="ALL">Todas as camadas</option>
                {doc.layers.map((l) => (
                  <option key={l.id} value={l.name}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Cor</span>
              <select
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/10 font-mono text-[11px]"
              >
                <option value="ALL">Qualquer cor</option>
                <option value="BYLAYER">BYLAYER</option>
                {ACI_PALETTE.slice(0, 12).map((c) => (
                  <option key={c.index} value={c.hex}>
                    {c.name} ({c.hex})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Tipo de linha</span>
              <select
                value={lineType}
                onChange={(e) => setLineType(e.target.value as CadLineType | 'ALL' | 'BYLAYER')}
                className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/10 font-mono text-[11px]"
              >
                <option value="ALL">Qualquer tipo</option>
                <option value="BYLAYER">BYLAYER</option>
                <option value="CONTINUOUS">CONTINUOUS</option>
                <option value="DASHED">DASHED</option>
                <option value="CENTER">CENTER</option>
                <option value="DOT">DOT</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                Compr. mín. ({doc.units})
              </span>
              <input
                type="number"
                step="any"
                value={minLenStr}
                onChange={(e) => setMinLenStr(e.target.value)}
                placeholder="Sem mínimo"
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums text-[11px]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                Compr. máx. ({doc.units})
              </span>
              <input
                type="number"
                step="any"
                value={maxLenStr}
                onChange={(e) => setMaxLenStr(e.target.value)}
                placeholder="Sem máximo"
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums text-[11px]"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-1">
            {(
              [
                { id: 'replace', label: 'Substituir' },
                { id: 'add', label: 'Adicionar' },
                { id: 'remove', label: 'Subtrair' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`py-1.5 rounded border text-[11px] font-medium transition-colors ${
                  mode === opt.id
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'border-white/10 text-slate-400 hover:bg-white/5'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyVisible}
              onChange={(e) => setOnlyVisible(e.target.checked)}
              className="accent-sky-500"
            />
            <span className="text-[11px] text-slate-300">Considerar apenas camadas visíveis</span>
          </label>
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-white/10 bg-black/20">
          <span className="text-[11px] font-mono text-sky-300 tabular-nums">
            {matches.length} correspondência(s)
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 rounded border border-white/10 hover:bg-white/5 text-xs">
              Fechar
            </button>
            <button
              type="button"
              disabled={matches.length === 0}
              onClick={() => onApply(matches.map((m) => m.id), mode)}
              className="px-3 py-1.5 rounded bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 disabled:opacity-40 text-xs"
            >
              Aplicar seleção
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CadStructuralGridModalProps {
  units: string;
  onConfirm: (opts: StructuralGridOptions) => void;
  onClose: () => void;
}

export function CadStructuralGridModal({
  units,
  onConfirm,
  onClose,
}: CadStructuralGridModalProps) {
  const isMeters = units === 'm';
  const [xInput, setXInput] = useState(isMeters ? '4, 4, 3.5, 4' : '400, 400, 350, 400');
  const [yInput, setYInput] = useState(isMeters ? '5, 4, 5' : '500, 400, 500');
  const [overhang, setOverhang] = useState(isMeters ? 1.2 : 120);
  const [bubbleRadius, setBubbleRadius] = useState(isMeters ? 0.35 : 35);
  const [xLabelStyle, setXLabelStyle] = useState<'letters' | 'numbers'>('letters');
  const [yLabelStyle, setYLabelStyle] = useState<'numbers' | 'letters'>('numbers');

  const parseSpacings = (raw: string) =>
    raw
      .split(/[\s,;]+/)
      .map((s) => Number(s.replace(',', '.')))
      .filter((v) => Number.isFinite(v) && v > 0);

  const xSpacings = useMemo(() => parseSpacings(xInput), [xInput]);
  const ySpacings = useMemo(() => parseSpacings(yInput), [yInput]);
  const totalX = xSpacings.reduce((a, b) => a + b, 0);
  const totalY = ySpacings.reduce((a, b) => a + b, 0);

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-md rounded-lg border border-white/15 bg-[#121822] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2 font-semibold text-xs">
            <Grid3X3 className="h-4 w-4 text-rose-400" />
            <span>Gerador de Eixos Estruturais (EIXOS)</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">
              Vãos em X separados por vírgula ({units})
            </span>
            <input
              type="text"
              value={xInput}
              onChange={(e) => setXInput(e.target.value)}
              placeholder="Ex.: 4, 4, 3.5"
              className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 font-mono text-[11px]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400 uppercase tracking-wider">
              Vãos em Y separados por vírgula ({units})
            </span>
            <input
              type="text"
              value={yInput}
              onChange={(e) => setYInput(e.target.value)}
              placeholder="Ex.: 5, 4, 5"
              className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 font-mono text-[11px]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">Prolongamento ({units})</span>
              <input
                type="number"
                step="any"
                min={0.2}
                value={overhang}
                onChange={(e) => setOverhang(Math.max(0.2, Number(e.target.value) || 1))}
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">Raio da bolha ({units})</span>
              <input
                type="number"
                step="any"
                min={0.1}
                value={bubbleRadius}
                onChange={(e) => setBubbleRadius(Math.max(0.1, Number(e.target.value) || 0.35))}
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">Rótulos X</span>
              <select
                value={xLabelStyle}
                onChange={(e) => setXLabelStyle(e.target.value as 'letters' | 'numbers')}
                className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/10 text-[11px]"
              >
                <option value="letters">Letras (A, B, C...)</option>
                <option value="numbers">Números (1, 2, 3...)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">Rótulos Y</span>
              <select
                value={yLabelStyle}
                onChange={(e) => setYLabelStyle(e.target.value as 'numbers' | 'letters')}
                className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/10 text-[11px]"
              >
                <option value="numbers">Números (1, 2, 3...)</option>
                <option value="letters">Letras (A, B, C...)</option>
              </select>
            </label>
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 tabular-nums pt-1 border-t border-white/10">
            {xSpacings.length + 1} eixos X ({totalX.toFixed(2)} {units}) · {ySpacings.length + 1} eixos Y ({totalY.toFixed(2)} {units})
          </div>
        </div>

        <div className="flex justify-end gap-2 px-4 py-2.5 border-t border-white/10 bg-black/20">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded border border-white/10 hover:bg-white/5 text-xs">
            Cancelar
          </button>
          <button
            type="button"
            disabled={xSpacings.length === 0 || ySpacings.length === 0}
            onClick={() =>
              onConfirm({ xSpacings, ySpacings, overhang, bubbleRadius, xLabelStyle, yLabelStyle })
            }
            className="px-3 py-1.5 rounded bg-rose-500 text-slate-950 font-semibold hover:bg-rose-400 disabled:opacity-40 text-xs"
          >
            Gerar na origem
          </button>
        </div>
      </div>
    </div>
  );
}
