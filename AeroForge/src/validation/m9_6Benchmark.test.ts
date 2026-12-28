/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { m96BenchmarkCsv, m96BenchmarkSvg, summarizeM96Benchmarks } from './m9_6Benchmarks';
import { m96Request } from './m9_6Fixtures';

describe('M9.6 integrated sizing verification ledger', () => {
  it('passes independently derived sizing/energy/mass cases and existing regressions', () => {
    const summary = summarizeM96Benchmarks(); expect(summary.total).toBe(30); expect(summary.records.filter((r) => !r.passed)).toEqual([]);
  });
  it('exactly reproduces JSON, CSV and engineering plot artifacts', () => {
    const files = { 'm9_6_integrated_sizing_benchmarks.json': JSON.stringify(summarizeM96Benchmarks(), null, 2) + '\n', 'm9_6_integrated_sizing_benchmarks.csv': m96BenchmarkCsv(), 'm9_6_integrated_sizing_benchmarks.svg': m96BenchmarkSvg(), 'm9_6_piston_fixture_request.json': JSON.stringify(m96Request('piston'), null, 2) + '\n' };
    if (import.meta.env.MODE === 'benchmark-export') { mkdirSync('docs/validation', { recursive: true }); for (const [file, contents] of Object.entries(files)) writeFileSync(`docs/validation/${file}`, contents); }
    for (const [file, contents] of Object.entries(files)) expect(readFileSync(`docs/validation/${file}`, 'utf8').replace(/\r\n/g, '\n')).toBe(contents);
  });
});
