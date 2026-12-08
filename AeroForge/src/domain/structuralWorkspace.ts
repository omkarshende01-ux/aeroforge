import type { AerodynamicMesh } from './analysisGeometry';
import type { VlmResult } from './vlmAnalysis';
import type { AircraftDesign } from './types';
import type { AirfoilLibrary } from './airfoilData';
import type { IsotropicStructuralMaterial, StructuralGeometryModel } from './structures';
import type { StructuralBeamAnalysisResult } from './structuralBeam';
import type { StructuralLoadCase } from './structuralLoads';
import type { StructuralLoadCaseDefinition, StructuralMassResult } from './structuralMass';
import type { StructuralStressAnalysisResult, StructuralBucklingPanelInput } from './structuralStress';
import type { AnalysisMeshConfiguration } from './analysisGeometry';

export type StructuralWorkspaceRequest = {
  id: number;
  design: AircraftDesign;
  airfoilLibrary: AirfoilLibrary;
  structuralModels: { port: StructuralGeometryModel; starboard: StructuralGeometryModel };
  structuralMaterials: IsotropicStructuralMaterial[];
  structuralRevision: number;
  materialRevision: number;
  sourceLoadCaseRevision: number;
  speedMps: number;
  altitudeM: number;
  densityKgM3: number;
  alphaDeg: number;
  betaDeg: number;
  configuration: AnalysisMeshConfiguration;
  loadSelection: 'inviscid-only' | 'inviscid-plus-profile-drag';
  requiredSafetyFactor: number;
  bucklingPanels: StructuralBucklingPanelInput[];
  currentAerodynamic?: { result: VlmResult; mesh: AerodynamicMesh };
  preliminaryLoadCase?: StructuralLoadCaseDefinition;
};

export type StructuralWorkspaceResult = {
  aerodynamicResult: VlmResult;
  aerodynamicMesh: AerodynamicMesh;
  loadCase: StructuralLoadCase;
  beam: StructuralBeamAnalysisResult;
  stress: StructuralStressAnalysisResult;
  structuralMass: StructuralMassResult;
  preliminaryLoadCase?: StructuralLoadCaseDefinition;
  timingsMs: { aerodynamic: number; loadTransfer: number; beam: number; stress: number; total: number };
};

export type StructuralWorkspaceResponse =
  | { id: number; type: 'stage'; stage: string; message: string }
  | { id: number; type: 'complete'; result: StructuralWorkspaceResult }
  | { id: number; type: 'error'; message: string };
