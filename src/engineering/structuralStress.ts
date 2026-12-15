import { materialMap, type ResolvedIsotropicMaterial } from './structuralMaterials';
import { evaluateWingBoxStation, type StructuralWingBoxMember } from './structuralWingBox';
import type { VortexVector3 } from '../domain/vortexElements';
import type { StructuralBeamEndResultant } from '../domain/structuralBeam';
import type {
  StructuralBucklingPanelInput, StructuralBucklingPanelResult, StructuralStressAnalysisRequest,
  StructuralStressAnalysisResult, StructuralStressAvailability, StructuralStressBranchResult, StructuralStressComponent, StructuralStressCriticalLocation,
  StructuralStressFailureCheck, StructuralStressFailureMode, StructuralStressMemberSummary, StructuralStressSample,
} from '../domain/structuralStress';
import type { StructuralSectionProperties } from './structuralSections';
import type { IsotropicStructuralMaterial } from '../domain/structures';

const tolerance = 1e-10;
const resultantTolerance = 1e-8;
const finite = (value: number): boolean => Number.isFinite(value);
const vectorMagnitude = (value: VortexVector3): number => Math.hypot(value[0], value[1], value[2]);

type DetailedStation = ReturnType<typeof evaluateWingBoxStation> & { members: StructuralWingBoxMember[]; walls: NonNullable<ReturnType<typeof evaluateWingBoxStation>['walls']> };
type RecoveredCurvature = { axialStrain: number; curvatureAboutChordPerM: number; curvatureAboutNormalPerM: number };
export type NormalStressRecovery = RecoveredCurvature & { axialContributionPa: number; bendingAboutChordContributionPa: number; bendingAboutNormalContributionPa: number; normalPa: number };

function emptyBranch(branchId: 'port' | 'starboard'): StructuralStressBranchResult { return { branchId, samples: [], memberSummaries: [] }; }

function detailAt(request: StructuralStressAnalysisRequest, branchId: 'port' | 'starboard', spanPositionM: number): DetailedStation | string {
  const evaluated = evaluateWingBoxStation(request.structuralModels[branchId], request.design, request.structuralMaterials, spanPositionM);
  if (!evaluated.valid || !evaluated.section || !evaluated.members || !evaluated.walls) return `Structural station at ${spanPositionM} m on ${branchId} cannot provide detailed M8.1 member geometry: ${evaluated.errors.join(' ')}`;
  return evaluated as DetailedStation;
}

function curvatureFromResultant(section: StructuralSectionProperties, resultant: StructuralBeamEndResultant): RecoveredCurvature | string {
  const EA = section.axialStiffnessEAN;
  const EIChord = section.bendingStiffness.aboutXMNm2;
  const EINormal = section.bendingStiffness.aboutZNm2;
  const product = section.bendingStiffness.productXZNm2;
  const determinant = EIChord * EINormal - product ** 2;
  if (![EA, EIChord, EINormal, product, determinant].every(finite) || EA <= 0 || EIChord <= 0 || EINormal <= 0 || determinant <= tolerance) return 'Section stiffness is invalid or not positive definite for stress recovery.';
  const momentAboutChord = resultant.bendingMomentAboutChordNm;
  const momentAboutNormal = resultant.bendingMomentAboutNormalNm;
  return {
    axialStrain: resultant.axialForceN / EA,
    curvatureAboutChordPerM: (EINormal * momentAboutChord + product * momentAboutNormal) / determinant,
    curvatureAboutNormalPerM: (product * momentAboutChord + EIChord * momentAboutNormal) / determinant,
  };
}

export function recoverNormalStressAtPoint(section: StructuralSectionProperties, material: Pick<IsotropicStructuralMaterial, 'youngsModulusPa'>, evaluationPointM: readonly [number, number], resultant: Pick<StructuralBeamEndResultant, 'axialForceN' | 'bendingMomentAboutChordNm' | 'bendingMomentAboutNormalNm'>): NormalStressRecovery | { valid: false; error: string } {
  const curvature = curvatureFromResultant(section, resultant as StructuralBeamEndResultant);
  if (typeof curvature === 'string') return { valid: false, error: curvature };
  const [neutralX, neutralZ] = section.elasticNeutralAxisM;
  const dx = evaluationPointM[0] - neutralX;
  const dz = evaluationPointM[1] - neutralZ;
  const axialContributionPa = material.youngsModulusPa * curvature.axialStrain;
  const bendingAboutChordContributionPa = -material.youngsModulusPa * curvature.curvatureAboutChordPerM * dz;
  const bendingAboutNormalContributionPa = material.youngsModulusPa * curvature.curvatureAboutNormalPerM * dx;
  return { ...curvature, axialContributionPa, bendingAboutChordContributionPa, bendingAboutNormalContributionPa, normalPa: axialContributionPa + bendingAboutChordContributionPa + bendingAboutNormalContributionPa };
}

