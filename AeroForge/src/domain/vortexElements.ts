export const VORTEX_ELEMENT_MODEL_VERSION = 1 as const;

export type VortexVector3 = readonly [x: number, y: number, z: number];
export type VortexElementKind = 'finite-segment' | 'semi-infinite-filament' | 'horseshoe';

type VortexElementBase = {
  modelVersion: typeof VORTEX_ELEMENT_MODEL_VERSION;
  circulationM2PerS: number;
};

export type FiniteVortexSegment = VortexElementBase & {
  kind: 'finite-segment';
  startM: VortexVector3;
  endM: VortexVector3;
};

export type SemiInfiniteVortexFilament = VortexElementBase & {
  kind: 'semi-infinite-filament';
  originM: VortexVector3;
  direction: VortexVector3;
};

export type HorseshoeVortex = VortexElementBase & {
  kind: 'horseshoe';
  boundStartM: VortexVector3;
  boundEndM: VortexVector3;
  wakeDirection: VortexVector3;
};

export type VortexElement = FiniteVortexSegment | SemiInfiniteVortexFilament | HorseshoeVortex;

export type VortexNumericalWarningCode = 'near-singular' | 'extreme-scale-ratio';
export type VortexNumericalWarning = { code: VortexNumericalWarningCode; message: string };
export type InducedVelocityStatus = 'valid' | 'singular' | 'invalid';

export type InducedVelocityValidity = {
  status: InducedVelocityStatus;
  warnings: VortexNumericalWarning[];
  limitations: string[];
};

export type InducedVelocityEvaluation = {
  modelVersion: typeof VORTEX_ELEMENT_MODEL_VERSION;
  elements: readonly VortexElement[];
  evaluationPositionM: VortexVector3;
  inducedVelocityMps?: VortexVector3;
  units: {
    geometry: 'm';
    circulation: 'm^2/s';
    inducedVelocity: 'm/s';
  };
  validity: InducedVelocityValidity;
};

export type VortexNumericalPolicy = {
  relativeSingularityTolerance: number;
  nearSingularityWarningRatio: number;
  extremeScaleRatio: number;
};

export const DEFAULT_VORTEX_NUMERICAL_POLICY: Readonly<VortexNumericalPolicy> = {
  relativeSingularityTolerance: 1e-10,
  nearSingularityWarningRatio: 1e-6,
  extremeScaleRatio: 1e12,
};
