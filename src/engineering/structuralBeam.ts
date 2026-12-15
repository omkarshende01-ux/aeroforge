import type { StructuralSectionProperties } from './structuralSections';
import { evaluateWingBoxStation } from './structuralWingBox';
import { materialMap, type ResolvedIsotropicMaterial } from './structuralMaterials';
import { solveLinearSystem } from './linearSystem';
import { addVector3, crossVector3, dotVector3, magnitudeVector3, normalizeVector3, scaleVector3, subtractVector3 } from './vector3';
import type { VortexVector3 } from '../domain/vortexElements';
import type {
  StructuralBeamAnalysisRequest, StructuralBeamAnalysisResult, StructuralBeamBranchResult, StructuralBeamElementResult,
  StructuralBeamEndResultant, StructuralBeamEquilibriumDiagnostics, StructuralBeamFrame, StructuralBeamNodeResult,
  StructuralBeamNumericalDiagnostics, StructuralBeamWrench,
} from '../domain/structuralBeam';
import type { StructuralBranchId, StructuralFrame, StructuralStationLoad } from '../domain/structuralLoads';
import type { StructuralGeometryModel } from '../domain/structures';

const dofPerNode = 6;
const defaultIntegrationOrder = 3 as const;
const defaultMaximumNodes = 128;
const tolerance = 1e-10;
const smallDeformationRotationRad = 0.1;
const smallDeformationRatio = 0.1;

type Matrix = Float64Array;
type BeamNode = {
  load: StructuralStationLoad;
  section: StructuralSectionProperties;
  referencePositionM: VortexVector3;
  elasticPositionM: VortexVector3;
};
type ElementAssembly = {
  id: string;
  start: number;
  end: number;
  lengthM: number;
  frame: StructuralBeamFrame;
  localK: Matrix;
  globalK: Matrix;
  transform: Matrix;
  axialStiffnessEAN: number;
  bendingStiffnessAboutChordMNm2: number;
  bendingStiffnessAboutNormalMNm2: number;
  bendingProductStiffnessMNm2: number;
  torsionalStiffnessGJNm2: number;
};
type BranchAssembly = {
  branchId: StructuralBranchId;
  model: StructuralGeometryModel;
  nodes: BeamNode[];
  elements: ElementAssembly[];
  stiffness: Matrix;
  load: Matrix;
  referencePointM: VortexVector3;
  appliedWrench: StructuralBeamWrench;
  displacement: Matrix;
  reaction: Matrix;
  numerical: StructuralBeamNumericalDiagnostics;
  freeResidualNorm: number;
  normalizedFreeResidual: number;
  interfaceResidualNorm: number;
  energyJ: number;
  externalWorkJ: number;
  energyResidualJ: number;
  maxStiffnessSymmetryError: number;
  endResultants: StructuralBeamEndResultant[];
};

const finite = (value: number): boolean => Number.isFinite(value);
const vectorFinite = (vector: VortexVector3): boolean => vector.every(finite);
const vectorNorm = (vector: VortexVector3): number => magnitudeVector3(vector);
const matrix = (size: number): Matrix => new Float64Array(size * size);
const matrixIndex = (row: number, column: number, size: number): number => row * size + column;
const addMatrixValue = (target: Matrix, row: number, column: number, value: number, size: number): void => { target[matrixIndex(row, column, size)] += value; };
const vectorFromMatrix = (source: Matrix, offset: number): VortexVector3 => [source[offset], source[offset + 1], source[offset + 2]];
const addToVector = (target: Matrix, offset: number, value: VortexVector3): void => { target[offset] += value[0]; target[offset + 1] += value[1]; target[offset + 2] += value[2]; };
const dot4 = (a: readonly number[], b: readonly number[]): number => a.reduce((total, value, index) => total + value * b[index], 0);

function emptyWrench(): StructuralBeamWrench { return { forceN: [0, 0, 0], momentNmAboutReference: [0, 0, 0] }; }
function addWrench(a: StructuralBeamWrench, b: StructuralBeamWrench): StructuralBeamWrench { return { forceN: addVector3(a.forceN, b.forceN), momentNmAboutReference: addVector3(a.momentNmAboutReference, b.momentNmAboutReference) }; }
function scaleWrench(wrench: StructuralBeamWrench, factor: number): StructuralBeamWrench { return { forceN: scaleVector3(wrench.forceN, factor), momentNmAboutReference: scaleVector3(wrench.momentNmAboutReference, factor) }; }
function crossWrench(referenceM: VortexVector3, positionM: VortexVector3, forceN: VortexVector3, momentNm: VortexVector3): StructuralBeamWrench { return { forceN: [...forceN], momentNmAboutReference: addVector3(crossVector3(subtractVector3(positionM, referenceM), forceN), momentNm) }; }

function localVector(global: VortexVector3, frame: StructuralBeamFrame): VortexVector3 { return [dotVector3(global, frame.beamAxisGlobal), dotVector3(global, frame.normalAxisGlobal), dotVector3(global, frame.chordAxisGlobal)]; }
function globalVector(local: VortexVector3, frame: StructuralBeamFrame): VortexVector3 { return addVector3(addVector3(scaleVector3(frame.beamAxisGlobal, local[0]), scaleVector3(frame.normalAxisGlobal, local[1])), scaleVector3(frame.chordAxisGlobal, local[2])); }

