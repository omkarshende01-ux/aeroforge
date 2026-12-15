import { describe, expect, it, vi } from 'vitest';
import { coordinateFormatForFile, polarFormatForFile, readAirfoilImportFile } from './airfoilFileImport';

describe('airfoil file input boundary', () => {
  it('reads text without mutating format metadata', async () => {
    const result = await readAirfoilImportFile({ name: 'polar.csv', text: vi.fn().mockResolvedValue('alpha_deg,cl\n0,0.1') });
    expect(result.value).toEqual({ fileName: 'polar.csv', raw: 'alpha_deg,cl\n0,0.1' });
    expect(result.messages[0]).toMatchObject({ severity: 'info', code: 'file-loaded' });
  });

  it('returns visible errors for rejected and empty reads', async () => {
    const rejected = await readAirfoilImportFile({ name: 'blocked.csv', text: vi.fn().mockRejectedValue(new Error('permission denied')) });
    const empty = await readAirfoilImportFile({ name: 'empty.dat', text: vi.fn().mockResolvedValue('  \n') });
    expect(rejected.value).toBeUndefined();
    expect(rejected.messages[0]).toMatchObject({ severity: 'error', code: 'file-read' });
    expect(rejected.messages[0].message).toContain('permission denied');
    expect(empty.messages[0]).toMatchObject({ severity: 'error', code: 'empty-file' });
  });

  it('selects only unambiguous formats from file extensions', () => {
    const arrayAt = Array.prototype.at;
    let csvFormat;
    Object.defineProperty(Array.prototype, 'at', { configurable: true, value: undefined });
    try { csvFormat = polarFormatForFile('nasa.csv', 'xfoil'); }
    finally { Object.defineProperty(Array.prototype, 'at', { configurable: true, value: arrayAt }); }
    expect(csvFormat).toBe('csv');
    expect(polarFormatForFile('xfoil.pol', 'csv')).toBe('xfoil');
    expect(polarFormatForFile('ambiguous.dat', 'csv')).toBe('csv');
    expect(coordinateFormatForFile('profile.csv', 'selig-dat')).toBe('csv');
    expect(coordinateFormatForFile('profile.dat', 'lednicer-dat')).toBe('lednicer-dat');
  });
});
