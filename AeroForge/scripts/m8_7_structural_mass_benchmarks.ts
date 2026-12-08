import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../src/engineering/analysisGeometry';
import { calculateWingReferenceProperties } from '../src/engineering/wingGeometry';
import { freestreamVelocityAircraftAxes } from '../src/engineering/vortexElements';
import { analyzeVlm } from '../src/engineering/vlmAnalysis';
import { transferAerodynamicLoadsToStructure } from '../src/engineering/structuralLoadTransfer';
import { DEFAULT_STRUCTURAL_MATERIAL, createDefaultStructuralModels } from '../src/engineering/structuralDefaults';
import { calculateStructuralMass } from '../src/engineering/structuralMass';
import { createPreliminaryStructuralLoadCase } from '../src/engineering/structuralLoadCases';
import { analyzeStructuralBeam } from '../src/engineering/structuralBeam';
import { analyzeStructuralStress } from '../src/engineering/structuralStress';

const models = createDefaultStructuralModels(defaultDesign);
const material = [DEFAULT_STRUCTURAL_MATERIAL];
const mass = calculateStructuralMass({ design: defaultDesign, structuralModels: models, structuralMaterials: material, structuralRevision: 1, materialRevision: 1 });
const wing = calculateWingReferenceProperties(defaultDesign.wing);

function run(panelTarget: 128 | 512) {
  const panelsPerDirection = panelTarget === 128 ? 4 : 8;
  const mesh = generateAnalysisMesh(defaultDesign, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, chordwisePanels: panelsPerDirection, spanwisePanelsPerSection: panelsPerDirection });
  const aerodynamic = analyzeVlm(mesh, defaultDesign, { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(50, 4 * Math.PI / 180, 0)! }, { areaM2: wing.projectedAreaM2, spanM: wing.totalSpanM, meanChordM: wing.meanAerodynamicChordM, momentPointM: [0, 0, 0] });
  const aeroCase = transferAerodynamicLoadsToStructure({ loadCaseId: `m8-7-${panelTarget}`, sourceResultId: `m7-vlm-${panelTarget}`, aerodynamicResult: aerodynamic, aerodynamicMesh: mesh, design: defaultDesign, structuralModels: models, structuralMaterials: material, structuralRevision: 1, loadSelection: 'inviscid-only' });
  const combined = createPreliminaryStructuralLoadCase(aeroCase, { modelVersion: 1, kind: 'aero-plus-self-weight', includeStructuralMass: true, gravityVectorMps2: [0, 0, -9.80665] }, mass, defaultDesign, models);
  const beam = analyzeStructuralBeam({ analysisId: `m8-7-beam-${panelTarget}`, sourceLoadCase: combined, sourceLoadCaseRevision: 1, design: defaultDesign, structuralModels: models, structuralMaterials: material, structuralRevision: 1, materialRevision: 1 });
  const stress = analyzeStructuralStress({ analysisId: `m8-7-stress-${panelTarget}`, sourceLoadCase: combined, sourceBeamAnalysis: beam, design: defaultDesign, structuralModels: models, structuralMaterials: material, structuralRevision: 1, materialRevision: 1, requiredSafetyFactor: 1.5, bucklingPanels: [] });
  return { requestedPanelCount: panelTarget, actualPanelCount: mesh.panels.length, aerodynamicStatus: aerodynamic.status, loadStatus: combined.status, beamStatus: beam.status, stressStatus: stress.status, normalizedForceResidual: combined.diagnostics.normalizedForceResidual, normalizedMomentResidual: combined.diagnostics.normalizedMomentResidual, beamForceResidual: beam.diagnostics.equilibrium.normalizedForceResidual, beamMomentResidual: beam.diagnostics.equilibrium.normalizedMomentResidual, starboardTipDeflectionM: beam.branches.starboard.tipDeflectionM, starboardTipRotationRad: beam.branches.starboard.tipRotationRad, sourceForceN: combined.diagnostics.source.forceN, sourceMomentNm: combined.diagnostics.source.momentNmAboutReference };
}

const cases = [run(128), run(512)];
const output = { milestone: 'M8.7', status: 'bounded preliminary validation', source: 'current VLM generated from defaultDesign; M8.2 transfer; M8.7 mass/load composition; unchanged M8.3/M8.4 solvers', units: { mass: 'kg', force: 'N', moment: 'N m', displacement: 'm', rotation: 'rad' }, mass, cases, preservedM86Limitations: { rectangularTorqueRelativeDifference: 0.141460753, thinWallTorqueRelativeDifference: 0.999981107, caseB: 'unresolved', caseC: 'unresolved', experimentalValidation: 'outstanding' }, reproduction: ['npx.cmd vite-node scripts/m8_7_structural_mass_benchmarks.ts', 'npm.cmd run typecheck', 'npm.cmd test', 'npm.cmd run build'] };
writeFileSync('docs/validation/m8_7_structural_mass_benchmark.json', JSON.stringify(output, null, 2) + '\n');
const columns = ['requestedPanelCount', 'actualPanelCount', 'aerodynamicStatus', 'loadStatus', 'beamStatus', 'stressStatus', 'normalizedForceResidual', 'normalizedMomentResidual', 'beamForceResidual', 'beamMomentResidual', 'starboardTipDeflectionM', 'starboardTipRotationRad'];
writeFileSync('docs/validation/m8_7_structural_mass_benchmark.csv', [columns.join(','), ...cases.map((item) => columns.map((column) => String(item[column as keyof typeof item] ?? '')).join(','))].join('\n') + '\n');
writeFileSync('docs/validation/m8_7_mass_distribution.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="260" viewBox="0 0 640 260"><title>M8.7 modeled wing structural mass</title><rect width="640" height="260" fill="#101827"/><text x="32" y="36" fill="#e5e7eb" font-family="sans-serif" font-size="18">Modeled main-wing structural mass</text><line x1="80" y1="210" x2="560" y2="210" stroke="#94a3b8"/><rect x="150" y="72" width="120" height="138" fill="#38bdf8"/><rect x="370" y="72" width="120" height="138" fill="#38bdf8"/><text x="157" y="232" fill="#e5e7eb" font-family="sans-serif">Port</text><text x="374" y="232" fill="#e5e7eb" font-family="sans-serif">Starboard</text><text x="142" y="62" fill="#e5e7eb" font-family="sans-serif" font-size="14">173.6856 kg</text><text x="362" y="62" fill="#e5e7eb" font-family="sans-serif" font-size="14">173.6856 kg</text></svg>`);
console.log(JSON.stringify(output, null, 2));
