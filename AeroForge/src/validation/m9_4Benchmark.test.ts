import { describe, expect, it } from 'vitest';
import { runM94Benchmarks, summarizeM94Benchmarks } from './m9_4Benchmarks';

describe('M9.4 piston-engine benchmark runner', () => {
  it('passes all documented independent cases', () => {
    const summary = summarizeM94Benchmarks(runM94Benchmarks());
    expect(summary.total).toBe(12);
    expect(summary.passed).toBe(summary.total);
  });
});
