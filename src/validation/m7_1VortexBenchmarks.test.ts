import { describe, expect, it } from 'vitest';
import { VORTEX_ELEMENT_MODEL_VERSION, type FiniteVortexSegment, type SemiInfiniteVortexFilament, type VortexVector3 } from '../domain/vortexElements';
import { finiteVortexSegmentInducedVelocity, freestreamVelocityAircraftAxes, horseshoeVortexInducedVelocity, semiInfiniteVortexFilamentInducedVelocity, superposeVortexInducedVelocity } from '../engineering/vortexElements';
import { addVector3, crossVector3, dotVector3, magnitudeVector3, normalizeVector3, scaleVector3, subtractVector3, sumVector3 } from '../engineering/vector3';
import { M7_1_VORTEX_BENCHMARKS as benchmarks } from './fixtures/m7_1VortexBenchmarks';

const finite = (startM: VortexVector3, endM: VortexVector3, circulationM2PerS = 1): FiniteVortexSegment => ({ modelVersion: VORTEX_ELEMENT_MODEL_VERSION, kind: 'finite-segment', startM, endM, circulationM2PerS });
const semi = (originM: VortexVector3, direction: VortexVector3, circulationM2PerS = 1): SemiInfiniteVortexFilament => ({ modelVersion: VORTEX_ELEMENT_MODEL_VERSION, kind: 'semi-infinite-filament', originM, direction, circulationM2PerS });
const relativeError = (actual: number, expected: number) => Math.abs(actual - expected) / Math.max(Math.abs(expected), Number.MIN_VALUE);
const expectVector = (actual: VortexVector3 | undefined, expected: VortexVector3, tolerance = 2e-14) => {
  expect(actual).toBeDefined();
  expected.forEach((value, index) => value === 0 ? expect(Math.abs(actual![index])).toBeLessThanOrEqual(tolerance) : expect(relativeError(actual![index], value)).toBeLessThanOrEqual(tolerance));
};
const translate = (point: VortexVector3, offset: VortexVector3): VortexVector3 => [point[0] + offset[0], point[1] + offset[1], point[2] + offset[2]];
const cyclicRotation = (point: VortexVector3): VortexVector3 => [point[2], point[0], point[1]];

