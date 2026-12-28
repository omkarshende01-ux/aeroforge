/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { m95BenchmarkCsv, m95BenchmarkSvg, summarizeM95Benchmarks } from './m9_5Benchmarks';

describe('M9.5 independent aircraft mass benchmark ledger', () => {
  it('passes analytical, loading, bounds, ownership, and propulsion regressions', () => {
    const summary = summarizeM95Benchmarks();
    expect(summary.total).toBe(21); expect(summary.records.filter((r) => !r.passed)).toEqual([]);
    expect(summary.passed).toBe(21);
  });
  it('reproduces JSON, CSV and engineering plot artifacts exactly', () => {
    const files = {
      'm9_5_aircraft_mass_benchmarks.json': JSON.stringify(summarizeM95Benchmarks(), null, 2) + '\n',
      'm9_5_aircraft_mass_benchmarks.csv': m95BenchmarkCsv(),
      'm9_5_aircraft_mass_benchmarks.svg': m95BenchmarkSvg(),
    };
    if (import.meta.env.MODE === 'benchmark-export') { mkdirSync('docs/validation', { recursive: true }); for (const [file, contents] of Object.entries(files)) writeFileSync(`docs/validation/${file}`, contents); }
    for (const [file, contents] of Object.entries(files)) expect(readFileSync(`docs/validation/${file}`, 'utf8').replace(/\r\n/g, '\n')).toBe(contents);
  });
});
