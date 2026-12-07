import type { AirfoilLibrary } from './airfoilData';
import type { StructuralFrame, StructuralLoadCase, StructuralBranchId } from './structuralLoads';
import type { AircraftDesign } from './types';
import type { IsotropicStructuralMaterial, StructuralGeometryModel } from './structures';
import type { StructuralSectionProperties } from '../engineering/structuralSections';
import type { VortexVector3 } from './vortexElements';

export const STRUCTURAL_BEAM_ANALYSIS_MODEL_VERSION = 1 as const;

export type StructuralBeamAnalysisStatus = 'valid' | 'warning' | 'invalid' | 'stale';
export type StructuralBeamBoundaryCondition = 'fixed-root-cantilever-port-starboard';

export type StructuralBeamFrame = {
  beamAxisGlobal: VortexVector3;
  normalAxisGlobal: VortexVector3;
  chordAxisGlobal: VortexVector3;
  handedness: 'right-handed';
};

export type StructuralBeamNodeResult = {
  id: string;
  branchId: StructuralBranchId;
  index: number;
  spanPositionM: number;
  referenceAxisPositionM: VortexVector3;
  elasticAxisPositionM: VortexVector3;
  frame: StructuralFrame;
  beamFrame: StructuralBeamFrame;
  section: StructuralSectionProperties;
  displacementGlobalM: VortexVector3;
  rotationGlobalRad: VortexVector3;
  localDisplacementM: { axial: number; normal: number; chordwise: number };
  localRotationRad: { torsion: number; aboutNormal: number; aboutChord: number };
  deformedReferenceAxisPositionM: VortexVector3;
};

export type StructuralBeamElementResult = {
  id: string;
  branchId: StructuralBranchId;
  startNodeId: string;
  endNodeId: string;
  lengthM: number;
  frame: StructuralBeamFrame;
  axialStiffnessEAN: number;
  bendingStiffnessAboutChordMNm2: number;
  bendingStiffnessAboutNormalMNm2: number;
  bendingProductStiffnessMNm2: number;
  torsionalStiffnessGJNm2: number;
  localStiffnessMatrix: number[];
  globalStiffnessMatrix: number[];
  stiffnessSymmetryError: number;
  positiveStrainEnergy: boolean;
  strainEnergyJ: number;
};

export type StructuralBeamEndResultant = {
  elementId: string;
  branchId: StructuralBranchId;
  end: 'start' | 'end';
  spanPositionM: number;
  positionM: VortexVector3;
  globalForceN: VortexVector3;
  globalMomentNm: VortexVector3;
  localForceN: VortexVector3;
  localMomentNm: VortexVector3;
  axialForceN: number;
  chordwiseShearN: number;
  normalShearN: number;
  bendingMomentAboutChordNm: number;
  bendingMomentAboutNormalNm: number;
  torsionalMomentNm: number;
  convention: 'element-end-resisting-resultant-on-node';
};

export type StructuralBeamWrench = {
  forceN: VortexVector3;
  momentNmAboutReference: VortexVector3;
};

export type StructuralBeamBranchResult = {
  branchId: StructuralBranchId;
  structuralModelId: string;
  boundaryCondition: StructuralBeamBoundaryCondition;
  nodes: StructuralBeamNodeResult[];
  elements: StructuralBeamElementResult[];
  endResultants: StructuralBeamEndResultant[];
  appliedWrench: StructuralBeamWrench;
  rootReaction: StructuralBeamWrench;
  tipDeflectionM: number;
  tipRotationRad: number;
  tipTwistRad: number;
  maximumDisplacementM: number;
  maximumDisplacementNodeId: string;
};

export type StructuralBeamEquilibriumDiagnostics = {
  appliedWrench: StructuralBeamWrench;
  rootReactionWrench: StructuralBeamWrench;
  forceResidualN: VortexVector3;
  momentResidualNm: VortexVector3;
  forceResidualNormN: number;
  momentResidualNormNm: number;
  forceScaleN: number;
  momentScaleNm: number;
  normalizedForceResidual: number;
  normalizedMomentResidual: number;
  freeDofResidualNorm: number;
  normalizedFreeDofResidual: number;
  interfaceEquilibriumResidualNorm: number;
  stiffnessSymmetryError: number;
  elasticStrainEnergyJ: number;
  externalWorkJ: number;
  energyResidualJ: number;
  energyConsistencyValid: boolean;
  nonnegativeEnergy: boolean;
  numericalSolutionValid: boolean;
};

export type StructuralBeamNumericalDiagnostics = {
  matrixSize: number;
  freeDofCount: number;
  dofScaleRotationPerM: number;
  solverStatus: 'success' | 'warning' | 'invalid' | 'failed';
  solverMessages: string[];
  absoluteResidualInfinity: number;
  relativeBackwardError: number;
  minimumRelativePivot?: number;
  pivotGrowth?: number;
  factorizationMs?: number;
  solutionMs?: number;
};

export type StructuralBeamAnalysisDiagnostics = {
  equilibrium: StructuralBeamEquilibriumDiagnostics;
  numerical: StructuralBeamNumericalDiagnostics;
};

export type StructuralBeamAnalysisResult = {
  modelVersion: typeof STRUCTURAL_BEAM_ANALYSIS_MODEL_VERSION;
  analysisId: string;
  status: StructuralBeamAnalysisStatus;
  structuralRevision: number;
  materialRevision: number;
  sourceLoadCaseId: string;
  sourceLoadCaseRevision: number;
  sourceResultId: string;
  sourceLoadSelection: StructuralLoadCase['loadSelection'];
  sourceProfileCoverage: 'not-requested' | 'complete' | 'partial' | 'unsupported';
  sourceGeometryRevision: number;
  sourceMeshRevision: number;
  sourceProvenance: StructuralLoadCase['sourceProvenance'];
  boundaryCondition: StructuralBeamBoundaryCondition;
  discretization: { nodeCountPerBranch: number; elementCountPerBranch: number; integrationOrder: 2 | 3; degreesOfFreedomPerNode: 6; totalFreeDegreesOfFreedom: number };
  branches: Record<StructuralBranchId, StructuralBeamBranchResult>;
  diagnostics: StructuralBeamAnalysisDiagnostics;
  warnings: string[];
  limitations: string[];
  assumptions: string[];
};

export type StructuralBeamAnalysisRequest = {
  analysisId: string;
  sourceLoadCase: StructuralLoadCase;
  sourceLoadCaseRevision: number;
  design: AircraftDesign;
  structuralModels: Record<StructuralBranchId, StructuralGeometryModel>;
  structuralMaterials: readonly IsotropicStructuralMaterial[];
  structuralRevision: number;
  materialRevision: number;
  airfoilLibrary?: AirfoilLibrary;
  integrationOrder?: 2 | 3;
  maximumNodesPerBranch?: number;
};