function makeBeamFrame(start: BeamNode, end: BeamNode): StructuralBeamFrame | string {
  const beamAxis = normalizeVector3(subtractVector3(end.elasticPositionM, start.elasticPositionM));
  if (!beamAxis) return 'Structural beam element has zero or non-finite elastic-axis length.';
  const averagedNormal = normalizeVector3(addVector3(start.load.frame.normalAxisGlobal, end.load.frame.normalAxisGlobal));
  const averagedChord = normalizeVector3(addVector3(start.load.frame.chordAxisGlobal, end.load.frame.chordAxisGlobal));
  if (!averagedNormal || !averagedChord) return 'Structural beam element has degenerate section frame axes.';
  const projectedNormal = normalizeVector3(subtractVector3(averagedNormal, scaleVector3(beamAxis, dotVector3(averagedNormal, beamAxis))));
  if (!projectedNormal) return 'Structural beam element section normal is parallel to its beam axis.';
  let normal = projectedNormal;
  let chord = normalizeVector3(crossVector3(beamAxis, normal));
  if (!chord) return 'Structural beam element chord axis is degenerate.';
  if (dotVector3(chord, averagedChord) < 0) { normal = scaleVector3(normal, -1); chord = scaleVector3(chord, -1); }
  return { beamAxisGlobal: beamAxis, normalAxisGlobal: normal, chordAxisGlobal: chord, handedness: 'right-handed' };
}

function shapeSecondDerivatives(t: number, lengthM: number): [number, number, number, number] {
  return [(-6 + 12 * t) / (lengthM ** 2), (-4 + 6 * t) / lengthM, (6 - 12 * t) / (lengthM ** 2), (-2 + 6 * t) / lengthM];
}

function interpolationPoints(order: 2 | 3): { t: number; weight: number }[] {
  return order === 2
    ? [{ t: 0.5 - Math.sqrt(1 / 3) / 2, weight: 0.5 }, { t: 0.5 + Math.sqrt(1 / 3) / 2, weight: 0.5 }]
    : [{ t: 0.5 - Math.sqrt(3 / 5) / 2, weight: 5 / 18 }, { t: 0.5, weight: 4 / 9 }, { t: 0.5 + Math.sqrt(3 / 5) / 2, weight: 5 / 18 }];
}

function interpolateSection(a: StructuralSectionProperties, b: StructuralSectionProperties, t: number): { EA: number; EIChord: number; EINormal: number; product: number; GJ: number } {
  const interpolate = (x: number, y: number): number => x + (y - x) * t;
  return { EA: interpolate(a.axialStiffnessEAN, b.axialStiffnessEAN), EIChord: interpolate(a.bendingStiffness.aboutXMNm2, b.bendingStiffness.aboutXMNm2), EINormal: interpolate(a.bendingStiffness.aboutZNm2, b.bendingStiffness.aboutZNm2), product: interpolate(a.bendingStiffness.productXZNm2, b.bendingStiffness.productXZNm2), GJ: interpolate(a.torsionalStiffnessNm2 ?? Number.NaN, b.torsionalStiffnessNm2 ?? Number.NaN) };
}

function localElementStiffness(start: StructuralSectionProperties, end: StructuralSectionProperties, lengthM: number, order: 2 | 3): Matrix | string {
  if (!finite(lengthM) || lengthM <= tolerance) return 'Structural beam element length must be positive and finite.';
  const stiffness = matrix(12); const gauss = interpolationPoints(order);
  for (const point of gauss) {
    const properties = interpolateSection(start, end, point.t);
    if (![properties.EA, properties.EIChord, properties.EINormal, properties.product, properties.GJ].every(finite) || properties.EA <= 0 || properties.EIChord <= 0 || properties.EINormal <= 0 || properties.GJ <= 0) return 'Structural beam element requires positive finite EA, both bending stiffnesses and GJ.';
    if (properties.EIChord * properties.EINormal - properties.product ** 2 <= 0) return 'Structural bending stiffness matrix is not positive definite; nonzero product-of-inertia coupling cannot be supported.';
    const [d2N1, d2N2, d2N3, d2N4] = shapeSecondDerivatives(point.t, lengthM);
    const B: number[][] = [new Array(12).fill(0), new Array(12).fill(0), new Array(12).fill(0), new Array(12).fill(0)];
    B[0][0] = -1 / lengthM; B[0][6] = 1 / lengthM;
    B[3][3] = -1 / lengthM; B[3][9] = 1 / lengthM;
    B[1][1] = d2N1; B[1][5] = d2N2; B[1][7] = d2N3; B[1][11] = d2N4;
    B[2][2] = -d2N1; B[2][4] = d2N2; B[2][8] = -d2N3; B[2][10] = d2N4;
    // M8.1 reports productXZ as +E*Ixz after axial elimination; with the
    // [epsilon, kappa_about_chord, kappa_about_normal] strain signs used here,
    // the physical bending constitutive off-diagonal is -productXZ.
    const D = [[properties.EA, 0, 0, 0], [0, properties.EIChord, -properties.product, 0], [0, -properties.product, properties.EINormal, 0], [0, 0, 0, properties.GJ]];
    const scale = point.weight * lengthM;
    for (let row = 0; row < 12; row += 1) for (let column = 0; column < 12; column += 1) {
      let value = 0;
      for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) value += B[i][row] * D[i][j] * B[j][column];
      addMatrixValue(stiffness, row, column, value * scale, 12);
    }
  }
  return stiffness;
}

