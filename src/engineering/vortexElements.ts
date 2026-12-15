import {
  DEFAULT_VORTEX_NUMERICAL_POLICY,
  VORTEX_ELEMENT_MODEL_VERSION,
  type FiniteVortexSegment,
  type HorseshoeVortex,
  type InducedVelocityEvaluation,
  type SemiInfiniteVortexFilament,
  type VortexElement,
  type VortexNumericalPolicy,
  type VortexNumericalWarning,
  type VortexVector3,
} from '../domain/vortexElements';
import {
  crossVector3,
  dotVector3,
  isFiniteVector3,
  magnitudeVector3,
  normalizeVector3,
  scaleVector3,
  subtractVector3,
  sumVector3,
} from './vector3';

const FOUR_PI = 4 * Math.PI;
const ZERO: VortexVector3 = [0, 0, 0];
const units = { geometry: 'm', circulation: 'm^2/s', inducedVelocity: 'm/s' } as const;
const idealLimitations = [
  'Ideal Biot-Savart line vortices have zero core radius; no viscous or numerical core regularization is applied.',
  'The formulation is steady, incompressible and inviscid and is limited to attached-flow VLM use.',
];

function result(
  elements: readonly VortexElement[],
  evaluationPositionM: VortexVector3,
  status: InducedVelocityEvaluation['validity']['status'],
  inducedVelocityMps: VortexVector3 | undefined,
  warnings: VortexNumericalWarning[] = [],
  limitations: string[] = idealLimitations,
): InducedVelocityEvaluation {
  return { modelVersion: VORTEX_ELEMENT_MODEL_VERSION, elements, evaluationPositionM, inducedVelocityMps, units, validity: { status, warnings, limitations } };
}

function validPolicy(policy: VortexNumericalPolicy): boolean {
  return Number.isFinite(policy.relativeSingularityTolerance) && policy.relativeSingularityTolerance > 0
    && Number.isFinite(policy.nearSingularityWarningRatio) && policy.nearSingularityWarningRatio > policy.relativeSingularityTolerance
    && Number.isFinite(policy.extremeScaleRatio) && policy.extremeScaleRatio > 1;
}

function invalidInput(element: VortexElement, evaluationPositionM: VortexVector3, policy: VortexNumericalPolicy): string | undefined {
  if (element.modelVersion !== VORTEX_ELEMENT_MODEL_VERSION) return `Unsupported vortex-element model version ${String(element.modelVersion)}.`;
  if (!isFiniteVector3(evaluationPositionM)) return 'Evaluation position must contain only finite coordinates.';
  if (!Number.isFinite(element.circulationM2PerS)) return 'Circulation must be finite.';
  if (!validPolicy(policy)) return 'The vortex numerical policy is invalid.';
  return undefined;
}

function invalidEvaluation(element: VortexElement, evaluationPositionM: VortexVector3, message: string): InducedVelocityEvaluation {
  return result([element], evaluationPositionM, 'invalid', undefined, [], [...idealLimitations, message]);
}

function singularEvaluation(element: VortexElement, evaluationPositionM: VortexVector3, message: string): InducedVelocityEvaluation {
  return result([element], evaluationPositionM, 'singular', undefined, [], [...idealLimitations, message]);
}

function scaleWarnings(characteristicScale: number, minimumResolvedScale: number, nearDistanceRatio: number, policy: VortexNumericalPolicy): VortexNumericalWarning[] {
  const warnings: VortexNumericalWarning[] = [];
  if (nearDistanceRatio <= policy.nearSingularityWarningRatio) warnings.push({ code: 'near-singular', message: `Evaluation is within ${(nearDistanceRatio * characteristicScale).toExponential(3)} m of the ideal filament; velocity is finite but sensitive to position.` });
  if (minimumResolvedScale > 0 && characteristicScale / minimumResolvedScale >= policy.extremeScaleRatio) warnings.push({ code: 'extreme-scale-ratio', message: `Geometry/evaluation scale ratio ${(characteristicScale / minimumResolvedScale).toExponential(3)} may amplify IEEE-754 roundoff.` });
  return warnings;
}

