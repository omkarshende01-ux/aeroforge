import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_STRUCTURAL_MATERIAL, createDefaultStructuralModel } from '../src/engineering/structuralDefaults';
import { evaluateWingBoxStation } from '../src/engineering/structuralWingBox';

const model = createDefaultStructuralModel('starboard', defaultDesign);
const stations = [0, 3, 6].map((spanPositionM) => {
  const result = evaluateWingBoxStation(model, defaultDesign, [DEFAULT_STRUCTURAL_MATERIAL], spanPositionM);
  if (!result.valid || !result.section) throw new Error(result.errors.join(' ') || `Section extraction failed at ${spanPositionM} m.`);
  return { spanPositionM, structuralWidthM: result.structuralWidthM, structuralDepthM: result.structuralDepthM, memberAreasM2: result.memberAreasM2, walls: result.walls, section: result.section };
});
writeFileSync('docs/validation/m8_6_external/default_aeroforge_sections.json', JSON.stringify({ source: 'AeroForge default starboard structural stations', units: { length: 'm', stiffness: 'N m^2' }, stations }, null, 2) + '\n');
console.log(JSON.stringify(stations, null, 2));