/** Assemble the local 12-DOF Euler–Bernoulli element matrix from M8.1 section stiffness. */
export function buildStructuralBeamElementStiffness(start: StructuralSectionProperties, end: StructuralSectionProperties, lengthM: number, integrationOrder: 2 | 3 = defaultIntegrationOrder): { valid: true; localStiffnessMatrix: number[]; stiffnessSymmetryError: number } | { valid: false; error: string } {
  const local = localElementStiffness(start, end, lengthM, integrationOrder);
  if (typeof local === 'string') return { valid: false, error: local };
  return { valid: true, localStiffnessMatrix: Array.from(local), stiffnessSymmetryError: stiffnessSymmetryError(local, 12) };
}

function transformForFrame(frame: StructuralBeamFrame): Matrix {
  const transform = matrix(12); const axes = [frame.beamAxisGlobal, frame.normalAxisGlobal, frame.chordAxisGlobal];
  for (let node = 0; node < 2; node += 1) for (let local = 0; local < 3; local += 1) for (let global = 0; global < 3; global += 1) {
    transform[(node * 6 + local) * 12 + node * 6 + global] = axes[local][global];
    transform[(node * 6 + local + 3) * 12 + node * 6 + global + 3] = axes[local][global];
  }
  return transform;
}

function transposeTransformProduct(transform: Matrix, localK: Matrix): Matrix {
  const globalK = matrix(12);
  for (let row = 0; row < 12; row += 1) for (let column = 0; column < 12; column += 1) {
    let value = 0;
    for (let i = 0; i < 12; i += 1) for (let j = 0; j < 12; j += 1) value += transform[i * 12 + row] * localK[i * 12 + j] * transform[j * 12 + column];
    globalK[row * 12 + column] = value;
  }
  return globalK;
}

function matrixVector(matrixValue: Matrix, vector: Matrix, size: number): Matrix { const result = new Float64Array(size); for (let row = 0; row < size; row += 1) for (let column = 0; column < size; column += 1) result[row] += matrixValue[row * size + column] * vector[column]; return result; }
function subtractVector(a: Matrix, b: Matrix): Matrix { const result = new Float64Array(a.length); for (let index = 0; index < a.length; index += 1) result[index] = a[index] - b[index]; return result; }
function transformVector(transform: Matrix, vector: Matrix, transpose = false): Matrix { const result = new Float64Array(12); if (!transpose) for (let row = 0; row < 12; row += 1) for (let column = 0; column < 12; column += 1) result[row] += transform[row * 12 + column] * vector[column]; else for (let row = 0; row < 12; row += 1) for (let column = 0; column < 12; column += 1) result[row] += transform[column * 12 + row] * vector[column]; return result; }

function stiffnessSymmetryError(value: Matrix, size: number): number { let error = 0; let scale = 1; for (let row = 0; row < size; row += 1) for (let column = 0; column < size; column += 1) { error = Math.max(error, Math.abs(value[row * size + column] - value[column * size + row])); scale = Math.max(scale, Math.abs(value[row * size + column]), Math.abs(value[column * size + row])); } return error / scale; }
function localResultant(element: ElementAssembly, localEndForce: VortexVector3, localEndMoment: VortexVector3, node: BeamNode, end: 'start' | 'end'): StructuralBeamEndResultant {
  const globalForce = globalVector(localEndForce, element.frame); const globalMoment = globalVector(localEndMoment, element.frame);
  return { elementId: element.id, branchId: node.load.branchId, end, spanPositionM: node.load.spanPositionM, positionM: [...node.elasticPositionM], globalForceN: globalForce, globalMomentNm: globalMoment, localForceN: localEndForce, localMomentNm: localEndMoment, axialForceN: localEndForce[0], chordwiseShearN: localEndForce[2], normalShearN: localEndForce[1], bendingMomentAboutChordNm: localEndMoment[2], bendingMomentAboutNormalNm: localEndMoment[1], torsionalMomentNm: localEndMoment[0], convention: 'element-end-resisting-resultant-on-node' };
}

function buildElement(start: BeamNode, end: BeamNode, index: number, order: 2 | 3): ElementAssembly | string {
  const frame = makeBeamFrame(start, end); if (typeof frame === 'string') return frame;
  const lengthM = magnitudeVector3(subtractVector3(end.elasticPositionM, start.elasticPositionM)); const localK = localElementStiffness(start.section, end.section, lengthM, order); if (typeof localK === 'string') return localK;
  const transform = transformForFrame(frame); const globalK = transposeTransformProduct(transform, localK); const properties = interpolateSection(start.section, end.section, 0.5);
  return { id: `${start.load.branchId}:element:${index}`, start: index, end: index + 1, lengthM, frame, localK, globalK, transform, axialStiffnessEAN: properties.EA, bendingStiffnessAboutChordMNm2: properties.EIChord, bendingStiffnessAboutNormalMNm2: properties.EINormal, bendingProductStiffnessMNm2: properties.product, torsionalStiffnessGJNm2: properties.GJ };
}

