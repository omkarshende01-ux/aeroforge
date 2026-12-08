import type { AirfoilLibrary, DataProvenance } from './airfoilData';
import type { AerodynamicMesh } from './analysisGeometry';
import type { VlmOperatingConditions, VlmResult } from './vlmAnalysis';
import type { VortexVector3 } from './vortexElements';
import type { AircraftDesign } from './types';
import type { IsotropicStructuralMaterial, StructuralGeometryModel } from './structures';

export const STRUCTURAL_LOAD_CASE_MODEL_VERSION = 1 as const;

export type StructuralLoadSelection = 'inviscid-only' | 'inviscid-plus-profile-drag';
export type StructuralLoadCaseStatus = 'valid' | 'partial' | 'invalid' | 'stale';
export type StructuralBranchId = 'port' | 'starboard';
export type StructuralSourceLoadKind = 'inviscid-physical-edge' | 'sectional-profile-drag' | 'structural-gravity' | 'structural-inertia' | 'concentrated-mass';

export type StructuralLoadSource = {
  id: string;
  kind: StructuralSourceLoadKind;
  branchId: StructuralBranchId;
  sourcePositionM: VortexVector3;
  sourceReferencePointM: VortexVector3;
  forceN: VortexVector3;
  momentNmAboutReference: VortexVector3;
  branchSpanCoordinateM: number;
  allocationFraction: number;
  edgeId?: string;
  stripId?: string;
  polarDatasetIds: string[];
  provenance: DataProvenance[];
};

export type StructuralFrame = {
  chordAxisGlobal: VortexVector3;
  geometricSpanAxisGlobal: VortexVector3;
  branchSpanAxisGlobal: VortexVector3;
  normalAxisGlobal: VortexVector3;
  handedness: 'right-handed-geometric-frame';
};

export type StructuralStationLoad = {
  branchId: StructuralBranchId;
  stationId: string;
  spanPositionM: number;
  applicationPositionM: VortexVector3;
  frame: StructuralFrame;
  forceN: VortexVector3;
  equivalentCoupleNm: VortexVector3;
  momentNmAboutReference: VortexVector3;
  localForceN: { chordwise: number; spanwise: number; normal: number };
  localMomentNm: { chordwise: number; spanwise: number; normal: number };
  sourceContributionCount: number;
};

export type StructuralIntervalLoad = {
  branchId: StructuralBranchId;
  intervalId: string;
  spanStartM: number;
  spanEndM: number;
  forceN: VortexVector3;
  equivalentCoupleNm: VortexVector3;
  momentNmAboutReference: VortexVector3;
  forceDensityNPerM: VortexVector3;
  coupleDensityNmPerM: VortexVector3;
  sourceContributionCount: number;
};

export type StructuralBranchLoad = {
  branchId: StructuralBranchId;
  structuralModelId: string;
  stationLoads: StructuralStationLoad[];
  intervalLoads: StructuralIntervalLoad[];
  sourceLoads: StructuralLoadSource[];
};

export type StructuralWrenchTotals = {
  forceN: VortexVector3;
  momentNmAboutReference: VortexVector3;
};

export type StructuralConservationDiagnostics = {
  source: StructuralWrenchTotals;
  target: StructuralWrenchTotals;
  residualForceN: VortexVector3;
  residualMomentNm: VortexVector3;
  forceResidualNormN: number;
  momentResidualNormNm: number;
  forceScaleN: number;
  momentScaleNm: number;
  normalizedForceResidual: number;
  normalizedMomentResidual: number;
  sourceContributionCount: number;
  transferredContributionCount: number;
  unmappedContributionCount: number;
  rejectedContributionCount: number;
  unsupportedCoverage: boolean;
  mappingValid: boolean;
  port: StructuralWrenchTotals;
  starboard: StructuralWrenchTotals;
};

export type StructuralLoadCase = {
  modelVersion: typeof STRUCTURAL_LOAD_CASE_MODEL_VERSION;
  loadCaseId: string;
  sourceResultId: string;
  loadSelection: StructuralLoadSelection;
  status: StructuralLoadCaseStatus;
  sourceGeometryRevision: number;
  sourceMeshRevision: number;
  structuralRevision: number;
  airfoilLibraryRevision?: number;
  conditions: VlmOperatingConditions;
  referencePointM: VortexVector3;
  sourceProvenance: { aerodynamicModel: string; aerodynamicModelVersion: number; profileDragProvenance: DataProvenance[] };
  branches: Record<StructuralBranchId, StructuralBranchLoad>;
  diagnostics: StructuralConservationDiagnostics;
  warnings: string[];
  limitations: string[];
  assumptions: string[];
  /** Optional M8.7 preliminary mass/load integration metadata. */
  caseKind?: string;
  preliminaryLoadModelVersion?: number;
  aerodynamicScale?: number;
  massResultId?: string;
  loadContributions?: Array<StructuralLoadSource & { sourceKind: string; massKg?: number; accelerationMps2?: VortexVector3 }>;
};

export type StructuralLoadTransferRequest = {
  loadCaseId: string;
  sourceResultId: string;
  aerodynamicResult: VlmResult;
  aerodynamicMesh: AerodynamicMesh;
  design: AircraftDesign;
  structuralModels: Record<StructuralBranchId, StructuralGeometryModel>;
  structuralMaterials: readonly IsotropicStructuralMaterial[];
  structuralRevision: number;
  loadSelection: StructuralLoadSelection;
  airfoilLibraryRevision?: number;
  airfoilLibrary?: AirfoilLibrary;
};
