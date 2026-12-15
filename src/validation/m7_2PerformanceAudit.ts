// Run with: npx vite-node src/validation/m7_2PerformanceAudit.ts
import { defaultDesign } from '../domain/types';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from '../engineering/analysisGeometry';
import { assembleInfluenceSystem } from '../engineering/vortexLattice';

for (const count of [4, 8]) {
  const design = structuredClone(defaultDesign);
  const mesh = generateAnalysisMesh(design, { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, chordwisePanels: count, spanwisePanelsPerSection: count });
  const started = performance.now();
  const result = assembleInfluenceSystem(mesh, design, [50, 0, 0]);
  console.log(JSON.stringify({ panels: mesh.panels.length, milliseconds: performance.now() - started, matrixBytes: result.coefficientsPerM?.byteLength, errors: result.validation.errors, warnings: result.validation.warnings.length }));
}