export function recoverClosedCellTorsionalShearStress(torqueNm: number, enclosedMedianAreaM2: number, wallThicknessM: number): { valid: boolean; shearFlowNPerM?: number; shearStressPa?: number; error?: string } {
  if (![torqueNm, enclosedMedianAreaM2, wallThicknessM].every(finite) || enclosedMedianAreaM2 <= 0 || wallThicknessM <= 0) return { valid: false, error: 'Closed-cell torsion requires finite positive area and wall thickness.' };
  const shearFlowNPerM = torqueNm / (2 * enclosedMedianAreaM2);
  return { valid: true, shearFlowNPerM, shearStressPa: shearFlowNPerM / wallThicknessM };
}

export function calculateElasticPlateBucklingStress(youngsModulusPa: number, poissonRatio: number, bucklingCoefficient: number, thicknessM: number, widthM: number): { valid: boolean; criticalStressPa?: number; error?: string } {
  if (![youngsModulusPa, poissonRatio, bucklingCoefficient, thicknessM, widthM].every(finite) || youngsModulusPa <= 0 || poissonRatio <= -1 || poissonRatio >= 0.5 || bucklingCoefficient <= 0 || thicknessM <= 0 || widthM <= 0) return { valid: false, error: 'Plate buckling inputs are invalid or outside the isotropic elastic domain.' };
  return { valid: true, criticalStressPa: bucklingCoefficient * Math.PI ** 2 * youngsModulusPa / (12 * (1 - poissonRatio ** 2)) * (thicknessM / widthM) ** 2 };
}

export function screenStructuralFailure(mode: StructuralStressFailureMode, demand: number, allowablePa: number | undefined, requiredSafetyFactor = 1): StructuralStressFailureCheck { return calculateCheck(mode, demand, allowablePa, requiredSafetyFactor); }

function wallPoints(member: StructuralWingBoxMember): Array<readonly [number, number]> {
  if (member.kind === 'boom' || !member.startM || !member.endM) return [member.centerM];
  return [member.startM, member.centerM, member.endM];
}

function torsionalStress(member: StructuralWingBoxMember, station: DetailedStation, torqueNm: number): { status: StructuralStressAvailability; valuePa?: number; warning?: string } {
  if (member.kind !== 'thin-wall' || !member.thicknessM || !finite(station.enclosedMedianAreaM2) || station.enclosedMedianAreaM2 <= tolerance) return { status: 'unsupported', warning: 'Saint-Venant wall shear is unavailable at boom members or without a valid single-cell median area.' };
  const valuePa = torqueNm / (2 * station.enclosedMedianAreaM2 * member.thicknessM);
  return finite(valuePa) ? { status: 'supported', valuePa } : { status: 'not-available', warning: 'Torsional shear calculation produced a non-finite value.' };
}

function unavailable(warning: string): { status: 'unsupported'; warning: string } { return { status: 'unsupported', warning }; }

function calculateCheck(mode: StructuralStressFailureMode, demand: number, allowablePa: number | undefined, requiredSafetyFactor: number): StructuralStressFailureCheck {
  if (!finite(demand) || demand < 0) return { mode, status: 'invalid', demand, requiredSafetyFactor, warning: 'Failure demand is invalid.' };
  if (demand <= tolerance) return { mode, status: 'zero-demand', demand, allowablePa, requiredSafetyFactor, utilization: 0 };
  if (allowablePa === undefined) return { mode, status: 'unavailable', demand, requiredSafetyFactor, warning: 'The required material allowable is unavailable; no factor or margin is inferred.' };
  if (!finite(allowablePa) || allowablePa <= 0) return { mode, status: 'invalid', demand, allowablePa, requiredSafetyFactor, warning: 'Material allowable must be positive and finite.' };
  const utilization = demand / allowablePa;
  const rawFactorOfSafety = allowablePa / demand;
  const rawMarginOfSafety = rawFactorOfSafety - 1;
  return { mode, status: 'evaluated', demand, allowablePa, utilization, rawFactorOfSafety, rawMarginOfSafety, requiredSafetyFactor, factorOfSafety: rawFactorOfSafety, marginOfSafety: rawFactorOfSafety / requiredSafetyFactor - 1 };
}

