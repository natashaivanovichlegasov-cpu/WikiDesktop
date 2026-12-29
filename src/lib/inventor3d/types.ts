export type InventorFeatureKind =
  | 'extrude_box'
  | 'cylinder_shaft'
  | 'spur_gear'
  | 'bevel_gear'
  | 'worm_screw'
  | 'flange'
  | 'bracket_l'
  | 'hex_bolt'
  | 'hex_nut'
  | 'washer_flat'
  | 'hex_standoff'
  | 'pipe_elbow'
  | 'pipe_tee'
  | 'bearing_ring'
  | 'coupling_jaw'
  | 'spring_coil'
  | 'cone_nozzle'
  | 'pulley_belt'
  | 'linear_rail'
  | 'u_channel'
  | 'i_beam'
  | 'threaded_rod'
  | 'rack_gear'
  | 'pillow_block'
  | 'valve_wheel'
  | 'heat_sink'
  | 'cam_lobe'
  | 'hex_socket_cap'
  | 'keyway_hub'
  | 't_slot_profile'
  | 'timing_pulley'
  | 'o_ring_seal'
  | 'chain_sprocket'
  | 'hinge_leaf';

export type InventorMaterialId =
  | 'steel_1020'
  | 'stainless_304'
  | 'aluminum_6061'
  | 'brass_c360'
  | 'bronze_sae660'
  | 'copper'
  | 'titanium_gr5'
  | 'cast_iron'
  | 'abs_polymer'
  | 'nylon_pa12'
  | 'pom_delrin'
  | 'ptfe_teflon'
  | 'rubber_nbr'
  | 'carbon_fiber';

export interface InventorMaterialDef {
  id: InventorMaterialId;
  name: string;
  shortName: string;
  color: string;
  metalness: number;
  roughness: number;
  /** Density in g/cm³ */
  densityGCm3: number;
  /** Tensile yield strength in MPa */
  yieldMPa: number;
  /** Thermal conductivity W/(m·K) */
  thermalWmk: number;
  /** Reference material cost in R$/kg for preliminary BOM estimation */
  costPerKgBRL: number;
  brushed?: boolean;
}

export interface InventorPartParams {
  width: number;       // mm
  height: number;      // mm
  depth: number;       // mm
  radius: number;      // mm (outer / nominal)
  innerRadius: number; // mm (bore / hole)
  thickness: number;   // mm
  teeth: number;       // gear teeth count
  module: number;      // gear module (mm)
  boltCount: number;   // flange hole count
  boltCircle: number;  // flange PCD radius (mm)
  pitch: number;       // spring / thread pitch (mm)
  coils: number;       // spring / worm active coils
  bevel: number;       // chamfer / fillet radius (mm)
  segments: number;    // curve resolution
}

export interface InventorPart {
  id: string;
  partNumber: string;
  name: string;
  kind: InventorFeatureKind;
  materialId: InventorMaterialId;
  visible: boolean;
  suppressed: boolean;
  /** Lock part so TransformControls gizmo cannot move it accidentally */
  grounded?: boolean;
  /** Position in mm */
  position: [number, number, number];
  /** Rotation in degrees (Euler XYZ) */
  rotation: [number, number, number];
  /** Override tint color (optional) */
  colorOverride?: string;
  qty: number;
  notes?: string;
  /** Optional animation rotation axis when assembly simulation is playing */
  spinAxis?: 'none' | 'x' | 'y' | 'z';
  spinSpeed?: number; // rad/s
  params: InventorPartParams;
}

export interface InventorMate {
  id: string;
  name: string;
  kind: 'coincident' | 'concentric' | 'parallel' | 'tangent' | 'lock';
  partAId: string;
  partBId: string;
}

export type InventorViewPreset =
  | 'iso'
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'top'
  | 'bottom';

export type InventorDisplayStyle =
  | 'shaded_edges'
  | 'shaded'
  | 'wireframe'
  | 'xray';

export type InventorSectionAxis = 'none' | 'x' | 'y' | 'z';

export type InventorLightingPreset = 'dark_cad' | 'studio_light' | 'blueprint';