function stationSection(model: StructuralGeometryModel, station: StructuralStationLoad, request: StructuralBeamAnalysisRequest, materials: Map<string, ResolvedIsotropicMaterial>): { section: StructuralSectionProperties; elasticPositionM: VortexVector3 } | string {
  const evaluated = evaluateWingBoxStation(model, request.design, request.structuralMaterials, station.spanPositionM, request.airfoilLibrary);
  if (!evaluated.valid || !evaluated.section) return `Structural station ${station.stationId} is invalid: ${evaluated.errors.join(' ')}`;
  if (evaluated.section.torsionalStiffnessNm2 === undefined) return `Structural station ${station.stationId} has no supported torsional stiffness.`;
  const neutral = evaluated.section.elasticNeutralAxisM;
  const elasticPosition: VortexVector3 = [neutral[0], station.applicationPositionM[1], neutral[1]];
  if (!vectorFinite(elasticPosition) || !materials.size) return `Structural station ${station.stationId} has invalid elastic-axis data.`;
  return { section: evaluated.section, elasticPositionM: elasticPosition };
}

function branchAppliedWrench(stations: readonly StructuralStationLoad[], referencePointM: VortexVector3): StructuralBeamWrench { return stations.reduce((total, station) => addWrench(total, crossWrench(referencePointM, station.applicationPositionM, station.forceN, station.equivalentCoupleNm)), emptyWrench()); }

function branchAssembly(branchId: StructuralBranchId, request: StructuralBeamAnalysisRequest, materials: Map<string, ResolvedIsotropicMaterial>, integrationOrder: 2 | 3): BranchAssembly | string {
  const branch = request.sourceLoadCase.branches[branchId]; const model = request.structuralModels[branchId];
  if (branch.structuralModelId !== model.id || branch.stationLoads.length !== model.stations.length || branch.stationLoads.some((station, index) => station.spanPositionM !== model.stations[index]?.spanPositionM)) return `${branchId} load-case stations do not match the requested structural model.`;
  const nodes: BeamNode[] = [];
  for (const station of branch.stationLoads) {
    const section = stationSection(model, station, request, materials); if (typeof section === 'string') return `${branchId}: ${section}`;
    nodes.push({ load: station, section: section.section, referencePositionM: [...station.applicationPositionM], elasticPositionM: section.elasticPositionM });
  }
  if (nodes.length < 2) return `${branchId} structural branch requires at least two nodes.`;
  const elements: ElementAssembly[] = [];
  for (let index = 0; index < nodes.length - 1; index += 1) { const element = buildElement(nodes[index], nodes[index + 1], index, integrationOrder); if (typeof element === 'string') return `${branchId}: ${element}`; elements.push(element); }
  const size = nodes.length * dofPerNode; const stiffness = matrix(size); const load = new Float64Array(size);
  for (const element of elements) for (let row = 0; row < 12; row += 1) for (let column = 0; column < 12; column += 1) { const globalRow = (row < 6 ? element.start : element.end) * 6 + row % 6; const globalColumn = (column < 6 ? element.start : element.end) * 6 + column % 6; stiffness[globalRow * size + globalColumn] += element.globalK[row * 12 + column]; }
  for (const node of nodes) { const offset = nodes.indexOf(node) * 6; addToVector(load, offset, node.load.forceN); const momentAtElastic = addVector3(node.load.equivalentCoupleNm, crossVector3(subtractVector3(node.referencePositionM, node.elasticPositionM), node.load.forceN)); addToVector(load, offset + 3, momentAtElastic); }
  const characteristicLength = Math.max(1, nodes[nodes.length - 1].elasticPositionM.reduce((sum, value, index) => Math.max(sum, Math.abs(value - nodes[0].elasticPositionM[index])), 0)); const rotationScalePerM = 1 / characteristicLength;
  const scales = new Float64Array(size); for (let index = 0; index < size; index += 1) scales[index] = index % 6 < 3 ? 1 : rotationScalePerM;
  const freeCount = size - 6; const scaledMatrix = matrix(freeCount); const scaledLoad = new Float64Array(freeCount);
  for (let row = 0; row < freeCount; row += 1) { const globalRow = row + 6; scaledLoad[row] = scales[globalRow] * load[globalRow]; for (let column = 0; column < freeCount; column += 1) { const globalColumn = column + 6; scaledMatrix[row * freeCount + column] = scales[globalRow] * stiffness[globalRow * size + globalColumn] * scales[globalColumn]; } }
  const solved = solveLinearSystem(scaledMatrix, scaledLoad); const numerical: StructuralBeamNumericalDiagnostics = { matrixSize: freeCount, freeDofCount: freeCount, dofScaleRotationPerM: rotationScalePerM, solverStatus: solved.status, solverMessages: [...solved.messages], absoluteResidualInfinity: solved.diagnostics?.absoluteResidualInfinity ?? Number.NaN, relativeBackwardError: solved.diagnostics?.relativeBackwardError ?? Number.NaN, minimumRelativePivot: solved.diagnostics?.minimumRelativePivot, pivotGrowth: solved.diagnostics?.pivotGrowth, factorizationMs: solved.diagnostics?.factorizationMs, solutionMs: solved.diagnostics?.solutionMs };
  if (!solved.solution) return `${branchId}: structural stiffness solve failed: ${solved.messages.join('; ')}`;
  const displacement = new Float64Array(size); for (let index = 0; index < freeCount; index += 1) displacement[index + 6] = scales[index + 6] * solved.solution[index];
  const reaction = subtractVector(matrixVector(stiffness, displacement, size), load); const fullResidual = matrixVector(stiffness, displacement, size); let freeResidualNorm = 0; let freeLoadScale = 1; for (let index = 6; index < size; index += 1) { freeResidualNorm = Math.max(freeResidualNorm, Math.abs(fullResidual[index] - load[index])); freeLoadScale = Math.max(freeLoadScale, Math.abs(load[index])); }
  const elementNodalForces = Array.from({ length: nodes.length }, () => new Float64Array(6)); const endResultants: StructuralBeamEndResultant[] = []; let energyJ = 0; let maxElementSymmetry = 0;
  for (const element of elements) {
    const globalElementDisplacement = new Float64Array(12); for (let component = 0; component < 6; component += 1) { globalElementDisplacement[component] = displacement[element.start * 6 + component]; globalElementDisplacement[component + 6] = displacement[element.end * 6 + component]; }
    const localDisplacement = transformVector(element.transform, globalElementDisplacement); const localEndForce = matrixVector(element.localK, localDisplacement, 12); const startForce = vectorFromMatrix(localEndForce, 0); const endForce = vectorFromMatrix(localEndForce, 6); const startMoment = vectorFromMatrix(localEndForce, 3); const endMoment = vectorFromMatrix(localEndForce, 9);
    const globalStart = globalVector(startForce, element.frame); const globalEnd = globalVector(endForce, element.frame); const globalStartMoment = globalVector(startMoment, element.frame); const globalEndMoment = globalVector(endMoment, element.frame); addToVector(elementNodalForces[element.start], 0, globalStart); addToVector(elementNodalForces[element.start], 3, globalStartMoment); addToVector(elementNodalForces[element.end], 0, globalEnd); addToVector(elementNodalForces[element.end], 3, globalEndMoment);
    endResultants.push(localResultant(element, startForce, startMoment, nodes[element.start], 'start'), localResultant(element, endForce, endMoment, nodes[element.end], 'end')); energyJ += 0.5 * dot4(Array.from(localDisplacement), Array.from(localEndForce)); maxElementSymmetry = Math.max(maxElementSymmetry, stiffnessSymmetryError(element.localK, 12), stiffnessSymmetryError(element.globalK, 12));
  }
  let interfaceResidualNorm = 0; for (let index = 1; index < nodes.length - 1; index += 1) { const nodalResidual = new Float64Array(6); for (let component = 0; component < 6; component += 1) nodalResidual[component] = elementNodalForces[index][component] - load[index * 6 + component]; interfaceResidualNorm = Math.max(interfaceResidualNorm, ...Array.from(nodalResidual, Math.abs)); }
  let externalWorkJ = 0; for (let index = 0; index < size; index += 1) externalWorkJ += displacement[index] * load[index]; const energyResidualJ = Math.abs(2 * energyJ - externalWorkJ); const appliedWrench = branchAppliedWrench(branch.stationLoads, request.sourceLoadCase.referencePointM);
  return { branchId, model, nodes, elements, stiffness, load, referencePointM: [...request.sourceLoadCase.referencePointM], appliedWrench, displacement, reaction, numerical, freeResidualNorm, normalizedFreeResidual: freeResidualNorm / freeLoadScale, interfaceResidualNorm, energyJ, externalWorkJ, energyResidualJ, maxStiffnessSymmetryError: maxElementSymmetry, endResultants } as BranchAssembly & { normalizedFreeResidual: number };
}

