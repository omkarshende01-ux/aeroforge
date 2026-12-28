/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { m97Csv, m97Svg, runM97Benchmarks, summarizeM97 } from './m9_7Benchmarks';
import { m97Sources } from './m9_7Sources';

describe('M9.7 independent phase verification', () => {
  const records = runM97Benchmarks();
  it.each(records)('$id $group: $name', (record) => {
    expect(Number.isFinite(record.actual), `${record.reference}; absolute error=${record.absoluteError}; tolerance=${record.tolerance}`).toBe(true);
    expect(record.passed, `${record.actual} versus independent ${record.expected}; ${record.reference}`).toBe(true);
  });
  it('reproduces committed JSON, CSV and engineering plot', () => {
    const files = { 'm9_7_independent_verification.json': JSON.stringify(summarizeM97(), null, 2) + '\n', 'm9_7_independent_verification.csv': m97Csv(), 'm9_7_independent_verification.svg': m97Svg(), 'm9_7_sources.json': JSON.stringify(m97Sources, null, 2) + '\n' };
    if (import.meta.env.MODE === 'benchmark-export') { mkdirSync('docs/validation', { recursive: true }); for (const [name, content] of Object.entries(files)) writeFileSync(`docs/validation/${name}`, content); }
    for (const [name, content] of Object.entries(files)) expect(readFileSync(`docs/validation/${name}`, 'utf8').replace(/\r\n/g, '\n')).toBe(content);
  });
});
