import type { StructuralBranchId, StructuralLoadCase, StructuralLoadSource } from './structuralLoads';
import type { VortexVector3 } from './vortexElements';

export const STRUCTURAL_MASS_MODEL_VERSION = 1 as const;
export const STRUCTURAL_PRELIMINARY_LOAD_MODEL_VERSION = 1 as const;

export type StructuralMassStatus = 'valid' | 'incomplete' | 'invalid' | 'stale';

export type StructuralMassSegment = {
  id: string;
  branchId: StructuralBranchId;
  memberId: string;
  role: string;
  materialId: string;
  spanStartM: number;
  spanEndM: number;
  lengthM: number;
  areaM2: number;
  densityKgM3: number;
  massKg: number;
  centroidM: VortexVector3;
};

export type StructuralMassBranch = {
  branchId: StructuralBranchId;
  massKg: number;
  centerOfMassM?: VortexVector3;
  sectionMassPerLengthKgM: Array<{ spanPositionM: number; massPerLengthKgM: number }>;
  memberMassKg: Record<string, number>;
};

export type StructuralMassResult = {
  modelVersion: typeof STRUCTURAL_MASS_MODEL_VERSION;
  id: string;
  status: StructuralMassStatus;
  designRevision: number;
  structuralRevision: number;
  materialRevision: number;
  integrationOrder: number;
  segments: StructuralMassSegment[];
  branches: Record<StructuralBranchId, StructuralMassBranch>;
  totalMassKg: number;
  centerOfMassM?: VortexVector3;
  materialMassKg: Record<string, number>;
  warnings: string[];
  limitations: string[];
  assumptions: string[];
};

export type StructuralLoadCaseKind =
  | 'aerodynamic'
  | 'self-weight'
  | 'aero-plus-self-weight'
  | 'inertial'
  | 'combined'
  | 'positive-load-factor'
  | 'negative-load-factor';

export type StructuralConcentratedMass = {
  id: string;
  massKg: number;
  positionM: VortexVector3;
  branchId: StructuralBranchId;
};

export type StructuralLoadCaseDefinition = {
  modelVersion: typeof STRUCTURAL_PRELIMINARY_LOAD_MODEL_VERSION;
  kind: StructuralLoadCaseKind;
  aerodynamicScale?: number;
  gravityVectorMps2?: VortexVector3;
  inertialAccelerationMps2?: VortexVector3;
  includeStructuralMass?: boolean;
  concentratedMasses?: StructuralConcentratedMass[];
  normalLoadFactor?: number;
};

export type StructuralLoadContribution = StructuralLoadSource & {
  sourceKind: 'aerodynamic' | 'structural-gravity' | 'structural-inertia' | 'concentrated-mass';
  massKg?: number;
  accelerationMps2?: VortexVector3;
};

export type IntegratedStructuralLoadCase = StructuralLoadCase & {
  caseKind: StructuralLoadCaseKind;
  preliminaryLoadModelVersion: typeof STRUCTURAL_PRELIMINARY_LOAD_MODEL_VERSION;
  aerodynamicScale: number;
  massResultId?: string;
  loadContributions: StructuralLoadContribution[];
};
