import type { StructuralWorkspaceRequest, StructuralWorkspaceResponse } from '../domain/structuralWorkspace';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from './analysisGeometry';
import { analyzeVlm } from './vlmAnalysis';
import { freestreamVelocityAircraftAxes } from './vortexElements';
import { calculateWingReferenceProperties } from './wingGeometry';
import { transferAerodynamicLoadsToStructure } from './structuralLoadTransfer';
import { analyzeStructuralBeam } from './structuralBeam';
import { analyzeStructuralStress } from './structuralStress';
import { calculateStructuralMass } from './structuralMass';
import { createPreliminaryStructuralLoadCase } from './structuralLoadCases';

export function executeStructuralWorkspace(request: StructuralWorkspaceRequest, emit: (response: StructuralWorkspaceResponse) => void): void {
  const started = performance.now();
  const stage = (name: string, message: string) => emit({ id: request.id, type: 'stage', stage: name, message });
  try {
    stage('validate', 'Validating structural model, materials and revisions.');
    const wing = calculateWingReferenceProperties(request.design.wing);
    const current = request.currentAerodynamic;
    let aerodynamicResult = current?.result; let aerodynamicMesh = current?.mesh; const aerodynamicStarted = performance.now();
    if (!aerodynamicResult || !aerodynamicMesh) {
      stage('aerodynamic', 'Generating the requested current VLM aerodynamic source.');
      aerodynamicMesh = generateAnalysisMesh(request.design, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, ...request.configuration }, request.airfoilLibrary);
      aerodynamicResult = analyzeVlm(aerodynamicMesh, request.design, { densityKgM3: request.densityKgM3, freestreamVelocityMps: freestreamVelocityAircraftAxes(request.speedMps, request.alphaDeg * Math.PI / 180, request.betaDeg * Math.PI / 180)! }, { areaM2: wing.projectedAreaM2, spanM: wing.totalSpanM, meanChordM: wing.meanAerodynamicChordM, momentPointM: [0, 0, 0] }, request.loadSelection === 'inviscid-plus-profile-drag' ? { enabled: true } : undefined, request.airfoilLibrary);
    } else stage('aerodynamic', `Using current VLM result ${aerodynamicResult.panelIds.length}-panel source.`);
    const aerodynamicMs = performance.now() - aerodynamicStarted;
    stage('load-transfer', 'Transferring actual aerodynamic edge loads to structural branches.');
    const loadStarted = performance.now();
    const aerodynamicLoadCase = transferAerodynamicLoadsToStructure({ loadCaseId: `m8-5-vlm-${aerodynamicResult.panelIds.length}-${request.alphaDeg}-${request.betaDeg}`, sourceResultId: `m7-vlm-${aerodynamicResult.panelIds.length}`, aerodynamicResult, aerodynamicMesh, design: request.design, structuralModels: request.structuralModels, structuralMaterials: request.structuralMaterials, structuralRevision: request.structuralRevision, loadSelection: request.loadSelection, airfoilLibraryRevision: request.loadSelection === 'inviscid-plus-profile-drag' ? request.airfoilLibrary.revision : undefined, airfoilLibrary: request.airfoilLibrary });
    const loadTransferMs = performance.now() - loadStarted;
    const structuralMass = calculateStructuralMass({ design: request.design, structuralModels: request.structuralModels, structuralMaterials: request.structuralMaterials, structuralRevision: request.structuralRevision, materialRevision: request.materialRevision, airfoilLibrary: request.airfoilLibrary });
    const loadCase = request.preliminaryLoadCase ? createPreliminaryStructuralLoadCase(aerodynamicLoadCase, request.preliminaryLoadCase, structuralMass, request.design, request.structuralModels) : aerodynamicLoadCase;
    stage('beam', 'Solving variable-stiffness beam response and equilibrium diagnostics.');
    const beamStarted = performance.now();
    const beam = analyzeStructuralBeam({ analysisId: `m8-5-beam-${request.id}`, sourceLoadCase: loadCase, sourceLoadCaseRevision: request.sourceLoadCaseRevision, design: request.design, structuralModels: request.structuralModels, structuralMaterials: request.structuralMaterials, structuralRevision: request.structuralRevision, materialRevision: request.materialRevision });
    const beamMs = performance.now() - beamStarted;
    stage('stress', 'Recovering member stress and supported failure-screening results.');
    const stressStarted = performance.now();
    const stress = analyzeStructuralStress({ analysisId: `m8-5-stress-${request.id}`, sourceLoadCase: loadCase, sourceBeamAnalysis: beam, sourceLoadCaseRevision: request.sourceLoadCaseRevision, design: request.design, structuralModels: request.structuralModels, structuralMaterials: request.structuralMaterials, structuralRevision: request.structuralRevision, materialRevision: request.materialRevision, requiredSafetyFactor: request.requiredSafetyFactor, bucklingPanels: request.bucklingPanels });
    const stressMs = performance.now() - stressStarted;
    stage('complete', 'Structural analysis complete; inspect validity and unsupported quantities.');
    emit({ id: request.id, type: 'complete', result: { aerodynamicResult, aerodynamicMesh, loadCase, beam, stress, structuralMass, preliminaryLoadCase: request.preliminaryLoadCase, timingsMs: { aerodynamic: aerodynamicMs, loadTransfer: loadTransferMs, beam: beamMs, stress: stressMs, total: performance.now() - started } } });
  } catch (error) { emit({ id: request.id, type: 'error', message: error instanceof Error ? error.message : 'Structural worker failed.' }); }
}
