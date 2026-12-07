import type { StructuralLoadCase } from './structuralLoads';
import type { StructuralBeamAnalysisResult } from './structuralBeam';
import type { AircraftDesign } from './types';
import type { IsotropicStructuralMaterial, StructuralGeometryModel } from './structures';
import type { StructuralSectionProperties } from '../engineering/structuralSections';

export const STRUCTURAL_STRESS_ANALYSIS_MODEL_VERSION = 1 as const;

export type StructuralStressAnalysisStatus = 'valid' | 'warning' | 'incomplete' | 'invalid' | 'stale';
export type StructuralStressAvailability = 'supported' | 'unsupported' | 'not-available';
export type StructuralStressFailureMode = 'tensile-yield' | 'compressive-yield' | 'shear-allowable' | 'von-Mises-yield' | 'ultimate-tension' | 'ultimate-compression' | 'local-plate-buckling';
export type StructuralStressMemberRole = 'skin' | 'spar-web' | 'spar-cap' | 'stringer';

export type StructuralStressComponent = {
  status: StructuralStressAvailability;
  valuePa?: number;
  warning?: string;
};

export type StructuralStressFailureCheck = {
  mode: StructuralStressFailureMode;
  status: 'evaluated' | 'unavailable' | 'zero-demand' | 'invalid';
  demand: number;
  allowablePa?: number;
  utilization?: number;
  rawFactorOfSafety?: number;
  rawMarginOfSafety?: number;
  requiredSafetyFactor?: number;
  factorOfSafety?: number;
  marginOfSafety?: number;
  warning?: string;
};

export type StructuralStressSample = {
  id: string;
  branchId: 'port' | 'starboard';
  elementId: string;
  elementEnd: 'start' | 'end';
  spanPositionM: number;
  memberId: string;
  memberRole: StructuralStressMemberRole;
  materialId: string;
  materialProvenance: IsotropicStructuralMaterial['provenance'];
  evaluationPointM: readonly [chordM: number, normalM: number];
  section: Pick<StructuralSectionProperties, 'elasticNeutralAxisM' | 'axialStiffnessEAN' | 'bendingStiffness'>;
  internalResultant: { axialForceN: number; bendingMomentAboutChordNm: number; bendingMomentAboutNormalNm: number; torsionalMomentNm: number };
  generalizedStrain: { axial: number; curvatureAboutChordPerM: number; curvatureAboutNormalPerM: number };
  stressPa: { axialContributionPa: number; bendingAboutChordContributionPa: number; bendingAboutNormalContributionPa: number; normalPa: number };
  transverseShear: StructuralStressComponent;
  torsionalShear: StructuralStressComponent;
  maximumPrincipalPa: StructuralStressComponent;
  minimumPrincipalPa: StructuralStressComponent;
  vonMisesPa: StructuralStressComponent;
  allowables: { tensileYieldPa?: number; compressiveYieldPa?: number; shearAllowablePa?: number; ultimateTensileStrengthPa?: number; ultimateCompressiveStrengthPa?: number };
  failureChecks: StructuralStressFailureCheck[];
  governingFailureMode?: StructuralStressFailureMode;
  unavailableQuantities: string[];
  warnings: string[];
};

export type StructuralStressMemberSummary = {
  memberId: string;
  memberRole: StructuralStressMemberRole;
  materialId: string;
  sampleCount: number;
  maximumTensileStressPa?: number;
  maximumCompressiveStressMagnitudePa?: number;
  maximumShearStressMagnitudePa?: number;
  maximumVonMisesPa?: number;
  maximumUtilization?: number;
  minimumFactorOfSafety?: number;
  minimumMarginOfSafety?: number;
  criticalSampleId?: string;
  governingFailureMode?: StructuralStressFailureMode;
  unavailableQuantities: string[];
};

export type StructuralStressBranchResult = {
  branchId: 'port' | 'starboard';
  samples: StructuralStressSample[];
  memberSummaries: StructuralStressMemberSummary[];
};

export type StructuralStressCriticalLocation = {
  sampleId: string;
  branchId: 'port' | 'starboard';
  spanPositionM: number;
  memberId: string;
  governingFailureMode?: StructuralStressFailureMode;
  value: number;
  metric: 'tensile-stress' | 'compressive-stress-magnitude' | 'shear-stress-magnitude' | 'von-Mises' | 'utilization' | 'factor-of-safety' | 'margin-of-safety';
};

export type StructuralBucklingPanelInput = {
  id: string;
  branchId: 'port' | 'starboard';
  memberId: string;
  spanPositionM: number;
  widthM: number;
  unsupportedLengthM: number;
  thicknessM: number;
  boundaryCondition: 'simply-supported' | 'longitudinally-supported' | 'user-defined';
  bucklingCoefficient: number;
  provenance: string;
};

export type StructuralBucklingPanelResult = StructuralBucklingPanelInput & {
  status: 'evaluated' | 'unavailable' | 'invalid';
  aspectRatio?: number;
  criticalStressPa?: number;
  appliedCompressionStressPa?: number;
  utilization?: number;
  rawFactorOfSafety?: number;
  rawMarginOfSafety?: number;
  factorOfSafety?: number;
  marginOfSafety?: number;
  warning?: string;
};

export type StructuralStressDiagnostics = {
  maximumAbsoluteNormalResultantForceErrorN: number;
  maximumAbsoluteBendingMomentAboutChordErrorNm: number;
  maximumAbsoluteBendingMomentAboutNormalErrorNm: number;
  maximumRelativeResultantError: number;
  resultantRecoveryValid: boolean;
  torsionRecoverySupported: boolean;
  transverseShearRecoverySupported: boolean;
  combinedStressAvailability: 'complete' | 'partial' | 'none';
};

export type StructuralStressAnalysisResult = {
  modelVersion: typeof STRUCTURAL_STRESS_ANALYSIS_MODEL_VERSION;
  analysisId: string;
  status: StructuralStressAnalysisStatus;
  structuralRevision: number;
  materialRevision: number;
  sourceLoadCaseId: string;
  sourceLoadCaseRevision: number;
  sourceResultId: string;
  sourceBeamAnalysisId: string;
  sourceGeometryRevision: number;
  sourceMeshRevision: number;
  sourceLoadSelection: StructuralLoadCase['loadSelection'];
  sourceProfileCoverage: StructuralBeamAnalysisResult['sourceProfileCoverage'];
  sourceProvenance: StructuralLoadCase['sourceProvenance'];
  branches: { port: StructuralStressBranchResult; starboard: StructuralStressBranchResult };
  buckling: StructuralBucklingPanelResult[];
  criticalLocations: StructuralStressCriticalLocation[];
  diagnostics: StructuralStressDiagnostics;
  warnings: string[];
  limitations: string[];
  assumptions: string[];
};

export type StructuralStressAnalysisRequest = {
  analysisId: string;
  sourceLoadCase: StructuralLoadCase;
  sourceBeamAnalysis: StructuralBeamAnalysisResult;
  sourceLoadCaseRevision?: number;
  design: AircraftDesign;
  structuralModels: { port: StructuralGeometryModel; starboard: StructuralGeometryModel };
  structuralMaterials: readonly IsotropicStructuralMaterial[];
  structuralRevision: number;
  materialRevision: number;
  requiredSafetyFactor?: number;
  bucklingPanels?: readonly StructuralBucklingPanelInput[];
};