export function finiteVortexSegmentInducedVelocity(
  element: FiniteVortexSegment,
  evaluationPositionM: VortexVector3,
  policy: VortexNumericalPolicy = DEFAULT_VORTEX_NUMERICAL_POLICY,
): InducedVelocityEvaluation {
  const commonError = invalidInput(element, evaluationPositionM, policy);
  if (commonError) return invalidEvaluation(element, evaluationPositionM, commonError);
  if (!isFiniteVector3(element.startM) || !isFiniteVector3(element.endM)) return invalidEvaluation(element, evaluationPositionM, 'Finite-segment endpoints must contain only finite coordinates.');

  const segment = subtractVector3(element.endM, element.startM);
  const segmentLength = magnitudeVector3(segment);
  if (!Number.isFinite(segmentLength) || segmentLength === 0) return invalidEvaluation(element, evaluationPositionM, 'A finite vortex segment must have nonzero length.');
  if (element.circulationM2PerS === 0) return result([element], evaluationPositionM, 'valid', ZERO);

  const fromStart = subtractVector3(evaluationPositionM, element.startM);
  const fromEnd = subtractVector3(evaluationPositionM, element.endM);
  const startDistance = magnitudeVector3(fromStart);
  const endDistance = magnitudeVector3(fromEnd);
  const characteristicScale = Math.max(segmentLength, startDistance, endDistance);
  const toleranceM = policy.relativeSingularityTolerance * characteristicScale;
  if (startDistance <= toleranceM || endDistance <= toleranceM) return singularEvaluation(element, evaluationPositionM, 'The evaluation point coincides with a finite-vortex endpoint within the scale-aware singularity tolerance.');

  const direction = scaleVector3(segment, 1 / segmentLength);
  const axialDistance = dotVector3(fromStart, direction);
  const projection = axialDistance / segmentLength;
  const radialVector = subtractVector3(fromStart, scaleVector3(direction, axialDistance));
  const radialDistance = magnitudeVector3(radialVector);
  if (radialDistance <= toleranceM && projection >= -policy.relativeSingularityTolerance && projection <= 1 + policy.relativeSingularityTolerance) {
    return singularEvaluation(element, evaluationPositionM, 'The evaluation point lies on or within the scale-aware singularity tolerance of the finite filament.');
  }
  if (radialDistance === 0) return result([element], evaluationPositionM, 'valid', ZERO);

  const r1 = scaleVector3(fromStart, 1 / characteristicScale);
  const r2 = scaleVector3(fromEnd, 1 / characteristicScale);
  const r1Magnitude = magnitudeVector3(r1);
  const r2Magnitude = magnitudeVector3(r2);
  const cross = crossVector3(r1, r2);
  const denominator = r1Magnitude * r2Magnitude * (r1Magnitude * r2Magnitude + dotVector3(r1, r2));
  if (!Number.isFinite(denominator) || denominator <= 0) return singularEvaluation(element, evaluationPositionM, 'The ideal finite-segment Biot-Savart denominator is singular.');
  const coefficient = element.circulationM2PerS * (r1Magnitude + r2Magnitude) / (FOUR_PI * characteristicScale * denominator);
  const velocity = scaleVector3(cross, coefficient);
  if (!isFiniteVector3(velocity)) return invalidEvaluation(element, evaluationPositionM, 'Finite-segment evaluation overflowed the finite IEEE-754 range.');
  const warnings = scaleWarnings(characteristicScale, Math.min(segmentLength, startDistance, endDistance, radialDistance), radialDistance / characteristicScale, policy);
  return result([element], evaluationPositionM, 'valid', velocity, warnings);
}