function branchResult(assembly: BranchAssembly & { normalizedFreeResidual: number }, request: StructuralBeamAnalysisRequest): StructuralBeamBranchResult {
  const nodeFrames: StructuralBeamFrame[] = assembly.elements.map((element) => element.frame); const nodes = assembly.nodes.map((node, index) => { const frame = index === 0 ? nodeFrames[0] : nodeFrames[Math.min(index - 1, nodeFrames.length - 1)]; const displacement = vectorFromMatrix(assembly.displacement, index * 6); const rotation = vectorFromMatrix(assembly.displacement, index * 6 + 3); const refToElastic = subtractVector3(node.referencePositionM, node.elasticPositionM); const referenceDisplacement = addVector3(displacement, crossVector3(rotation, refToElastic)); const deformed = addVector3(node.referencePositionM, referenceDisplacement); const localDisp = localVector(displacement, frame); const localRotation = localVector(rotation, frame); return { id: node.load.stationId, branchId: node.load.branchId, index, spanPositionM: node.load.spanPositionM, referenceAxisPositionM: [...node.referencePositionM], elasticAxisPositionM: [...node.elasticPositionM], frame: node.load.frame, beamFrame: frame, section: node.section, displacementGlobalM: displacement, rotationGlobalRad: rotation, localDisplacementM: { axial: localDisp[0], normal: localDisp[1], chordwise: localDisp[2] }, localRotationRad: { torsion: localRotation[0], aboutNormal: localRotation[1], aboutChord: localRotation[2] }, deformedReferenceAxisPositionM: deformed } satisfies StructuralBeamNodeResult; });
  const rootForce = vectorFromMatrix(assembly.reaction, 0); const rootMomentAtRoot = vectorFromMatrix(assembly.reaction, 3); const rootReaction = { forceN: rootForce, momentNmAboutReference: addVector3(crossVector3(subtractVector3(assembly.nodes[0].elasticPositionM, request.sourceLoadCase.referencePointM), rootForce), rootMomentAtRoot) }; const tip = nodes.at(-1)!; const tipDeflectionM = Math.hypot(tip.localDisplacementM.normal, tip.localDisplacementM.chordwise); const tipRotationRad = magnitudeVector3(tip.rotationGlobalRad); const tipTwistRad = tip.localRotationRad.torsion; let maximumDisplacementM = 0; let maximumDisplacementNodeId = nodes[0].id; for (const node of nodes) { const displacement = magnitudeVector3(subtractVector3(node.deformedReferenceAxisPositionM, node.referenceAxisPositionM)); if (displacement > maximumDisplacementM) { maximumDisplacementM = displacement; maximumDisplacementNodeId = node.id; } }
  const elements: StructuralBeamElementResult[] = assembly.elements.map((element) => { const energy = endResultantEnergy(element, assembly); return { id: element.id, branchId: assembly.branchId, startNodeId: assembly.nodes[element.start].load.stationId, endNodeId: assembly.nodes[element.end].load.stationId, lengthM: element.lengthM, frame: element.frame, axialStiffnessEAN: element.axialStiffnessEAN, bendingStiffnessAboutChordMNm2: element.bendingStiffnessAboutChordMNm2, bendingStiffnessAboutNormalMNm2: element.bendingStiffnessAboutNormalMNm2, bendingProductStiffnessMNm2: element.bendingProductStiffnessMNm2, torsionalStiffnessGJNm2: element.torsionalStiffnessGJNm2, localStiffnessMatrix: Array.from(element.localK), globalStiffnessMatrix: Array.from(element.globalK), stiffnessSymmetryError: Math.max(stiffnessSymmetryError(element.localK, 12), stiffnessSymmetryError(element.globalK, 12)), positiveStrainEnergy: energy >= -tolerance, strainEnergyJ: energy }; });
  return { branchId: assembly.branchId, structuralModelId: assembly.model.id, boundaryCondition: 'fixed-root-cantilever-port-starboard', nodes, elements, endResultants: assembly.endResultants, appliedWrench: assembly.appliedWrench, rootReaction, tipDeflectionM, tipRotationRad, tipTwistRad, maximumDisplacementM, maximumDisplacementNodeId };
}

