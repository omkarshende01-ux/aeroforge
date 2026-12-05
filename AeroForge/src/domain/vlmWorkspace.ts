import type { AircraftDesign } from './types';
import type { AirfoilLibrary } from './airfoilData';
import type { AerodynamicMesh, AnalysisMeshConfiguration } from './analysisGeometry';
import type { VlmReference, VlmResult } from './vlmAnalysis';

export type VlmWorkspaceRequest = {
  id: number;
  design: AircraftDesign;
  airfoilLibrary: AirfoilLibrary;
  configuration: AnalysisMeshConfiguration;
  densityKgM3: number;
  speedMps: number;
  betaDeg: number;
  alphaDeg: number[];
  reference: VlmReference;
};
export type VlmWorkspaceResponse =
  | { id: number; type: 'stage'; message: string }
  | { id: number; type: 'point'; index: number; alphaDeg: number; result: VlmResult; mesh: AerodynamicMesh }
  | { id: number; type: 'complete' }
  | { id: number; type: 'error'; message: string };