export function semiInfiniteVortexFilamentInducedVelocity(
  element: SemiInfiniteVortexFilament,
  evaluationPositionM: VortexVector3,
  policy: VortexNumericalPolicy = DEFAULT_VORTEX_NUMERICAL_POLICY,
): InducedVelocityEvaluation {
  const commonError = invalidInput(element, evaluationPositionM, policy);
  if (commonError) return invalidEvaluation(element, evaluationPositionM, commonError);
  if (!isFiniteVector3(element.originM) || !isFiniteVector3(element.direction)) return invalidEvaluation(element, evaluationPositionM, 'Semi-infinite filament geometry must contain only finite coordinates.');
  const unitDirection = normalizeVector3(element.direction);
  if (!unitDirection) return invalidEvaluation(element, evaluationPositionM, 'A semi-infinite filament direction must have nonzero magnitude.');
  if (element.circulationM2PerS === 0) return result([element], evaluationPositionM, 'valid', ZERO, [], [...idealLimitations, 'The semi-infinite filament is an analytical ray extending to infinity.']);

  const relative = subtractVector3(evaluationPositionM, element.originM);
  const distance = magnitudeVector3(relative);
  if (distance === 0) return singularEvaluation(element, evaluationPositionM, 'The evaluation point coincides with the semi-infinite filament origin.');
  const axialDistance = dotVector3(relative, unitDirection);
  const radialVector = subtractVector3(relative, scaleVector3(unitDirection, axialDistance));
  const radialDistance = magnitudeVector3(radialVector);
  const toleranceM = policy.relativeSingularityTolerance * distance;
  if (radialDistance <= toleranceM && axialDistance >= -toleranceM) return singularEvaluation(element, evaluationPositionM, 'The evaluation point lies on or within the scale-aware singularity tolerance of the semi-infinite filament ray.');
  if (radialDistance === 0 && axialDistance < 0) return result([element], evaluationPositionM, 'valid', ZERO, [], [...idealLimitations, 'The semi-infinite filament is an analytical ray extending to infinity.']);

  const scaledRelative = scaleVector3(relative, 1 / distance);
  const scaledAxial = axialDistance / distance;
  const scaledRadial = radialDistance / distance;
  const cross = crossVector3(unitDirection, scaledRelative);
  const dimensionlessFactor = scaledAxial < 0
    ? 1 / (1 - scaledAxial)
    : (1 + scaledAxial) / (scaledRadial * scaledRadial);
  const velocity = scaleVector3(cross, element.circulationM2PerS * dimensionlessFactor / (FOUR_PI * distance));
  if (!isFiniteVector3(velocity)) return invalidEvaluation(element, evaluationPositionM, 'Semi-infinite-filament evaluation overflowed the finite IEEE-754 range.');
  const warnings = scaleWarnings(distance, Math.min(distance, radialDistance), radialDistance / distance, policy);
  return result([element], evaluationPositionM, 'valid', velocity, warnings, [...idealLimitations, 'The semi-infinite filament is an analytical ray extending to infinity.']);
}