function endResultantEnergy(element: ElementAssembly, assembly: BranchAssembly): number { const q = new Float64Array(12); for (let component = 0; component < 6; component += 1) { q[component] = assembly.displacement[element.start * 6 + component]; q[component + 6] = assembly.displacement[element.end * 6 + component]; } const localDisplacement = transformVector(element.transform, q); return 0.5 * dot4(Array.from(localDisplacement), Array.from(matrixVector(element.localK, localDisplacement, 12))); }

function sourceProfileCoverage(request: StructuralBeamAnalysisRequest): StructuralBeamAnalysisResult['sourceProfileCoverage'] {
  if (request.sourceLoadCase.loadSelection === 'inviscid-only') return 'not-requested';
  return request.sourceLoadCase.diagnostics.unsupportedCoverage || request.sourceLoadCase.status === 'partial' ? 'partial' : request.sourceLoadCase.status === 'valid' ? 'complete' : 'unsupported';
}

function emptyResult(request: StructuralBeamAnalysisRequest, status: 'invalid' | 'stale', warnings: string[]): StructuralBeamAnalysisResult { const emptyBranch = (branchId: StructuralBranchId): StructuralBeamBranchResult => ({ branchId, structuralModelId: request.structuralModels[branchId].id, boundaryCondition: 'fixed-root-cantilever-port-starboard', nodes: [], elements: [], endResultants: [], appliedWrench: emptyWrench(), rootReaction: emptyWrench(), tipDeflectionM: 0, tipRotationRad: 0, tipTwistRad: 0, maximumDisplacementM: 0, maximumDisplacementNodeId: '' }); return { modelVersion: 1, analysisId: request.analysisId, status, structuralRevision: request.structuralRevision, materialRevision: request.materialRevision, sourceLoadCaseId: request.sourceLoadCase.loadCaseId, sourceLoadCaseRevision: request.sourceLoadCaseRevision, sourceResultId: request.sourceLoadCase.sourceResultId, sourceLoadSelection: request.sourceLoadCase.loadSelection, sourceProfileCoverage: sourceProfileCoverage(request), sourceGeometryRevision: request.sourceLoadCase.sourceGeometryRevision, sourceMeshRevision: request.sourceLoadCase.sourceMeshRevision, sourceProvenance: request.sourceLoadCase.sourceProvenance, boundaryCondition: 'fixed-root-cantilever-port-starboard', discretization: { nodeCountPerBranch: 0, elementCountPerBranch: 0, integrationOrder: request.integrationOrder ?? defaultIntegrationOrder, degreesOfFreedomPerNode: 6, totalFreeDegreesOfFreedom: 0 }, branches: { port: emptyBranch('port'), starboard: emptyBranch('starboard') }, diagnostics: { equilibrium: { appliedWrench: emptyWrench(), rootReactionWrench: emptyWrench(), forceResidualN: [0, 0, 0], momentResidualNm: [0, 0, 0], forceResidualNormN: 0, momentResidualNormNm: 0, forceScaleN: 1, momentScaleNm: 1, normalizedForceResidual: 0, normalizedMomentResidual: 0, freeDofResidualNorm: 0, normalizedFreeDofResidual: 0, interfaceEquilibriumResidualNorm: 0, stiffnessSymmetryError: 0, elasticStrainEnergyJ: 0, externalWorkJ: 0, energyResidualJ: 0, energyConsistencyValid: false, nonnegativeEnergy: false, numericalSolutionValid: false }, numerical: { matrixSize: 0, freeDofCount: 0, dofScaleRotationPerM: 0, solverStatus: 'invalid', solverMessages: warnings, absoluteResidualInfinity: 0, relativeBackwardError: 0 } }, warnings, limitations: ['No structural response is available for invalid or stale inputs.'], assumptions: [] }; }

