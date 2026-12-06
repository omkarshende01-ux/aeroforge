export const STRUCTURAL_MATERIAL_MODEL_VERSION = 1 as const;
export const STRUCTURAL_GEOMETRY_MODEL_VERSION = 1 as const;

export type StructuralMaterialClassification = 'metal' | 'polymer' | 'ceramic' | 'other';
export type StructuralMaterialProvenanceKind = 'measured' | 'published' | 'manufacturer-supplied' | 'illustrative' | 'user-supplied';
export type StructuralMaterialValidity = 'valid' | 'incomplete' | 'invalid' | 'illustrative';

export type StructuralMaterialProvenance = {
  kind: StructuralMaterialProvenanceKind;
  sourceName: string;
  citation?: string;
  sourceUrl?: string;
  notes?: string;
};

export type EnvironmentalLimitations = {
  minimumTemperatureC?: number;
  maximumTemperatureC?: number;
  notes?: string;
};

/** Homogeneous, linear-elastic, isotropic material properties. Composite laminates are not represented here. */
export type IsotropicStructuralMaterial = {
  modelVersion: typeof STRUCTURAL_MATERIAL_MODEL_VERSION;
  id: string;
  name: string;
  classification: StructuralMaterialClassification;
  densityKgM3: number;
  youngsModulusPa: number;
  shearModulusPa?: number;
  poissonRatio: number;
  tensileYieldStrengthPa?: number;
  compressiveYieldStrengthPa?: number;
  ultimateTensileStrengthPa?: number;
  ultimateCompressiveStrengthPa?: number;
  shearAllowablePa?: number;
  provenance: StructuralMaterialProvenance;
  environmentalLimitations?: EnvironmentalLimitations;
  validityStatus: StructuralMaterialValidity;
  assumptions: string[];
  warnings: string[];
};

export type StructuralMaterialAssignments = {
  frontSparWebMaterialId: string;
  rearSparWebMaterialId: string;
  upperSkinMaterialId: string;
  lowerSkinMaterialId: string;
  upperSparCapMaterialId: string;
  lowerSparCapMaterialId: string;
};

export type StructuralStringer = {
  id: string;
  surface: 'upper' | 'lower';
  chordFraction: number;
  areaM2: number;
  materialId: string;
};

export type StructuralStation = StructuralMaterialAssignments & {
  id: string;
  spanPositionM: number;
  frontSparChordFraction: number;
  rearSparChordFraction: number;
  sparWebThicknessM: number;
  upperSkinThicknessM: number;
  lowerSkinThicknessM: number;
  upperSparCapAreaM2: number;
  lowerSparCapAreaM2: number;
  stringers: StructuralStringer[];
};

export type StructuralReferenceAxis = {
  kind: 'chord-fraction';
  chordFraction: number;
};

export type StructuralLocalCoordinateFrame = {
  chordAxis: 'parent-local-chord';
  spanAxis: 'parent-span';
  normalAxis: 'parent-local-normal';
};

/** Initial topology: one starboard half-wing, mirrored only by a later consumer for symmetric wings. */
export type StructuralGeometryModel = {
  modelVersion: typeof STRUCTURAL_GEOMETRY_MODEL_VERSION;
  id: string;
  parentSurfaceId: 'wing';
  parentGeometryModelVersion: 2;
  parentGeometryRevision: number;
  spanSide: 'starboard' | 'port';
  rootSpanPositionM: number;
  tipSpanPositionM: number;
  localCoordinateFrame: StructuralLocalCoordinateFrame;
  referenceAxis: StructuralReferenceAxis;
  stations: StructuralStation[];
};
