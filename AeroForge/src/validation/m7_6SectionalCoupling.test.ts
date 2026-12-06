import { describe, expect, it } from 'vitest';
import type { AerodynamicMesh, AerodynamicPanel } from '../domain/analysisGeometry';
import type { AirfoilLibrary, AerodynamicPolarDataset } from '../domain/airfoilData';
import type { AircraftDesign } from '../domain/types';
import { defaultDesign } from '../domain/types';
import type { VlmResult, VlmStripLoad } from '../domain/vlmAnalysis';
import { integrateSectionalProfileDrag } from '../engineering/sectionalPolarCoupling';
import { invertAirfoilPolar } from '../engineering/aerodynamicPolars';
import { isVlmResultStale } from '../engineering/vlmAnalysis';
import { vlmCsv, vlmJson } from '../engineering/vlmExport';

const polar = (points: AerodynamicPolarDataset['points']): AerodynamicPolarDataset => ({
  modelVersion: 1, id: 'manufactured-naca2412-re1m-m01', airfoilId: 'NACA 2412', displayName: 'M7.6 manufactured verification polar', reynoldsNumber: 1e6, machNumber: 0.1,
  momentReference: { axis: 'airfoil-quarter-chord', chordFraction: 0.25, signConvention: 'positive-nose-up' }, generationMethod: 'csv-import', provenance: { sourceKind: 'user-supplied', sourceName: 'M7.6 manufactured analytical benchmark', notes: 'Synthetic data for numerical verification only; not an experimental prediction.' }, points, rawSource: 'manufactured analytical fixture',
});
const library = (points = [-1, 0, 1].map((alpha) => ({ angleOfAttackDeg: alpha, liftCoefficient: alpha * 0.5, dragCoefficient: 0.02, converged: true }))): AirfoilLibrary => ({ modelVersion: 1, revision: 7, geometries: [], polarDatasets: [polar(points)] });

function panel(spanIndex: number, areaM2 = 1): AerodynamicPanel {
  const y0 = spanIndex; const y1 = spanIndex + 1;
  return { id: `wing:s${spanIndex}:c0`, parentSurfaceId: 'wing', parentSectionId: 'wing-panel-starboard', spanIndex, chordIndex: 0, trailingEdge: true,
    corners: { leadingSpanStart: [0, y0, 0], trailingSpanStart: [1, y0, 0], trailingSpanEnd: [1, y1, 0], leadingSpanEnd: [0, y1, 0] }, centroidM: [0.5, (y0 + y1) / 2, 0], collocationPointM: [0.75, (y0 + y1) / 2, 0], areaM2, unitNormal: [0, 0, 1], localChordDirection: [1, 0, 0], localSpanDirection: [0, 1, 0], boundVortexStartM: [0.25, y0, 0], boundVortexEndM: [0.25, y1, 0] };
}
function strip(spanIndex: number, liftCoefficient: number, areaM2 = 1): VlmStripLoad {
  const q = 50; return { stripId: `wing:strip:${spanIndex}`, surfaceId: 'wing', spanIndex, spanStartM: spanIndex, spanEndM: spanIndex + 1, spanWidthM: 1, circulationM2PerS: 1, liftPerSpanNPerM: q * areaM2 * liftCoefficient, boundLoads: [], connectorLoads: [], forceN: [0, 0, q * areaM2 * liftCoefficient], momentNm: [0, 0, 0], liftN: q * areaM2 * liftCoefficient, sideForceN: 0, inducedDragN: 0 };
}
function result(strips: VlmStripLoad[]): VlmResult {
  return { modelVersion: 1, formulation: 'fixed-x-ring-near-field-kutta-joukowski', status: 'success', designSchemaVersion: 3, designRevision: defaultDesign.revision, meshModelVersion: 1, meshConfiguration: { modelVersion: 1, surfaceIds: ['wing'], chordwisePanels: 1, spanwisePanelsPerSection: 2, chordwiseSpacing: 'uniform', spanwiseSpacing: 'uniform', maximumPanelAspectRatio: 30 }, conditions: { densityKgM3: 1, freestreamVelocityMps: [10, 0, 0], altitudeM: 0, speedOfSoundMs: 100, dynamicViscosityPaS: 1e-5 }, dynamicPressurePa: 50, reference: { areaM2: 2, spanM: 2, meanChordM: 1, momentPointM: [0, 0, 0] }, panelIds: strips.map((s) => `wing:s${s.spanIndex}:c0`), strips, timingMs: { assembly: 0, factorization: 0, solution: 0, forceRecovery: 0, total: 0 }, warnings: [], limitations: [] };
}
function mesh(strips: VlmStripLoad[], design: AircraftDesign = defaultDesign): AerodynamicMesh {
  const panels = strips.map((s) => panel(s.spanIndex)); return { modelVersion: 1, designSchemaVersion: 3, designRevision: design.revision, geometryState: 'neutral', configuration: { modelVersion: 1, surfaceIds: ['wing'], chordwisePanels: 1, spanwisePanelsPerSection: 2, chordwiseSpacing: 'uniform', spanwiseSpacing: 'uniform', maximumPanelAspectRatio: 30 }, surfaces: [], panels, validation: { valid: true, errors: [], warnings: [] }, assumptions: [] };
}