function allowables(material: ResolvedIsotropicMaterial) { return { tensileYieldPa: material.tensileYieldStrengthPa, compressiveYieldPa: material.compressiveYieldStrengthPa, shearAllowablePa: material.shearAllowablePa, ultimateTensileStrengthPa: material.ultimateTensileStrengthPa, ultimateCompressiveStrengthPa: material.ultimateCompressiveStrengthPa }; }

function criticalCheck(checks: readonly StructuralStressFailureCheck[]): StructuralStressFailureCheck | undefined {
  return checks.filter((check) => check.status === 'evaluated' && check.utilization !== undefined).sort((a, b) => (b.utilization ?? 0) - (a.utilization ?? 0))[0];
}

function memberResultantContribution(member: StructuralWingBoxMember, material: ResolvedIsotropicMaterial, section: StructuralSectionProperties, strain: RecoveredCurvature): { forceN: number; momentAboutChordNm: number; momentAboutNormalNm: number } {
  const [x, z] = member.centerM;
  const [neutralX, neutralZ] = section.elasticNeutralAxisM;
  const dx = x - neutralX;
  const dz = z - neutralZ;
  const A = member.areaM2;
  const inertia = member.centroidalInertiaM4;
  const E = material.youngsModulusPa;
  const axial = E * A * strain.axialStrain;
  const forceN = axial - E * strain.curvatureAboutChordPerM * A * dz + E * strain.curvatureAboutNormalPerM * A * dx;
  const integralZ2 = inertia.IxxM4 + A * dz ** 2;
  const integralX2 = inertia.IzzM4 + A * dx ** 2;
  const integralXZ = inertia.IxzM4 + A * dx * dz;
  const momentAboutChordNm = -E * strain.axialStrain * A * dz + E * strain.curvatureAboutChordPerM * integralZ2 - E * strain.curvatureAboutNormalPerM * integralXZ;
  const momentAboutNormalNm = E * strain.axialStrain * A * dx - E * strain.curvatureAboutChordPerM * integralXZ + E * strain.curvatureAboutNormalPerM * integralX2;
  return { forceN, momentAboutChordNm, momentAboutNormalNm };
}

export function recoverMemberStressResultants(members: readonly StructuralWingBoxMember[], materials: Map<string, ResolvedIsotropicMaterial>, section: StructuralSectionProperties, strain: RecoveredCurvature): { forceN: number; momentAboutChordNm: number; momentAboutNormalNm: number } {
  return members.reduce((sum, member) => {
    const material = materials.get(member.materialId);
    if (!material) return sum;
    const contribution = memberResultantContribution(member, material, section, strain);
    return { forceN: sum.forceN + contribution.forceN, momentAboutChordNm: sum.momentAboutChordNm + contribution.momentAboutChordNm, momentAboutNormalNm: sum.momentAboutNormalNm + contribution.momentAboutNormalNm };
  }, { forceN: 0, momentAboutChordNm: 0, momentAboutNormalNm: 0 });
}

