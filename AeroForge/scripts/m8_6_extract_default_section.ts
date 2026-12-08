import { writeFileSync } from 'node:fs';
import { defaultDesign } from '../src/domain/types';
import { DEFAULT_STRUCTURAL_MATERIAL, createDefaultStructuralModel } from '../src/engineering/structuralDefaults';
import { evaluateWingBoxStation } from '../src/engineering/structuralWingBox';

const station = evaluateWingBoxStation(createDefaultStructuralModel('starboard', defaultDesign), defaultDesign, [DEFAULT_STRUCTURAL_MATERIAL], 3);
if (!station.valid || !station.section || !station.members || !station.walls) throw new Error(station.errors.join(' ') || 'Default section extraction failed.');
const output = { source: 'AeroForge default M8.5 starboard wing-box at span 3 m', units: { length: 'm', area: 'm^2', inertia: 'm^4', stiffness: 'N', bendingStiffness: 'N m^2', torsionalStiffness: 'N m^2', materialModulus: 'Pa' }, material: DEFAULT_STRUCTURAL_MATERIAL, station: { spanPositionM: station.spanPositionM, structuralWidthM: station.structuralWidthM, structuralDepthM: station.structuralDepthM, enclosedMedianAreaM2: station.enclosedMedianAreaM2, memberAreasM2: station.memberAreasM2, members: station.members, walls: station.walls, section: station.section } };
writeFileSync('docs/validation/m8_6_external/matched_aeroforge_section.json', JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify(output, null, 2));