describe('M7.1 independent vortex-element benchmarks', () => {
  it('provides deterministic three-dimensional vector operations', () => {
    expect(addVector3([1, 2, 3], [-4, 5, -6])).toEqual([-3, 7, -3]);
    expect(subtractVector3([1, 2, 3], [-4, 5, -6])).toEqual([5, -3, 9]);
    expect(scaleVector3([1, -2, 3], 2.5)).toEqual([2.5, -5, 7.5]);
    expect(dotVector3([1, 2, 3], [-4, 5, -6])).toBe(-12);
    expect(crossVector3([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
    expect(magnitudeVector3([2, -3, 6])).toBe(7);
    expectVector(normalizeVector3([0, 3, 4]), [0, 0.6, 0.8]);
    expect(normalizeVector3([0, 0, 0])).toBeUndefined();
    expect(sumVector3([[1, 2, 3], [-1, 4, -2], [0, -6, -1]])).toEqual([0, 0, 0]);
  });

  it('recovers the infinite-straight-vortex reference from two analytical rays', () => {
    const positive = semi([0, 0, 0], [1, 0, 0], 1);
    const negative = semi([0, 0, 0], [-1, 0, 0], -1);
    const result = superposeVortexInducedVelocity([positive, negative], benchmarks.infiniteStraight.evaluationM);
    expect(result.validity.status).toBe('valid');
    expectVector(result.inducedVelocityMps, benchmarks.infiniteStraight.expectedMps);
  });

  it('matches independently derived finite, semi-infinite and horseshoe values', () => {
    const finiteCase = benchmarks.finitePerpendicular;
    const finiteResult = finiteVortexSegmentInducedVelocity(finite(finiteCase.startM, finiteCase.endM), finiteCase.evaluationM);
    expectVector(finiteResult.inducedVelocityMps, finiteCase.expectedMps);

    const semiCase = benchmarks.semiInfinitePerpendicular;
    const semiResult = semiInfiniteVortexFilamentInducedVelocity(semi(semiCase.originM, semiCase.direction), semiCase.evaluationM);
    expectVector(semiResult.inducedVelocityMps, semiCase.expectedMps);

    const horseshoeCase = benchmarks.horseshoe;
    const horseshoeResult = horseshoeVortexInducedVelocity({ modelVersion: VORTEX_ELEMENT_MODEL_VERSION, kind: 'horseshoe', boundStartM: horseshoeCase.boundStartM, boundEndM: horseshoeCase.boundEndM, wakeDirection: horseshoeCase.wakeDirection, circulationM2PerS: 1 }, horseshoeCase.evaluationM);
    expect(horseshoeResult.validity.status).toBe('valid');
    expectVector(horseshoeResult.inducedVelocityMps, horseshoeCase.expectedMps);
    expect(horseshoeResult.units).toEqual({ geometry: 'm', circulation: 'm^2/s', inducedVelocity: 'm/s' });
  });

  it('is linear in circulation and reverses sign with endpoint orientation', () => {
    const benchmark = benchmarks.finitePerpendicular;
    const base = finiteVortexSegmentInducedVelocity(finite(benchmark.startM, benchmark.endM), benchmark.evaluationM).inducedVelocityMps!;
    const doubled = finiteVortexSegmentInducedVelocity(finite(benchmark.startM, benchmark.endM, 2.5), benchmark.evaluationM).inducedVelocityMps!;
    const negative = finiteVortexSegmentInducedVelocity(finite(benchmark.startM, benchmark.endM, -1), benchmark.evaluationM).inducedVelocityMps!;
    const reversed = finiteVortexSegmentInducedVelocity(finite(benchmark.endM, benchmark.startM), benchmark.evaluationM).inducedVelocityMps!;
    expectVector(doubled, scaleVector3(base, 2.5));
    expectVector(negative, scaleVector3(base, -1));
    expectVector(reversed, scaleVector3(base, -1));
    const semiCase = benchmarks.semiInfinitePerpendicular;
    const positiveRay = semiInfiniteVortexFilamentInducedVelocity(semi(semiCase.originM, semiCase.direction), semiCase.evaluationM).inducedVelocityMps!;
    const negativeRay = semiInfiniteVortexFilamentInducedVelocity(semi(semiCase.originM, semiCase.direction, -1), semiCase.evaluationM).inducedVelocityMps!;
    expectVector(negativeRay, scaleVector3(positiveRay, -1));
    const horseshoeCase = benchmarks.horseshoe;
    const positiveHorseshoe = horseshoeVortexInducedVelocity({ modelVersion: VORTEX_ELEMENT_MODEL_VERSION, kind: 'horseshoe', boundStartM: horseshoeCase.boundStartM, boundEndM: horseshoeCase.boundEndM, wakeDirection: horseshoeCase.wakeDirection, circulationM2PerS: 1 }, horseshoeCase.evaluationM).inducedVelocityMps!;
    const negativeHorseshoe = horseshoeVortexInducedVelocity({ modelVersion: VORTEX_ELEMENT_MODEL_VERSION, kind: 'horseshoe', boundStartM: horseshoeCase.boundStartM, boundEndM: horseshoeCase.boundEndM, wakeDirection: horseshoeCase.wakeDirection, circulationM2PerS: -1 }, horseshoeCase.evaluationM).inducedVelocityMps!;
    expectVector(negativeHorseshoe, scaleVector3(positiveHorseshoe, -1));
  });

  it('superposes contributions and cancels a symmetric vortex pair', () => {
    const lower = finite([-1, -1, 0], [1, -1, 0]);
    const upper = finite([-1, 1, 0], [1, 1, 0]);
    const lowerVelocity = finiteVortexSegmentInducedVelocity(lower, [0, 0, 0]).inducedVelocityMps!;
    const upperVelocity = finiteVortexSegmentInducedVelocity(upper, [0, 0, 0]).inducedVelocityMps!;
    expectVector(upperVelocity, scaleVector3(lowerVelocity, -1));
    expectVector(superposeVortexInducedVelocity([lower, upper], [0, 0, 0]).inducedVelocityMps, [0, 0, 0]);
  });

  it('is translationally invariant and rotationally covariant for arbitrary orientations', () => {
    const benchmark = benchmarks.finitePerpendicular;
    const base = finiteVortexSegmentInducedVelocity(finite(benchmark.startM, benchmark.endM), benchmark.evaluationM).inducedVelocityMps!;
    const offset: VortexVector3 = [17.25, -8.5, 3.75];
    const translated = finiteVortexSegmentInducedVelocity(finite(translate(benchmark.startM, offset), translate(benchmark.endM, offset)), translate(benchmark.evaluationM, offset)).inducedVelocityMps;
    expectVector(translated, base);
    const rotated = finiteVortexSegmentInducedVelocity(finite(cyclicRotation(benchmark.startM), cyclicRotation(benchmark.endM)), cyclicRotation(benchmark.evaluationM)).inducedVelocityMps;
    expectVector(rotated, cyclicRotation(base));
  });

  it('obeys inverse geometric scaling across very small and very large scales', () => {
    const benchmark = benchmarks.finitePerpendicular;
    for (const geometricScale of [1e-150, 1e-9, 1e9, 1e150]) {
      const scaled = finiteVortexSegmentInducedVelocity(finite(scaleVector3(benchmark.startM, geometricScale), scaleVector3(benchmark.endM, geometricScale)), scaleVector3(benchmark.evaluationM, geometricScale));
      expect(scaled.validity.status).toBe('valid');
      expectVector(scaled.inducedVelocityMps, scaleVector3(benchmark.expectedMps, 1 / geometricScale), 2e-13);
    }
  });

  it('matches finite-segment far-field decay without numerical integration', () => {
    const element = finite([-1, 0, 0], [1, 0, 0]);
    const expectedAt = (radius: number) => 1 / (2 * Math.PI * radius * Math.sqrt(radius ** 2 + 1));
    const at10 = finiteVortexSegmentInducedVelocity(element, [0, 10, 0]).inducedVelocityMps!;
    const at20 = finiteVortexSegmentInducedVelocity(element, [0, 20, 0]).inducedVelocityMps!;
    expectVector(at10, [0, 0, expectedAt(10)]);
    expectVector(at20, [0, 0, expectedAt(20)]);
    expect(relativeError(at10[2] / at20[2], expectedAt(10) / expectedAt(20))).toBeLessThan(2e-14);
  });

  it('distinguishes valid zeros, ideal singularities, near-singular warnings and invalid inputs', () => {
    const element = finite([-1, 0, 0], [1, 0, 0]);
    const zeroCirculation = finiteVortexSegmentInducedVelocity({ ...element, circulationM2PerS: 0 }, [0, 0, 0]);
    expect(zeroCirculation.validity.status).toBe('valid'); expect(zeroCirculation.inducedVelocityMps).toEqual([0, 0, 0]);
    const outsideCollinear = finiteVortexSegmentInducedVelocity(element, [2, 0, 0]);
    expect(outsideCollinear.validity.status).toBe('valid'); expect(outsideCollinear.inducedVelocityMps).toEqual([0, 0, 0]);
    expect(finiteVortexSegmentInducedVelocity(element, [0, 0, 0]).validity.status).toBe('singular');
    expect(finiteVortexSegmentInducedVelocity(element, [-1, 0, 0]).validity.status).toBe('singular');
    expect(finiteVortexSegmentInducedVelocity(element, [0, 1e-12, 0]).validity.status).toBe('singular');
    const warned = finiteVortexSegmentInducedVelocity(element, [0, 1e-8, 0]);
    expect(warned.validity.status).toBe('valid'); expect(warned.validity.warnings.some((warning) => warning.code === 'near-singular')).toBe(true);
    expect(finiteVortexSegmentInducedVelocity(finite([0, 0, 0], [0, 0, 0]), [0, 1, 0]).validity.status).toBe('invalid');
    expect(finiteVortexSegmentInducedVelocity(finite([0, 0, 0], [1, 0, 0], Number.NaN), [0, 1, 0]).validity.status).toBe('invalid');
    expect(semiInfiniteVortexFilamentInducedVelocity(semi([0, 0, 0], [0, 0, 0]), [0, 1, 0]).validity.status).toBe('invalid');
    expect(semiInfiniteVortexFilamentInducedVelocity(semi([0, 0, 0], [1, 0, 0]), [-1, 0, 0]).inducedVelocityMps).toEqual([0, 0, 0]);
    expect(superposeVortexInducedVelocity([element, finite([0, 0, 0], [0, 0, 0])], [0, 1, 0]).validity.status).toBe('invalid');
  });

  it('implements the documented aircraft-axis angle conventions', () => {
    expectVector(freestreamVelocityAircraftAxes(100, 0, 0), [100, 0, 0]);
    expectVector(freestreamVelocityAircraftAxes(100, Math.PI / 6, 0), [50 * Math.sqrt(3), 0, 50]);
    expectVector(freestreamVelocityAircraftAxes(100, 0, Math.PI / 6), [50 * Math.sqrt(3), -50, 0]);
    expect(freestreamVelocityAircraftAxes(-1, 0, 0)).toBeUndefined();
  });
});
