import type { AnalysisMeshConfiguration, AnalysisSurfaceId } from './analysisGeometry';
import type { VortexVector3 } from './vortexElements';

export const VORTEX_LATTICE_MODEL_VERSION = 1 as const;
export const MAX_INFLUENCE_PANELS = 1024;

export type LatticeIssue = { code: string; message: string; panelId?: string; otherPanelId?: string };
export type LatticeValidation = { valid: boolean; errors: LatticeIssue[]; warnings: LatticeIssue[] };
export type EdgeUse = { panelId: string; sign: 1 | -1 };
export type LatticeEdge = {
  id: string;
  surfaceId: AnalysisSurfaceId;
  kind: 'bound' | 'connector' | 'wake';
  startM: VortexVector3;
  endM?: VortexVector3;
  direction?: VortexVector3;
  uses: EdgeUse[];
};
export type LatticePanel = {
  panelId: string;
  surfaceId: AnalysisSurfaceId;
  spanIndex: number;
  chordIndex: number;
  collocationPointM: VortexVector3;
  unitNormal: VortexVector3;
  trailingEdge: boolean;
  edgeUses: { edgeId: string; sign: 1 | -1 }[];
  neighbors: { chordBefore?: string; chordAfter?: string; spanBefore?: string; spanAfter?: string };
};
export type LatticeStrip = { id: string; surfaceId: AnalysisSurfaceId; spanIndex: number; panelIds: string[]; trailingPanelId: string };
export type VortexLattice = {
  modelVersion: typeof VORTEX_LATTICE_MODEL_VERSION;
  meshModelVersion: 1;
  designSchemaVersion: 3;
  designRevision: number;
  meshConfiguration: AnalysisMeshConfiguration;
  wake: { model: 'fixed-aircraft-x'; direction: readonly [1, 0, 0] };
  panels: LatticePanel[];
  strips: LatticeStrip[];
  edges: LatticeEdge[];
  validation: LatticeValidation;
};
export type InfluenceSystem = {
  modelVersion: typeof VORTEX_LATTICE_MODEL_VERSION;
  topology: VortexLattice;
  rowPanelIds: string[];
  columnPanelIds: string[];
  /** Row-major, A[row * panelCount + column], in 1/m. */
  coefficientsPerM?: Float64Array;
  boundaryVelocityMps?: Float64Array;
  freestreamVelocityMps: VortexVector3;
  units: { influence: '1/m'; circulation: 'm^2/s'; boundary: 'm/s' };
  validation: LatticeValidation;
};