export function horseshoeVortexInducedVelocity(
  element: HorseshoeVortex,
  evaluationPositionM: VortexVector3,
  policy: VortexNumericalPolicy = DEFAULT_VORTEX_NUMERICAL_POLICY,
): InducedVelocityEvaluation {
  const commonError = invalidInput(element, evaluationPositionM, policy);
  if (commonError) return invalidEvaluation(element, evaluationPositionM, commonError);
  if (!isFiniteVector3(element.boundStartM) || !isFiniteVector3(element.boundEndM) || !isFiniteVector3(element.wakeDirection)) return invalidEvaluation(element, evaluationPositionM, 'Horseshoe geometry must contain only finite coordinates.');
  if (magnitudeVector3(subtractVector3(element.boundEndM, element.boundStartM)) === 0) return invalidEvaluation(element, evaluationPositionM, 'A horseshoe bound segment must have nonzero length.');
  if (!normalizeVector3(element.wakeDirection)) return invalidEvaluation(element, evaluationPositionM, 'A horseshoe wake direction must have nonzero magnitude.');
  if (element.circulationM2PerS === 0) return result([element], evaluationPositionM, 'valid', ZERO, [], [...idealLimitations, 'Both straight wake legs are semi-infinite and share one prescribed wake direction.']);

  const bound: FiniteVortexSegment = { modelVersion: VORTEX_ELEMENT_MODEL_VERSION, kind: 'finite-segment', startM: element.boundStartM, endM: element.boundEndM, circulationM2PerS: element.circulationM2PerS };
  const starboardWake: SemiInfiniteVortexFilament = { modelVersion: VORTEX_ELEMENT_MODEL_VERSION, kind: 'semi-infinite-filament', originM: element.boundEndM, direction: element.wakeDirection, circulationM2PerS: element.circulationM2PerS };
  const portWake: SemiInfiniteVortexFilament = { modelVersion: VORTEX_ELEMENT_MODEL_VERSION, kind: 'semi-infinite-filament', originM: element.boundStartM, direction: element.wakeDirection, circulationM2PerS: -element.circulationM2PerS };
  const contributions = [finiteVortexSegmentInducedVelocity(bound, evaluationPositionM, policy), semiInfiniteVortexFilamentInducedVelocity(starboardWake, evaluationPositionM, policy), semiInfiniteVortexFilamentInducedVelocity(portWake, evaluationPositionM, policy)];
  const failed = contributions.find((contribution) => contribution.validity.status !== 'valid' || contribution.inducedVelocityMps === undefined);
  const limitations = [...idealLimitations, 'Both straight wake legs are semi-infinite and share one prescribed wake direction.'];
  if (failed) return result([element], evaluationPositionM, failed.validity.status, undefined, contributions.flatMap((item) => item.validity.warnings), [...limitations, ...failed.validity.limitations.slice(idealLimitations.length)]);
  return result([element], evaluationPositionM, 'valid', sumVector3(contributions.map((contribution) => contribution.inducedVelocityMps!)), contributions.flatMap((contribution) => contribution.validity.warnings), limitations);
}

export function vortexElementInducedVelocity(
  element: VortexElement,
  evaluationPositionM: VortexVector3,
  policy: VortexNumericalPolicy = DEFAULT_VORTEX_NUMERICAL_POLICY,
): InducedVelocityEvaluation {
  if (element.kind === 'finite-segment') return finiteVortexSegmentInducedVelocity(element, evaluationPositionM, policy);
  if (element.kind === 'semi-infinite-filament') return semiInfiniteVortexFilamentInducedVelocity(element, evaluationPositionM, policy);
  return horseshoeVortexInducedVelocity(element, evaluationPositionM, policy);
}

export function superposeVortexInducedVelocity(
  elements: readonly VortexElement[],
  evaluationPositionM: VortexVector3,
  policy: VortexNumericalPolicy = DEFAULT_VORTEX_NUMERICAL_POLICY,
): InducedVelocityEvaluation {
  if (elements.length === 0) return result([], evaluationPositionM, isFiniteVector3(evaluationPositionM) ? 'valid' : 'invalid', isFiniteVector3(evaluationPositionM) ? ZERO : undefined, [], [...idealLimitations, 'An empty element collection has zero induced velocity by the additive identity.']);
  const contributions = elements.map((element) => vortexElementInducedVelocity(element, evaluationPositionM, policy));
  const failed = contributions.find((contribution) => contribution.validity.status !== 'valid' || contribution.inducedVelocityMps === undefined);
  if (failed) return result(elements, evaluationPositionM, failed.validity.status, undefined, contributions.flatMap((contribution) => contribution.validity.warnings), [...idealLimitations, 'Superposition is defined only when every requested ideal-vortex contribution is valid.']);
  return result(elements, evaluationPositionM, 'valid', sumVector3(contributions.map((contribution) => contribution.inducedVelocityMps!)), contributions.flatMap((contribution) => contribution.validity.warnings), idealLimitations);
}

export function freestreamVelocityAircraftAxes(speedMps: number, angleOfAttackRad: number, sideslipRad: number): VortexVector3 | undefined {
  if (![speedMps, angleOfAttackRad, sideslipRad].every(Number.isFinite) || speedMps < 0) return undefined;
  return [speedMps * Math.cos(angleOfAttackRad) * Math.cos(sideslipRad), -speedMps * Math.sin(sideslipRad), speedMps * Math.sin(angleOfAttackRad) * Math.cos(sideslipRad)];
}