function makeSample(request: StructuralStressAnalysisRequest, materials: Map<string, ResolvedIsotropicMaterial>, branchId: 'port' | 'starboard', resultant: StructuralBeamEndResultant, station: DetailedStation, member: StructuralWingBoxMember, point: readonly [number, number], strain: RecoveredCurvature): StructuralStressSample {
  const material = materials.get(member.materialId);
  if (!material) throw new RangeError(`Stress member ${member.id} references unknown material ${member.materialId}.`);
  const [neutralX, neutralZ] = station.section!.elasticNeutralAxisM;
  const dx = point[0] - neutralX;
  const dz = point[1] - neutralZ;
  const axialContributionPa = material.youngsModulusPa * strain.axialStrain;
  const bendingAboutChordContributionPa = -material.youngsModulusPa * strain.curvatureAboutChordPerM * dz;
  const bendingAboutNormalContributionPa = material.youngsModulusPa * strain.curvatureAboutNormalPerM * dx;
  const normalPa = axialContributionPa + bendingAboutChordContributionPa + bendingAboutNormalContributionPa;
  const torsionalShear = torsionalStress(member, station, resultant.torsionalMomentNm);
  const transverseShear: StructuralStressComponent = unavailable('Transverse shear flow is not recovered for the mixed/asymmetric thin-walled wing-box representation; VQ/It is not applied indiscriminately.');
  const unavailableQuantities: string[] = [];
  if (transverseShear.status !== 'supported') unavailableQuantities.push('transverse shear stress');
  if (torsionalShear.status !== 'supported') unavailableQuantities.push('torsional shear stress at this member');
  const warnings: string[] = [];
  if (transverseShear.warning) warnings.push(transverseShear.warning);
  if (torsionalShear.warning) warnings.push(torsionalShear.warning);
  const principalUnavailable = unavailable('Combined principal and von-Mises stress is unavailable while transverse shear recovery is incomplete.');
  const checks: StructuralStressFailureCheck[] = [];
  const values = allowables(material);
  checks.push(calculateCheck('tensile-yield', Math.max(0, normalPa), values.tensileYieldPa, request.requiredSafetyFactor ?? 1));
  checks.push(calculateCheck('compressive-yield', Math.max(0, -normalPa), values.compressiveYieldPa, request.requiredSafetyFactor ?? 1));
  checks.push(calculateCheck('ultimate-tension', Math.max(0, normalPa), values.ultimateTensileStrengthPa, request.requiredSafetyFactor ?? 1));
  checks.push(calculateCheck('ultimate-compression', Math.max(0, -normalPa), values.ultimateCompressiveStrengthPa, request.requiredSafetyFactor ?? 1));
  checks.push(torsionalShear.status === 'supported' ? calculateCheck('shear-allowable', Math.abs(torsionalShear.valuePa!), values.shearAllowablePa, request.requiredSafetyFactor ?? 1) : { mode: 'shear-allowable', status: 'unavailable', demand: Number.NaN, requiredSafetyFactor: request.requiredSafetyFactor ?? 1, warning: torsionalShear.warning ?? 'Torsional shear is unavailable.' });
  checks.push({ mode: 'von-Mises-yield', status: 'unavailable', demand: Number.NaN, requiredSafetyFactor: request.requiredSafetyFactor ?? 1, warning: principalUnavailable.warning });
  const governing = criticalCheck(checks);
  return {
    id: `${branchId}:${resultant.elementId}:${resultant.end}:${member.id}:${point[0].toFixed(9)}:${point[1].toFixed(9)}`,
    branchId, elementId: resultant.elementId, elementEnd: resultant.end, spanPositionM: resultant.spanPositionM, memberId: member.id, memberRole: member.role, materialId: material.id, materialProvenance: material.provenance,
    evaluationPointM: point, section: { elasticNeutralAxisM: station.section!.elasticNeutralAxisM, axialStiffnessEAN: station.section!.axialStiffnessEAN, bendingStiffness: station.section!.bendingStiffness },
    internalResultant: { axialForceN: resultant.axialForceN, bendingMomentAboutChordNm: resultant.bendingMomentAboutChordNm, bendingMomentAboutNormalNm: resultant.bendingMomentAboutNormalNm, torsionalMomentNm: resultant.torsionalMomentNm },
    generalizedStrain: { axial: strain.axialStrain, curvatureAboutChordPerM: strain.curvatureAboutChordPerM, curvatureAboutNormalPerM: strain.curvatureAboutNormalPerM },
    stressPa: { axialContributionPa, bendingAboutChordContributionPa, bendingAboutNormalContributionPa, normalPa },
    transverseShear, torsionalShear, maximumPrincipalPa: principalUnavailable, minimumPrincipalPa: principalUnavailable, vonMisesPa: principalUnavailable,
    allowables: values, failureChecks: checks, governingFailureMode: governing?.mode, unavailableQuantities, warnings,
  };
}

