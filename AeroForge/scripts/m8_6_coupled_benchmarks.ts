import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { calculateWingReferenceProperties } from '../src/engineering/wingGeometry';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { transferAerodynamicLoadsToStructure } from '../src/engineering/structuralLoadTransfer';
import { analyzeStructuralBeam } from '../src/engineering/structuralBeam';
import { analyzeStructuralStress } from '../src/engineering/structuralStress';
import { DEFAULT_STRUCTURAL_MATERIAL, createDefaultStructuralModel } from '../src/engineering/structuralDefaults';
import type { StructuralGeometryModel, StructuralStation } from '../src/domain/structures';

const positions = (elements: number) => Array.from({ length: elements + 1 }, (_, index) => 6 * index / elements);
function refinedModel(side: 'port' | 'starboard', elements: number): StructuralGeometryModel {
  const base = createDefaultStructuralModel(side, defaultDesign);
  const root = base.stations[0];
  return { ...base, id: `${base.id}-${elements}`, stations: positions(elements).map((spanPositionM, index): StructuralStation => ({ ...root, id: `${side}-${elements}-${index}`, spanPositionM })) };
}

function run(panelCount: 128 | 512, elements: number, alphaDeg = 4, betaDeg = 0) {
  const started = performance.now();
  const panelsPerDirection = panelCount === 128 ? 4 : 8;
  const mesh = generateAnalysisMesh(defaultDesign, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, chordwisePanels: panelsPerDirection, spanwisePanelsPerSection: panelsPerDirection });
  const wing = calculateWingReferenceProperties(defaultDesign.wing);
  const aerodynamicResult = analyzeVlm(mesh, defaultDesign, { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(50, alphaDeg * Math.PI / 180, betaDeg * Math.PI / 180)! }, { areaM2: wing.projectedAreaM2, spanM: wing.totalSpanM, meanChordM: wing.meanAerodynamicChordM, momentPointM: [0, 0, 0] });
  const structuralModels = { port: refinedModel('port', elements), starboard: refinedModel('starboard', elements) };
  const loadCase = transferAerodynamicLoadsToStructure({ loadCaseId: `m8-6-${panelCount}-${elements}-${alphaDeg}-${betaDeg}`, sourceResultId: `m7-vlm-${panelCount}`, aerodynamicResult, aerodynamicMesh: mesh, design: defaultDesign, structuralModels, structuralMaterials: [DEFAULT_STRUCTURAL_MATERIAL], structuralRevision: 1, loadSelection: 'inviscid-only' });
  const beam = analyzeStructuralBeam({ analysisId: `m8-6-beam-${panelCount}-${elements}`, sourceLoadCase: loadCase, sourceLoadCaseRevision: 1, design: defaultDesign, structuralModels, structuralMaterials: [DEFAULT_STRUCTURAL_MATERIAL], structuralRevision: 1, materialRevision: 1, maximumNodesPerBranch: elements + 1 });
  const stress = analyzeStructuralStress({ analysisId: `m8-6-stress-${panelCount}-${elements}`, sourceLoadCase: loadCase, sourceBeamAnalysis: beam, design: defaultDesign, structuralModels, structuralMaterials: [DEFAULT_STRUCTURAL_MATERIAL], structuralRevision: 1, materialRevision: 1, requiredSafetyFactor: 1.5 });
  const samples = [...stress.branches.port.samples, ...stress.branches.starboard.samples];
  const normal = samples.map((sample) => sample.stressPa.normalPa);
  const torsion = samples.map((sample) => Math.abs(sample.torsionalShear.valuePa ?? Number.NaN)).filter(Number.isFinite);
  const utilization = samples.flatMap((sample) => sample.failureChecks.map((check) => check.utilization ?? Number.NaN)).filter(Number.isFinite);
  const margins = stress.criticalLocations.filter((item) => item.metric === 'margin-of-safety').map((item) => item.value).filter(Number.isFinite);
  return { panelCount, elementsPerBranch: elements, freeDofPerBranch: elements * 6, denseMatrixBytesPerBranchApprox: elements * 6 * elements * 6 * 8, alphaDeg, betaDeg, meshStatus: aerodynamicResult.status, loadStatus: loadCase.status, beamStatus: beam.status, stressStatus: stress.status, sourceForcesN: loadCase.diagnostics.source.forceN, sourceMomentsNm: loadCase.diagnostics.source.momentNmAboutReference, normalizedForceResidual: loadCase.diagnostics.normalizedForceResidual, normalizedMomentResidual: loadCase.diagnostics.normalizedMomentResidual, rootReactionResidual: beam.diagnostics.equilibrium.normalizedForceResidual, rootMomentResidual: beam.diagnostics.equilibrium.normalizedMomentResidual, energyResidualJ: beam.diagnostics.equilibrium.energyResidualJ, portTipDeflectionM: beam.branches.port.tipDeflectionM, starboardTipDeflectionM: beam.branches.starboard.tipDeflectionM, portTipRotationRad: beam.branches.port.tipRotationRad, starboardTipRotationRad: beam.branches.starboard.tipRotationRad, portTipTwistRad: beam.branches.port.tipTwistRad, starboardTipTwistRad: beam.branches.starboard.tipTwistRad, maximumTensionPa: normal.length ? Math.max(...normal) : null, maximumCompressionMagnitudePa: normal.length ? Math.max(...normal.map((value) => -value)) : null, maximumTorsionalShearPa: torsion.length ? Math.max(...torsion) : null, maximumUtilization: utilization.length ? Math.max(...utilization) : null, minimumMarginOfSafety: margins.length ? Math.min(...margins) : null, runtimeMs: performance.now() - started };
}

const cases = [8, 16, 32, 64].map((elements) => run(128, elements));
cases.push(run(512, 32));
cases.push(run(128, 32, -4, 0));
const output = { model: 'M8.6 actual VLM-derived structural verification', source: 'default AeroForge design, M7 VLM -> M8.2 transfer -> M8.3 beam -> M8.4 stress', units: { force: 'N', moment: 'N m', displacement: 'm', rotation: 'rad', stress: 'Pa', runtime: 'ms' }, acceptance: { normalizedEquilibrium: 1e-8, meshSuccessiveRelative: 0.01, nominalStressScreening: 0.1 }, cases };
writeFileSync('docs/validation/m8_6_coupled_benchmarks.json', JSON.stringify(output, null, 2) + '\n');
const columns = ['panelCount', 'elementsPerBranch', 'alphaDeg', 'betaDeg', 'loadStatus', 'beamStatus', 'stressStatus', 'normalizedForceResidual', 'normalizedMomentResidual', 'starboardTipDeflectionM', 'starboardTipRotationRad', 'starboardTipTwistRad', 'maximumTensionPa', 'maximumCompressionMagnitudePa', 'maximumTorsionalShearPa', 'maximumUtilization', 'runtimeMs'];
writeFileSync('docs/validation/m8_6_coupled_benchmarks.csv', [columns.join(','), ...cases.map((item) => columns.map((column) => String(item[column as keyof typeof item] ?? '')).join(','))].join('\n') + '\n');
console.log(JSON.stringify(output, null, 2));
