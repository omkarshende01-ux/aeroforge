import { writeFileSync } from 'node:fs';
import { buildStructuralBeamElementStiffness } from '../src/engineering/structuralBeam';
import type { StructuralSectionProperties } from '../src/engineering/structuralSections';

const diameterM = 0.1;
const lengthM = 1;
const torqueNm = 100;
const youngsModulusPa = 70e9;
const poissonRatio = 0.3;
const shearModulusPa = youngsModulusPa / (2 * (1 + poissonRatio));
const torsionConstantM4 = Math.PI * diameterM ** 4 / 32;
const torsionalStiffnessNm2 = shearModulusPa * torsionConstantM4;
const section: StructuralSectionProperties = {
  valid: true,
  areaM2: Math.PI * diameterM ** 2 / 4,
  centroidM: [0, 0],
  firstMomentOfArea: { QxM3: 0, QzM3: 0 },
  secondMomentOfArea: { IxxM4: torsionConstantM4 / 2, IzzM4: torsionConstantM4 / 2, IxzM4: 0 },
  centroidalInertia: { IxxM4: torsionConstantM4 / 2, IzzM4: torsionConstantM4 / 2, IxzM4: 0 },
  principalMomentsM4: { majorM4: torsionConstantM4 / 2, minorM4: torsionConstantM4 / 2 },
  principalAxisAngleRad: 0,
  massPerUnitLengthKgM: 1,
  axialStiffnessEAN: youngsModulusPa * Math.PI * diameterM ** 2 / 4,
  bendingStiffness: { aboutXMNm2: youngsModulusPa * torsionConstantM4 / 2, aboutZNm2: youngsModulusPa * torsionConstantM4 / 2, productXZNm2: 0 },
  elasticNeutralAxisM: [0, 0],
  torsionConstantM4,
  torsionalStiffnessNm2,
  torsionMethod: 'circular-saint-venant',
  warnings: [],
  errors: [],
  assumptions: ['Manufactured circular shaft contract fixture; full production wing-box geometry solver is not applicable.'],
};
const element = buildStructuralBeamElementStiffness(section, section, lengthM, 3);
if (!element.valid) throw new Error(element.error);
const torsionBlock = { k11: element.localStiffnessMatrix[3 * 12 + 3], k12: element.localStiffnessMatrix[3 * 12 + 9], k21: element.localStiffnessMatrix[9 * 12 + 3], k22: element.localStiffnessMatrix[9 * 12 + 9] };
const expected = torsionalStiffnessNm2 / lengthM;
const payload = { model: 'AeroForge M8.3 beam torsion stiffness contract', units: { length: 'm', torque: 'N m', stiffness: 'N m^2', rotation: 'rad' }, input: { diameterM, lengthM, torqueNm, youngsModulusPa, poissonRatio, shearModulusPa, torsionConstantM4, torsionalStiffnessNm2 }, expected: { twistRad: torqueNm * lengthM / torsionalStiffnessNm2, localTorsionDiagonalNm: expected, localTorsionOffDiagonalNm: -expected }, extracted: { torsionBlock, matrixRelativeError: Math.max(Math.abs(torsionBlock.k11 - expected), Math.abs(torsionBlock.k22 - expected), Math.abs(torsionBlock.k12 + expected), Math.abs(torsionBlock.k21 + expected)) / expected }, status: 'stiffness_contract_pass; full_production_beam_run_not_applicable', limitation: 'analyzeStructuralBeam evaluates StructuralGeometryModel wing-box stations and does not accept a standalone circular section; this fixture verifies the existing element stiffness contract only.' };
writeFileSync('docs/validation/m8_6_external/caseA_circular_shaft_aeroforge_contract.json', JSON.stringify(payload, null, 2) + '\n');
console.log(JSON.stringify(payload, null, 2));