export interface InventorAssembly {
  id: string;
  name: string;
  description: string;
  mode: 'assembly' | 'part';
  units: 'mm';
  version: string;
  createdAt: string;
  updatedAt: string;
  parts: InventorPart[];
  mates: InventorMate[];
}

export interface InventorBomRow {
  partId: string;
  partNumber: string;
  name: string;
  kindLabel: string;
  materialName: string;
  qty: number;
  volumeCm3: number;
  surfaceAreaCm2: number;
  unitMassKg: number;
  totalMassKg: number;
  costBRL: number;
  massSharePct: number;
}

export interface InventorInterferencePair {
  partAId: string;
  partAName: string;
  partBId: string;
  partBName: string;
  overlapMm: [number, number, number];
  overlapVolCm3: number;
}

export const INVENTOR_FEATURE_LABELS: Record<InventorFeatureKind, string> = {
  extrude_box: 'Bloco Extrudado',
  cylinder_shaft: 'Eixo Escalonado',
  spur_gear: 'Engrenagem Cilíndrica',
  bevel_gear: 'Engrenagem Cônica',
  worm_screw: 'Rosca Sem-Fim',
  flange: 'Flange com Furos',
  bracket_l: 'Suporte em L',
  hex_bolt: 'Parafuso Sextavado',
  hex_nut: 'Porca Sextavada',
  washer_flat: 'Arruela Lisa',
  hex_standoff: 'Espaçador Sextavado',
  pipe_elbow: 'Curva / Cotovelo 90°',
  pipe_tee: 'Conexão T (Tee)',
  bearing_ring: 'Rolamento de Esferas',
  coupling_jaw: 'Acoplamento de Garras',
  spring_coil: 'Mola Helicoidal',
  cone_nozzle: 'Bocal / Redutor Cônico',
  pulley_belt: 'Polia em V',
  linear_rail: 'Guia Linear CNC',
  u_channel: 'Viga / Perfil U',
  i_beam: 'Viga / Perfil I',
  threaded_rod: 'Barra Roscada / Fuso',
  rack_gear: 'Cremalheira Linear',
  pillow_block: 'Mancal de Pedestal',
  valve_wheel: 'Volante de Válvula',
  heat_sink: 'Dissipador Aletado',
  cam_lobe: 'Came / Excêntrico',
  hex_socket_cap: 'Parafuso Allen',
  keyway_hub: 'Cubo Chavetado (DIN 6885)',
  t_slot_profile: 'Perfil T-Slot 4040',
  timing_pulley: 'Polia Dentada GT2',
  o_ring_seal: 'Anel O-Ring (ISO 3601)',
  chain_sprocket: 'Coroa de Corrente ASA',
  hinge_leaf: 'Dobradiça Industrial',
};