function summarize(branchId: 'port' | 'starboard', samples: readonly StructuralStressSample[]): StructuralStressBranchResult {
  const ids = [...new Set(samples.map((sample) => sample.memberId))];
  const memberSummaries: StructuralStressMemberSummary[] = ids.map((memberId) => {
    const members = samples.filter((sample) => sample.memberId === memberId);
    const evaluatedChecks = members.flatMap((sample) => sample.failureChecks.filter((check) => check.status === 'evaluated'));
    const maxTensionValues = members.map((sample) => sample.stressPa.normalPa).filter((value) => value >= 0 && finite(value));
    const compressionValues = members.map((sample) => -sample.stressPa.normalPa).filter((value) => value >= 0 && finite(value));
    const shearValues = members.map((sample) => Math.abs(sample.torsionalShear.valuePa ?? Number.NaN)).filter(finite);
    const maxTension = maxTensionValues.length ? Math.max(...maxTensionValues) : undefined;
    const compression = compressionValues.length ? Math.max(...compressionValues) : undefined;
    const shear = shearValues.length ? Math.max(...shearValues) : undefined;
    const maxUtilization = evaluatedChecks.length ? Math.max(...evaluatedChecks.map((check) => check.utilization ?? 0)) : undefined;
    const minFos = evaluatedChecks.length ? Math.min(...evaluatedChecks.map((check) => check.factorOfSafety ?? Number.POSITIVE_INFINITY)) : undefined;
    const minMargin = evaluatedChecks.length ? Math.min(...evaluatedChecks.map((check) => check.marginOfSafety ?? Number.POSITIVE_INFINITY)) : undefined;
    const critical = members.slice().sort((a, b) => (Math.abs(b.stressPa.normalPa) - Math.abs(a.stressPa.normalPa)))[0];
    const governing = evaluatedChecks.slice().sort((a, b) => (b.utilization ?? 0) - (a.utilization ?? 0))[0];
    return { memberId, memberRole: members[0].memberRole, materialId: members[0].materialId, sampleCount: members.length, maximumTensileStressPa: maxTension, maximumCompressiveStressMagnitudePa: compression, maximumShearStressMagnitudePa: shear, maximumUtilization: maxUtilization, minimumFactorOfSafety: minFos === Number.POSITIVE_INFINITY ? undefined : minFos, minimumMarginOfSafety: minMargin === Number.POSITIVE_INFINITY ? undefined : minMargin, criticalSampleId: critical?.id, governingFailureMode: governing?.mode, unavailableQuantities: [...new Set(members.flatMap((sample) => sample.unavailableQuantities))] };
  });
  return { branchId, samples: [...samples], memberSummaries };
}

function recoverBucklingPanel(panel: StructuralBucklingPanelInput, samples: readonly StructuralStressSample[], materials: Map<string, ResolvedIsotropicMaterial>, requiredSafetyFactor: number): StructuralBucklingPanelResult {
  const materialId = samples.find((sample) => sample.branchId === panel.branchId && sample.memberId === panel.memberId)?.materialId;
  const material = materialId ? materials.get(materialId) : undefined;
  const applied = samples.filter((sample) => sample.branchId === panel.branchId && sample.memberId === panel.memberId && Math.abs(sample.spanPositionM - panel.spanPositionM) <= 1e-8).map((sample) => Math.max(0, -sample.stressPa.normalPa)).reduce((maximum, value) => Math.max(maximum, value), 0);
  if (![panel.widthM, panel.unsupportedLengthM, panel.thicknessM, panel.bucklingCoefficient].every((value) => finite(value) && value > 0) || !material || !finite(material.youngsModulusPa) || material.youngsModulusPa <= 0 || !finite(material.poissonRatio) || material.poissonRatio <= -1 || material.poissonRatio >= 0.5) return { ...panel, status: 'invalid', warning: 'Buckling panel geometry, material or buckling coefficient is invalid.' };
  const criticalStressPa = panel.bucklingCoefficient * Math.PI ** 2 * material.youngsModulusPa / (12 * (1 - material.poissonRatio ** 2)) * (panel.thicknessM / panel.widthM) ** 2;
  if (!samples.some((sample) => sample.branchId === panel.branchId && sample.memberId === panel.memberId && Math.abs(sample.spanPositionM - panel.spanPositionM) <= 1e-8)) return { ...panel, status: 'unavailable', criticalStressPa, warning: 'No matching recovered compression stress exists at the requested panel location.' };
  const rawFactorOfSafety = applied <= tolerance ? undefined : criticalStressPa / applied;
  const rawMarginOfSafety = rawFactorOfSafety === undefined ? undefined : rawFactorOfSafety - 1;
  return { ...panel, status: 'evaluated', aspectRatio: panel.unsupportedLengthM / panel.widthM, criticalStressPa, appliedCompressionStressPa: applied, utilization: applied / criticalStressPa, rawFactorOfSafety, rawMarginOfSafety, factorOfSafety: rawFactorOfSafety, marginOfSafety: rawFactorOfSafety === undefined ? undefined : rawFactorOfSafety / requiredSafetyFactor - 1 };
}

