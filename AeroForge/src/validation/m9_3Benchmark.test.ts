import { describe, expect, it } from 'vitest';
import { runM93Benchmarks, summarizeM93Benchmarks } from './m9_3Benchmarks';

describe('M9.3 propeller maps and coupled operating-point benchmark runner', () => {
  it('passes the manufactured, source-recovery and withheld-assessment cases', () => {
    const summary = summarizeM93Benchmarks();
    expect(summary.total).toBe(10);
    expect(summary.passed).toBe(summary.total);
    expect(summary.maxAbsoluteError).toBeLessThan(1e-2);
  });

  it('retains evidence classifications and source limitations', () => {
    const records = runM93Benchmarks();
    expect(records.map((record) => record.id)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);
    expect(records.every((record) => record.classification.length > 0 && record.evidence.length > 0 && record.limitations.length > 0)).toBe(true);
  });
});