export function makeInventorId(prefix = 'waz'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function defaultParamsForKind(kind: InventorFeatureKind): InventorPartParams {
  const base: InventorPartParams = {
    width: 60,
    height: 24,
    depth: 40,
    radius: 26,
    innerRadius: 10,
    thickness: 12,
    teeth: 18,
    module: 2.5,
    boltCount: 6,
    boltCircle: 30,
    pitch: 9,
    coils: 6,
    bevel: 1.5,
    segments: 32,
  };
  switch (kind) {
    case 'spur_gear':
      return { ...base, teeth: 20, module: 2.5, thickness: 14, innerRadius: 8, bevel: 0.8 };
    case 'bevel_gear':
      return { ...base, teeth: 16, module: 2.5, thickness: 16, innerRadius: 8, bevel: 1.0 };
    case 'worm_screw':
      return { ...base, radius: 12, height: 64, pitch: 8, coils: 6, innerRadius: 5, segments: 24 };
    case 'flange':
      return { ...base, radius: 42, innerRadius: 16, thickness: 10, boltCount: 6, boltCircle: 32, bevel: 1.2 };
    case 'bracket_l':
      return { ...base, width: 64, height: 52, depth: 36, thickness: 8, innerRadius: 6, bevel: 1.5 };
    case 'hex_bolt':
      return { ...base, radius: 6, height: 34, thickness: 7, bevel: 0.8 };
    case 'hex_nut':
      return { ...base, radius: 11, innerRadius: 6, thickness: 8, bevel: 0.8 };
    case 'washer_flat':
      return { ...base, radius: 14, innerRadius: 6.5, thickness: 2.5, bevel: 0.4 };
    case 'hex_standoff':
      return { ...base, radius: 8, innerRadius: 3.2, height: 32, bevel: 0.6 };
    case 'pipe_elbow':
      return { ...base, radius: 36, innerRadius: 12, thickness: 4, boltCount: 4, bevel: 1 };
    case 'pipe_tee':
      return { ...base, radius: 16, innerRadius: 11, height: 72, thickness: 4, bevel: 1 };
    case 'bearing_ring':
      return { ...base, radius: 24, innerRadius: 11, thickness: 12, boltCount: 9 };
    case 'coupling_jaw':
      return { ...base, radius: 20, innerRadius: 8, height: 42, bevel: 0.8 };
    case 'spring_coil':
      return { ...base, radius: 14, thickness: 2.4, pitch: 8, coils: 7, segments: 24 };
    case 'cone_nozzle':
      return { ...base, radius: 24, innerRadius: 9, height: 42, thickness: 3.5, bevel: 1 };
    case 'pulley_belt':
      return { ...base, radius: 34, innerRadius: 9, thickness: 18, bevel: 1 };
    case 'linear_rail':
      return { ...base, width: 22, height: 18, depth: 150, boltCount: 5, innerRadius: 3.2, bevel: 0.8 };
    case 'u_channel':
      return { ...base, width: 42, height: 28, depth: 120, thickness: 5, bevel: 0.8 };
    case 'i_beam':
      return { ...base, width: 46, height: 60, depth: 140, thickness: 6, bevel: 0.8 };
    case 'threaded_rod':
      return { ...base, radius: 8, height: 96, pitch: 4, bevel: 0.5 };
    case 'cylinder_shaft':
      return { ...base, radius: 12, innerRadius: 0, height: 74, bevel: 1.2 };
    case 'rack_gear':
      return { ...base, teeth: 18, module: 2.5, height: 18, thickness: 14, bevel: 0.6 };
    case 'pillow_block':
      return { ...base, width: 84, height: 48, depth: 26, radius: 22, innerRadius: 10, thickness: 10, bevel: 1.2 };
    case 'valve_wheel':
      return { ...base, radius: 42, innerRadius: 8, thickness: 6, boltCount: 5, height: 18, bevel: 0.8 };
    case 'heat_sink':
      return { ...base, width: 96, height: 34, depth: 68, thickness: 6, teeth: 11, bevel: 0.6 };
    case 'cam_lobe':
      return { ...base, radius: 24, innerRadius: 9, thickness: 14, height: 18, bevel: 1.0 };
    case 'hex_socket_cap':
      return { ...base, radius: 6, height: 36, thickness: 10, bevel: 0.6 };
    case 'keyway_hub':
      return { ...base, radius: 26, innerRadius: 11, height: 34, thickness: 6, bevel: 0.8 };
    case 't_slot_profile':
      return { ...base, width: 40, depth: 160, innerRadius: 4.2, thickness: 6, bevel: 0.6 };
    case 'timing_pulley':
      return { ...base, teeth: 24, module: 2, thickness: 18, innerRadius: 8, radius: 24, bevel: 0.6 };
    case 'o_ring_seal':
      return { ...base, radius: 24, thickness: 3.5, segments: 48 };
    case 'chain_sprocket':
      return { ...base, teeth: 18, module: 3, thickness: 8, innerRadius: 11, boltCount: 6, bevel: 0.6 };
    case 'hinge_leaf':
      return { ...base, width: 48, height: 64, thickness: 5, radius: 8, innerRadius: 4, boltCount: 3, bevel: 0.6 };
    case 'extrude_box':
    default:
      return { ...base, width: 70, height: 22, depth: 50, innerRadius: 12, bevel: 2 };
  }
}