function criticalLocations(branches: readonly StructuralStressBranchResult[], buckling: readonly StructuralBucklingPanelResult[]): StructuralStressCriticalLocation[] {
  const allSamples = branches.flatMap((branch) => branch.samples);
  const locations: StructuralStressCriticalLocation[] = [];
  const add = (metric: StructuralStressCriticalLocation['metric'], sample: StructuralStressSample | undefined, value: number | undefined, mode?: StructuralStressFailureMode) => { if (sample && value !== undefined && finite(value)) locations.push({ sampleId: sample.id, branchId: sample.branchId, spanPositionM: sample.spanPositionM, memberId: sample.memberId, governingFailureMode: mode, value, metric }); };
  const tension = allSamples.filter((sample) => finite(sample.stressPa.normalPa)).slice().sort((a, b) => b.stressPa.normalPa - a.stressPa.normalPa)[0];
  const compression = allSamples.filter((sample) => finite(sample.stressPa.normalPa)).slice().sort((a, b) => a.stressPa.normalPa - b.stressPa.normalPa)[0];
  add('tensile-stress', tension, tension ? Math.max(0, tension.stressPa.normalPa) : undefined);
  add('compressive-stress-magnitude', compression, compression ? Math.max(0, -compression.stressPa.normalPa) : undefined);
  const shearSample = allSamples.slice().sort((a, b) => Math.abs(b.torsionalShear.valuePa ?? Number.NaN) - Math.abs(a.torsionalShear.valuePa ?? Number.NaN))[0];
  add('shear-stress-magnitude', shearSample, shearSample?.torsionalShear.valuePa === undefined ? undefined : Math.abs(shearSample.torsionalShear.valuePa));
  const checks = allSamples.flatMap((sample) => sample.failureChecks.map((check) => ({ sample, check }))).filter(({ check }) => check.status === 'evaluated' && check.utilization !== undefined).sort((a, b) => (b.check.utilization ?? 0) - (a.check.utilization ?? 0))[0];
  add('utilization', checks?.sample, checks?.check.utilization, checks?.check.mode);
  add('factor-of-safety', allSamples.flatMap((sample) => sample.failureChecks.map((check) => ({ sample, check }))).filter(({ check }) => check.factorOfSafety !== undefined).sort((a, b) => (a.check.factorOfSafety ?? Infinity) - (b.check.factorOfSafety ?? Infinity))[0]?.sample, allSamples.flatMap((sample) => sample.failureChecks.map((check) => ({ sample, check }))).filter(({ check }) => check.factorOfSafety !== undefined).sort((a, b) => (a.check.factorOfSafety ?? Infinity) - (b.check.factorOfSafety ?? Infinity))[0]?.check.factorOfSafety);
  const bucklingCritical = buckling.filter((panel) => panel.status === 'evaluated' && panel.marginOfSafety !== undefined).sort((a, b) => (a.marginOfSafety ?? Infinity) - (b.marginOfSafety ?? Infinity))[0];
  if (bucklingCritical) locations.push({ sampleId: `buckling:${bucklingCritical.id}`, branchId: bucklingCritical.branchId, spanPositionM: bucklingCritical.spanPositionM, memberId: bucklingCritical.memberId, governingFailureMode: 'local-plate-buckling', value: bucklingCritical.marginOfSafety!, metric: 'margin-of-safety' });
  return locations;
}

export type RectangularShearStressInput = { widthM: number; heightM: number; shearForceN: number; normalCoordinateM: number };
export type RectangularShearStressResult = { valid: boolean; shearStressPa?: number; firstMomentM3?: number; inertiaM4?: number; warning?: string };

/** Exact VQ/(I t) benchmark for a homogeneous solid rectangle, measured from its centroid. */
export function recoverRectangularShearStress(input: RectangularShearStressInput): RectangularShearStressResult {
  const { widthM: width, heightM: height, shearForceN: shear, normalCoordinateM: coordinate } = input;
  if (![width, height, shear, coordinate].every(finite) || width <= 0 || height <= 0 || Math.abs(coordinate) > height / 2) return { valid: false, warning: 'Rectangle shear inputs must be finite, positive in dimension, and inside the section.' };
  const inertiaM4 = width * height ** 3 / 12;
  const firstMomentM3 = width * (height ** 2 / 4 - coordinate ** 2) / 2;
  const shearStressPa = shear * firstMomentM3 / (inertiaM4 * width);
  return { valid: true, shearStressPa, firstMomentM3, inertiaM4 };
}

