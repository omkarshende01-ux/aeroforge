import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../domain/types';
import { emptyAirfoilLibrary } from '../domain/airfoilData';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION } from './analysisGeometry';
import { DEFAULT_STRUCTURAL_MATERIAL, createDefaultStructuralModels } from './structuralDefaults';
import { executeStructuralWorkspace } from './structuralWorkspace';
import type { StructuralWorkspaceResult } from '../domain/structuralWorkspace';

describe('M8.5 structural workspace pipeline', () => {
  it('emits ordered worker stages and returns actual aerodynamic/load/beam/stress results', () => {
    const messages: string[] = [];
    let completed: StructuralWorkspaceResult | undefined;
    executeStructuralWorkspace({
      id: 1,
      design: structuredClone(defaultDesign),
      airfoilLibrary: emptyAirfoilLibrary(),
      structuralModels: createDefaultStructuralModels(defaultDesign),
      structuralMaterials: [DEFAULT_STRUCTURAL_MATERIAL],
      structuralRevision: 1,
      materialRevision: 1,
      sourceLoadCaseRevision: 1,
      speedMps: 50,
      altitudeM: 0,
      densityKgM3: 1.225,
      alphaDeg: 4,
      betaDeg: 0,
      configuration: DEFAULT_ANALYSIS_MESH_CONFIGURATION,
      loadSelection: 'inviscid-only',
      requiredSafetyFactor: 1.5,
      bucklingPanels: [],
    }, (message) => {
      if (message.type === 'stage') messages.push(message.stage);
      if (message.type === 'complete') completed = message.result;
    });
    expect(messages).toEqual(['validate', 'aerodynamic', 'load-transfer', 'beam', 'stress', 'complete']);
    expect(completed).toBeDefined();
    expect(completed?.aerodynamicMesh.panels.length).toBeGreaterThan(0);
    expect(completed?.loadCase.branches.port.stationLoads.length).toBeGreaterThan(0);
    expect(completed?.beam.branches.starboard.nodes.length).toBeGreaterThan(1);
    expect(completed?.stress.branches.port.samples.length).toBeGreaterThan(0);
  }, 30000);
});