export function analyzeStructuralBeam(request: StructuralBeamAnalysisRequest): StructuralBeamAnalysisResult {
  const warnings: string[] = []; const errors: string[] = []; const integrationOrder = request.integrationOrder ?? defaultIntegrationOrder; const maximumNodes = request.maximumNodesPerBranch ?? defaultMaximumNodes;
  if (!request.analysisId.trim()) errors.push('Structural analysis id must be nonempty.');
  if (!Number.isInteger(request.sourceLoadCaseRevision) || request.sourceLoadCaseRevision < 0 || !Number.isInteger(request.structuralRevision) || request.structuralRevision < 0 || !Number.isInteger(request.materialRevision) || request.materialRevision < 0) errors.push('Structural, material and source load-case revisions must be nonnegative integers.');
  const partialLoadCase = request.sourceLoadCase.status === 'partial';
  if (request.sourceLoadCase.status === 'invalid' || request.sourceLoadCase.status === 'stale' || !request.sourceLoadCase.diagnostics.mappingValid || request.sourceLoadCase.diagnostics.unmappedContributionCount || request.sourceLoadCase.diagnostics.rejectedContributionCount) errors.push('Structural analysis requires a non-invalid M8.2 load case with valid conservation diagnostics.');
  if (partialLoadCase) warnings.push('The M8.2 load case has partial source coverage; the beam response retains that limitation and is reported with warning status.');
  if (request.sourceLoadCase.sourceGeometryRevision !== request.design.revision || request.sourceLoadCase.sourceMeshRevision !== request.design.revision) errors.push('Structural source load case is stale relative to the authoritative design revision.');
  if (request.sourceLoadCase.structuralRevision !== request.structuralRevision) errors.push('Structural source load case revision does not match the requested structural revision.');
  if (integrationOrder !== 2 && integrationOrder !== 3) errors.push('Beam integration order must be 2 or 3.');
  let materials: ReturnType<typeof materialMap>;
  try { materials = materialMap(request.structuralMaterials); } catch (error) { errors.push(error instanceof Error ? error.message : 'Structural material map is invalid.'); materials = new Map(); }
  for (const branchId of ['port', 'starboard'] as const) { const model = request.structuralModels[branchId]; const branch = request.sourceLoadCase.branches[branchId]; if (!model || model.spanSide !== branchId) errors.push(`${branchId} structural model is missing or has the wrong branch orientation.`); else if (model.parentGeometryRevision !== request.design.revision) errors.push(`${branchId} structural model is stale relative to the authoritative design revision.`); else if (branch.stationLoads.length > maximumNodes) errors.push(`${branchId} structural mesh exceeds the ${maximumNodes}-node limit.`); }
  if (errors.length) { const stale = errors.some((error) => /stale|revision/i.test(error)); return emptyResult(request, stale ? 'stale' : 'invalid', [...warnings, ...errors]); }
  const assemblies: Record<StructuralBranchId, BranchAssembly & { normalizedFreeResidual: number }> = {} as Record<StructuralBranchId, BranchAssembly & { normalizedFreeResidual: number }>;
  for (const branchId of ['port', 'starboard'] as const) { const assembly = branchAssembly(branchId, request, materials, integrationOrder); if (typeof assembly === 'string') return emptyResult(request, 'invalid', [...warnings, assembly]); assemblies[branchId] = assembly; warnings.push(...assembly.numerical.solverMessages); if (assembly.numerical.solverStatus === 'warning') warnings.push(`${branchId} structural solve returned a numerical warning.`); }
  const branches = { port: branchResult(assemblies.port, request), starboard: branchResult(assemblies.starboard, request) }; const applied = addWrench(assemblies.port.appliedWrench, assemblies.starboard.appliedWrench); const rootReaction = addWrench(branches.port.rootReaction, branches.starboard.rootReaction); const forceResidual = addVector3(applied.forceN, rootReaction.forceN); const momentResidual = addVector3(applied.momentNmAboutReference, rootReaction.momentNmAboutReference); const forceScale = Math.max(1, vectorNorm(applied.forceN)); const momentScale = Math.max(1, vectorNorm(applied.momentNmAboutReference)); const energy = assemblies.port.energyJ + assemblies.starboard.energyJ; const work = assemblies.port.externalWorkJ + assemblies.starboard.externalWorkJ; const energyResidual = Math.abs(2 * energy - work); const energyScale = Math.max(1, Math.abs(2 * energy), Math.abs(work)); const maxDisplacement = Math.max(branches.port.maximumDisplacementM, branches.starboard.maximumDisplacementM); const maxRotation = Math.max(branches.port.tipRotationRad, branches.starboard.tipRotationRad); const branchLength = Math.max(assemblies.port.nodes.at(-1)!.load.spanPositionM, assemblies.starboard.nodes.at(-1)!.load.spanPositionM); if (maxDisplacement / Math.max(branchLength, 1e-12) > smallDeformationRatio) warnings.push('Maximum displacement exceeds 10% of the structural branch length; small-deformation applicability is exceeded.'); if (maxRotation > smallDeformationRotationRad) warnings.push('Maximum rotation exceeds 0.1 rad; small-rotation applicability is exceeded.');
  const numerical = assemblies.port.numerical.solverStatus === 'warning' || assemblies.starboard.numerical.solverStatus === 'warning' ? assemblies.port.numerical.solverStatus === 'warning' ? assemblies.port.numerical : assemblies.starboard.numerical : assemblies.port.numerical; const equilibrium: StructuralBeamEquilibriumDiagnostics = { appliedWrench: applied, rootReactionWrench: rootReaction, forceResidualN: forceResidual, momentResidualNm: momentResidual, forceResidualNormN: vectorNorm(forceResidual), momentResidualNormNm: vectorNorm(momentResidual), forceScaleN: forceScale, momentScaleNm: momentScale, normalizedForceResidual: vectorNorm(forceResidual) / forceScale, normalizedMomentResidual: vectorNorm(momentResidual) / momentScale, freeDofResidualNorm: Math.max(assemblies.port.freeResidualNorm, assemblies.starboard.freeResidualNorm), normalizedFreeDofResidual: Math.max(assemblies.port.normalizedFreeResidual, assemblies.starboard.normalizedFreeResidual), interfaceEquilibriumResidualNorm: Math.max(assemblies.port.interfaceResidualNorm, assemblies.starboard.interfaceResidualNorm), stiffnessSymmetryError: Math.max(assemblies.port.maxStiffnessSymmetryError, assemblies.starboard.maxStiffnessSymmetryError), elasticStrainEnergyJ: energy, externalWorkJ: work, energyResidualJ: energyResidual, energyConsistencyValid: energyResidual <= 1e-9 * energyScale, nonnegativeEnergy: energy >= -tolerance, numericalSolutionValid: false };
  equilibrium.numericalSolutionValid = equilibriumNumericallyValid(forceResidual, momentResidual, equilibrium, numerical);
  const status: StructuralBeamAnalysisResult['status'] = equilibrium.numericalSolutionValid && equilibrium.energyConsistencyValid && equilibrium.nonnegativeEnergy ? warnings.length ? 'warning' : 'valid' : 'invalid'; const totalNodes = branches.port.nodes.length; return { modelVersion: 1, analysisId: request.analysisId, status, structuralRevision: request.structuralRevision, materialRevision: request.materialRevision, sourceLoadCaseId: request.sourceLoadCase.loadCaseId, sourceLoadCaseRevision: request.sourceLoadCaseRevision, sourceResultId: request.sourceLoadCase.sourceResultId, sourceLoadSelection: request.sourceLoadCase.loadSelection, sourceProfileCoverage: sourceProfileCoverage(request), sourceGeometryRevision: request.sourceLoadCase.sourceGeometryRevision, sourceMeshRevision: request.sourceLoadCase.sourceMeshRevision, sourceProvenance: request.sourceLoadCase.sourceProvenance, boundaryCondition: 'fixed-root-cantilever-port-starboard', discretization: { nodeCountPerBranch: totalNodes, elementCountPerBranch: Math.max(0, totalNodes - 1), integrationOrder, degreesOfFreedomPerNode: 6, totalFreeDegreesOfFreedom: assemblies.port.numerical.freeDofCount + assemblies.starboard.numerical.freeDofCount }, branches, diagnostics: { equilibrium, numerical }, warnings, limitations: ['Linear Euler–Bernoulli beam response only; transverse shear deformation, warping torsion, shells, solids, joints, attachment flexibility and geometric nonlinearity are excluded.', 'The fixed-root condition does not represent fuselage flexibility, root fittings or aircraft-level equilibrium.', 'No stress, failure criterion, margin, buckling, fatigue, optimization, gravity, inertia, maneuver or aeroelastic calculation is included.', 'The response is not independent physical validation of the illustrative wing-box geometry or material properties.'], assumptions: ['Small displacement and small rotation linear elasticity are assumed.', 'The M8.1 elastic neutral axis is used as the beam reference line; its section bending product is retained in the element constitutive matrix.', 'M8.2 station forces are applied once at each node; station equivalent couples are translated from the M8.2 reference axis to the elastic neutral axis and are not reconstructed from aerodynamic coefficients.', 'Saint-Venant torsion with the supplied M8.1 GJ is used; shear-center offsets are not inferred.'] };
}

function equilibriumNumericallyValid(forceResidual: VortexVector3, momentResidual: VortexVector3, equilibrium: StructuralBeamEquilibriumDiagnostics, numerical: StructuralBeamNumericalDiagnostics): boolean { return vectorNorm(forceResidual) <= 1e-9 * equilibrium.forceScaleN && vectorNorm(momentResidual) <= 1e-9 * equilibrium.momentScaleNm && equilibrium.freeDofResidualNorm <= 1e-8 * Math.max(1, equilibrium.forceScaleN, equilibrium.momentScaleNm) && equilibrium.interfaceEquilibriumResidualNorm <= 1e-8 * Math.max(1, equilibrium.forceScaleN, equilibrium.momentScaleNm) && equilibrium.stiffnessSymmetryError <= 1e-10 && numerical.solverStatus !== 'invalid' && numerical.solverStatus !== 'failed'; }