export function analyzeStructuralStress(request: StructuralStressAnalysisRequest): StructuralStressAnalysisResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const requiredSafetyFactor = request.requiredSafetyFactor ?? 1;
  if (!request.analysisId.trim()) errors.push('Structural stress analysis id must be nonempty.');
  if (!finite(requiredSafetyFactor) || requiredSafetyFactor <= 0) errors.push('Required safety factor must be positive and finite.');
  if (request.sourceBeamAnalysis.status === 'stale' || request.sourceLoadCase.sourceGeometryRevision !== request.design.revision || request.sourceLoadCase.sourceMeshRevision !== request.design.revision || request.sourceBeamAnalysis.structuralRevision !== request.structuralRevision || request.sourceBeamAnalysis.materialRevision !== request.materialRevision) errors.push('Structural stress input is stale relative to the requested design, beam, structural or material revisions.');
  if (request.sourceBeamAnalysis.sourceLoadCaseId !== request.sourceLoadCase.loadCaseId || request.sourceBeamAnalysis.sourceResultId !== request.sourceLoadCase.sourceResultId) errors.push('Beam result and load case provenance do not match.');
  if (request.sourceBeamAnalysis.status === 'invalid' || request.sourceLoadCase.status === 'invalid' || request.sourceLoadCase.status === 'stale') errors.push('Structural stress recovery requires a non-invalid M8.2 load case and valid M8.3 beam result.');
  if (request.sourceLoadCase.status === 'partial') warnings.push('The supplied M8.2 load case is partial; stress results retain that provenance and remain explicitly incomplete.');
  let materials: Map<string, ResolvedIsotropicMaterial> = new Map();
  try { materials = materialMap(request.structuralMaterials); } catch (error) { errors.push(error instanceof Error ? error.message : 'Structural material map is invalid.'); }
  if (errors.length) {
    const stale = errors.some((error) => /stale|revision/i.test(error));
    return emptyStressResult(request, stale ? 'stale' : 'invalid', [...warnings, ...errors]);
  }
  const branches: { port: StructuralStressBranchResult; starboard: StructuralStressBranchResult } = { port: emptyBranch('port'), starboard: emptyBranch('starboard') };
  let maxForceError = 0; let maxChordMomentError = 0; let maxNormalMomentError = 0; let maxRelativeError = 0; let stationError = false;
  for (const branchId of ['port', 'starboard'] as const) {
    const samples: StructuralStressSample[] = [];
    for (const resultant of request.sourceBeamAnalysis.branches[branchId].endResultants) {
      const station = detailAt(request, branchId, resultant.spanPositionM);
      if (typeof station === 'string') { stationError = true; warnings.push(station); continue; }
      if (!station.section) { stationError = true; warnings.push(`Detailed station ${resultant.spanPositionM} m on ${branchId} has no section properties.`); continue; }
      const strain = curvatureFromResultant(station.section, resultant);
      if (typeof strain === 'string') { stationError = true; warnings.push(strain); continue; }
      const sectionMembers = station.members;
      const recovered = recoverMemberStressResultants(sectionMembers, materials, station.section, strain);
      const forceError = Math.abs(recovered.forceN - resultant.axialForceN); const chordError = Math.abs(recovered.momentAboutChordNm - resultant.bendingMomentAboutChordNm); const normalError = Math.abs(recovered.momentAboutNormalNm - resultant.bendingMomentAboutNormalNm); const scale = Math.max(1, Math.abs(resultant.axialForceN), Math.abs(resultant.bendingMomentAboutChordNm), Math.abs(resultant.bendingMomentAboutNormalNm));
      maxForceError = Math.max(maxForceError, forceError); maxChordMomentError = Math.max(maxChordMomentError, chordError); maxNormalMomentError = Math.max(maxNormalMomentError, normalError); maxRelativeError = Math.max(maxRelativeError, forceError / scale, chordError / scale, normalError / scale);
      for (const member of sectionMembers) for (const point of wallPoints(member)) samples.push(makeSample(request, materials, branchId, resultant, station, member, point, strain));
    }
    branches[branchId] = summarize(branchId, samples);
  }
  const buckling = (request.bucklingPanels ?? []).map((panel) => recoverBucklingPanel(panel, [...branches.port.samples, ...branches.starboard.samples], materials, requiredSafetyFactor));
  const allSamples = [...branches.port.samples, ...branches.starboard.samples];
  const unavailableCount = allSamples.reduce((count, sample) => count + sample.unavailableQuantities.length + sample.failureChecks.filter((check) => check.status === 'unavailable').length, 0);
  const diagnostics = { maximumAbsoluteNormalResultantForceErrorN: maxForceError, maximumAbsoluteBendingMomentAboutChordErrorNm: maxChordMomentError, maximumAbsoluteBendingMomentAboutNormalErrorNm: maxNormalMomentError, maximumRelativeResultantError: maxRelativeError, resultantRecoveryValid: !stationError && maxRelativeError <= resultantTolerance, torsionRecoverySupported: allSamples.some((sample) => sample.torsionalShear.status === 'supported'), transverseShearRecoverySupported: false, combinedStressAvailability: allSamples.some((sample) => sample.vonMisesPa.status === 'supported') ? 'complete' as const : allSamples.length ? 'partial' as const : 'none' as const };
  const critical = criticalLocations([branches.port, branches.starboard], buckling);
  if (stationError) warnings.push('One or more detailed wing-box stations could not be evaluated.');
  if (!diagnostics.resultantRecoveryValid) warnings.push('Recovered member stresses do not reproduce the supplied axial/bending resultants within the declared tolerance.');
  if (unavailableCount) warnings.push('Some shear, combined-stress or material failure quantities are unavailable because the current model does not define the required data.');
  const status: StructuralStressAnalysisResult['status'] = !diagnostics.resultantRecoveryValid ? 'invalid' : unavailableCount || buckling.some((panel) => panel.status !== 'evaluated') ? 'incomplete' : warnings.length ? 'warning' : 'valid';
  return { modelVersion: 1, analysisId: request.analysisId, status, structuralRevision: request.structuralRevision, materialRevision: request.materialRevision, sourceLoadCaseId: request.sourceLoadCase.loadCaseId, sourceLoadCaseRevision: request.sourceBeamAnalysis.sourceLoadCaseRevision, sourceResultId: request.sourceLoadCase.sourceResultId, sourceBeamAnalysisId: request.sourceBeamAnalysis.analysisId, sourceGeometryRevision: request.sourceLoadCase.sourceGeometryRevision, sourceMeshRevision: request.sourceLoadCase.sourceMeshRevision, sourceLoadSelection: request.sourceLoadCase.loadSelection, sourceProfileCoverage: request.sourceBeamAnalysis.sourceProfileCoverage, sourceProvenance: request.sourceLoadCase.sourceProvenance, branches, buckling, criticalLocations: critical, diagnostics, warnings, limitations: ['No shell or solid FEA, nonlinear response, plasticity, fatigue, fracture, composite failure, post-buckling, shear buckling, global buckling, aeroelasticity, gravity, inertia, maneuver-load generation or certification is included.', 'Transverse shear flow is unavailable for the current mixed/asymmetric single-cell wing-box idealization; elementary VQ/It is limited to the exported homogeneous rectangular benchmark helper.', 'Stress values are sampled at member endpoints/centers and do not prove continuous maxima or mesh-independent peak values.', 'Illustrative material properties and optional strengths are not certified design allowables.'], assumptions: ['Normal stress uses compatible M8.1 generalized strain: epsilon = epsilon_NA - kappa_chord*z + kappa_normal*x, measured from the stiffness-weighted elastic neutral axis.', 'M8.2 loads are not duplicated; the supplied M8.3 end resultants are the sole stress-recovery loads.', 'Saint-Venant torsional shear uses q=T/(2 Am) and tau=q/t for the M8.1 single-cell wall path.', 'Local plate buckling is evaluated only from explicitly supplied panel dimensions, boundary condition, buckling coefficient and provenance.'] };
}