describe('M7.6 sectional polar coupling', () => {
  it('integrates a constant manufactured profile CD exactly and preserves sectional traceability', () => {
    const strips = [strip(0, 0.5), strip(1, 0.5)]; const integrated = integrateSectionalProfileDrag(mesh(strips), defaultDesign, library(), result(strips), { enabled: true });
    expect(integrated.coverage).toBe('complete'); expect(integrated.profileDragForceN).toBeCloseTo(2, 12); expect(integrated.profileDragCoefficient).toBeCloseTo(0.02, 12);
    expect(integrated.strips.every((item) => item.status === 'supported')).toBe(true); expect(integrated.strips.map((item) => item.inferredAngleOfAttackDeg)).toEqual([1, 1]); expect(integrated.strips[0].polarDatasetIds).toEqual(['manufactured-naca2412-re1m-m01']);
    const solved = result(strips); solved.profileDrag = integrated; solved.coefficients = { CL: 0.5, CDi: 0.01, CY: 0, Cl: 0, Cm: 0, Cn: 0, CDp: 0.02, CD: 0.03 }; const csv = vlmCsv(solved, 'strips'); expect(csv).toContain('sectional_CDp'); expect(csv).toContain('profile_drag_coverage'); expect(JSON.parse(vlmJson([{ alphaDeg: 2, result: solved, mesh: mesh(strips) }], { altitudeM: 0, densitySource: 'ISA', referenceSource: 'wing' })).points[0].result.profileDrag.coverage).toBe('complete');
  });
  it('integrates variable sectional CD by exact strip summation', () => {
    const variable = library([ { angleOfAttackDeg: -1, liftCoefficient: 0, dragCoefficient: 0.01, converged: true }, { angleOfAttackDeg: 0, liftCoefficient: 0.5, dragCoefficient: 0.01, converged: true }, { angleOfAttackDeg: 1, liftCoefficient: 1, dragCoefficient: 0.03, converged: true } ]);
    const strips = [strip(0, 0.5), strip(1, 1)]; const integrated = integrateSectionalProfileDrag(mesh(strips), defaultDesign, variable, result(strips), { enabled: true });
    expect(integrated.profileDragForceN).toBeCloseTo(2, 12); expect(integrated.profileDragCoefficient).toBeCloseTo(0.02, 12); expect(integrated.strips[0].profileDragCoefficient).toBeCloseTo(0.01, 12); expect(integrated.strips[1].profileDragCoefficient).toBeCloseTo(0.03, 12);
  });
  it('points sectional profile-drag force opposite the freestream in aircraft axes', () => {
    const strips = [strip(0, 0)]; const inclinedResult = result(strips); inclinedResult.conditions.freestreamVelocityMps = [10, 0, 1]; inclinedResult.conditions.dynamicViscosityPaS = Math.sqrt(101) / 1e6; inclinedResult.conditions.speedOfSoundMs = Math.sqrt(101) / 0.1;
    const inclinedMesh = mesh(strips); inclinedMesh.panels.forEach((item) => { item.unitNormal = [0, 1, 0]; });
    const integrated = integrateSectionalProfileDrag(inclinedMesh, defaultDesign, library(), inclinedResult, { enabled: true }); const force = integrated.strips[0].profileDragForceVectorN!;
    expect(force[0]).toBeLessThan(0); expect(force[2]).toBeLessThan(0); expect(force[1]).toBeCloseTo(0, 12);
    expect(force[0] * inclinedResult.conditions.freestreamVelocityMps[0] + force[2] * inclinedResult.conditions.freestreamVelocityMps[2]).toBeLessThan(0);
  });
  it('rejects ambiguous branches and reports partial coverage without fabricated zeros', () => {
    const ambiguous = library([ { angleOfAttackDeg: -1, liftCoefficient: 0, dragCoefficient: 0.02, converged: true }, { angleOfAttackDeg: 0, liftCoefficient: 1, dragCoefficient: 0.02, converged: true }, { angleOfAttackDeg: 1, liftCoefficient: 0.5, dragCoefficient: 0.02, converged: true } ]);
    const inversion = invertAirfoilPolar(ambiguous, { airfoilId: 'NACA 2412', liftCoefficient: 0.5, reynoldsNumber: 1e6, machNumber: 0.1 }); expect(inversion.status).toBe('unsupported'); expect(inversion.reason).toContain('non-monotonic');
    const strips = [strip(0, 0.5), strip(1, 0.5)]; const partial = integrateSectionalProfileDrag(mesh(strips), defaultDesign, { ...ambiguous, polarDatasets: [] }, result(strips), { enabled: true }); expect(partial.coverage).toBe('unavailable'); expect(partial.profileDragForceN).toBe(0); expect(partial.strips.every((item) => item.status === 'unsupported')).toBe(true);
  });
  it('invalidates a result when the airfoil library revision changes', () => {
    const strips = [strip(0, 0.5), strip(1, 0.5)]; const solved = result(strips); solved.profileDrag = integrateSectionalProfileDrag(mesh(strips), defaultDesign, library(), solved, { enabled: true });
    expect(isVlmResultStale(solved, defaultDesign, mesh(strips), { ...library(), revision: 8 })).toBe(true);
  });
});
