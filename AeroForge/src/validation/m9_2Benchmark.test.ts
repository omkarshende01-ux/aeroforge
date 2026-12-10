import { describe, expect, it } from 'vitest';
import { runM92Benchmarks, summarizeM92Benchmarks } from './m9_2Benchmarks';

describe('M9.2 standalone electric propulsion benchmark runner', () => {
  it('passes cases A-J with independently derived expectations', () => {
    const summary = summarizeM92Benchmarks();
    expect(summary.total).toBe(10);
    expect(summary.passed).toBe(summary.total);
    expect(summary.maxAbsoluteError).toBeLessThan(1e-8);
    expect(summary.maxRelativeError).toBeLessThan(1e-8);
  });

  it('retains case identifiers, evidence notes and bounded source classification', () => {
    const cases = runM92Benchmarks();
    expect(cases.map((item) => item.id)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);
    expect(cases.every((item) => item.evidence.length > 0 && item.passed)).toBe(true);
  });
});
