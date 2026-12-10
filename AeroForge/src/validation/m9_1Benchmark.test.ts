import { describe, expect, it } from 'vitest';
import { calculateM91OwnedMassFixture, runM91Benchmarks, summarizeM91Benchmarks } from './m9_1Benchmarks';

describe('M9.1 standalone numerical benchmark runner', () => {
  it('passes all manufactured reference cases with independently derived expectations', () => {
    const summary = summarizeM91Benchmarks();
    expect(summary.caseCount).toBe(8);
    expect(summary.validCount).toBe(summary.caseCount);
    expect(summary.maximumAbsoluteDifference).toBeLessThan(1e-10);
    expect(summary.maximumRelativeDifference).toBeLessThan(1e-10);
  });

  it('retains exact benchmark inputs, equations, outputs and limitations', () => {
    const cases = runM91Benchmarks();
    expect(cases.every((item) => item.exactInputs && item.independentEquation && item.expectedOutputs && item.aeroforgeOutputs && item.limitations.length > 0)).toBe(true);
    expect(calculateM91OwnedMassFixture()).toBe(60);
  });
});