function emptyStressResult(request: StructuralStressAnalysisRequest, status: 'invalid' | 'stale', warnings: string[]): StructuralStressAnalysisResult {
  return { modelVersion: 1, analysisId: request.analysisId, status, structuralRevision: request.structuralRevision, materialRevision: request.materialRevision, sourceLoadCaseId: request.sourceLoadCase.loadCaseId, sourceLoadCaseRevision: request.sourceBeamAnalysis.sourceLoadCaseRevision, sourceResultId: request.sourceLoadCase.sourceResultId, sourceBeamAnalysisId: request.sourceBeamAnalysis.analysisId, sourceGeometryRevision: request.sourceLoadCase.sourceGeometryRevision, sourceMeshRevision: request.sourceLoadCase.sourceMeshRevision, sourceLoadSelection: request.sourceLoadCase.loadSelection, sourceProfileCoverage: request.sourceBeamAnalysis.sourceProfileCoverage, sourceProvenance: request.sourceLoadCase.sourceProvenance, branches: { port: emptyBranch('port'), starboard: emptyBranch('starboard') }, buckling: [], criticalLocations: [], diagnostics: { maximumAbsoluteNormalResultantForceErrorN: Number.NaN, maximumAbsoluteBendingMomentAboutChordErrorNm: Number.NaN, maximumAbsoluteBendingMomentAboutNormalErrorNm: Number.NaN, maximumRelativeResultantError: Number.NaN, resultantRecoveryValid: false, torsionRecoverySupported: false, transverseShearRecoverySupported: false, combinedStressAvailability: 'none' }, warnings, limitations: ['No structural stress result is available for invalid or stale inputs.'], assumptions: [] };
}
