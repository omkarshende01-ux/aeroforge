import type { ComponentDataSource, Vector3 } from './propulsion';

export const AIRCRAFT_MASS_VERSION = '1.0.0' as const;
/** Symmetric body-aligned tensor, kg m². xy/xz/yz are matrix entries, NOT positive products of inertia. */
export type MassTensor = { xx: number; yy: number; zz: number; xy: number; xz: number; yz: number };
export type MassProvenance = { classification: ComponentDataSource | 'manufacturer-supplied'; source: string; confidence: 'unknown' | 'preliminary' | 'specified'; limitations: string[] };
export type ComponentInertia =
  | { kind: 'point-mass' }
  | { kind: 'uniform-box'; dimensionsM: Vector3 }
  | { kind: 'uniform-sphere'; radiusM: number }
  | { kind: 'uniform-cylinder-x'; radiusM: number; lengthM: number }
  | { kind: 'supplied-tensor'; frame: 'body-aligned' | 'local-untransformed'; tensorKgM2: MassTensor };
export type MassGroup = { kind: 'group'; id: string; parentId?: string; name: string };
export type AircraftMassComponent = {
  kind: 'component'; id: string; parentId?: string; name: string;
  /** Physical ownership key; unique across imported ledgers and assemblies. */
  physicalId: string;
  category: 'empty' | 'operating' | 'payload' | 'fuel' | 'battery';
  massKg: number; positionM: Vector3; provenance: MassProvenance; inertia?: ComponentInertia;
  /** Fuel includes unusable mass; payload/operating minimum is normally zero. */
  loadingBoundsKg?: { minimum: number; maximum: number };
};
export type MassNode = MassGroup | AircraftMassComponent;
export type AircraftMassModel = { modelVersion: typeof AIRCRAFT_MASS_VERSION; revision: number; sourceDesignRevision: number; nodes: MassNode[]; assumptions: string[] };
export type AircraftLoadingCase = { id: string; name: string; componentMassKg: Record<string, number> };
export type AircraftCgLimits = { provenance: MassProvenance; points: Array<{ massKg: number; forwardXM: number; aftXM: number }> };
export type AircraftMassRequest = {
  model: AircraftMassModel; loadingCase: AircraftLoadingCase; authoritativeMassKg: number;
  closureToleranceKg: number; referencePositionM: Vector3; currentModelRevision: number;
  currentDesignRevision: number; cgLimits?: AircraftCgLimits;
};
export type AircraftMassResult = {
  modelVersion: typeof AIRCRAFT_MASS_VERSION; status: 'supported' | 'partial' | 'invalid' | 'unsupported' | 'stale';
  modelRevision: number; loadingCaseId: string; components: AircraftMassComponent[];
  totalMassKg?: number; emptyMassKg?: number; operatingMassKg?: number; takeoffMassKg?: number;
  centerOfGravityM?: Vector3; firstMomentKgM?: Vector3; massDifferenceKg?: number; closurePassed?: boolean;
  inertiaAtCgKgM2?: MassTensor; inertiaAtReferenceKgM2?: MassTensor;
  inertiaState: 'complete' | 'unavailable' | 'unsupported';
  groupMassKg: Record<string, number>;
  cgState: 'within-limits' | 'outside-limits' | 'unsupported-mass' | 'limits-unavailable';
  warnings: string[]; errors: string[]; limitations: string[];
};
export type AircraftCgEnvelopeResult = {
  status: 'supported' | 'partial' | 'invalid' | 'unsupported' | 'stale';
  cases: AircraftMassResult[]; forwardXM?: number; aftXM?: number;
  limitations: string[];
};
