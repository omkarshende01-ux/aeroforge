import type { CoordinateImportFormat, PolarImportFormat } from '../engineering/airfoilData';
import type { ImportMessage, ImportResult } from '../domain/airfoilData';

export type AirfoilImportFile = Pick<File, 'name' | 'text'>;
export type LoadedAirfoilImportFile = { fileName: string; raw: string };

function error(code: string, message: string): ImportMessage { return { severity: 'error', code, message }; }

export async function readAirfoilImportFile(file: AirfoilImportFile): Promise<ImportResult<LoadedAirfoilImportFile>> {
  try {
    const raw = await file.text();
    if (!raw.trim()) return { messages: [error('empty-file', `The selected file "${file.name}" is empty.`)] };
    return { value: { fileName: file.name, raw }, messages: [{ severity: 'info', code: 'file-loaded', message: `Loaded ${file.name}; validate and import to add it to the library.` }] };
  } catch (cause) {
    const detail = cause instanceof Error && cause.message ? ` ${cause.message}` : '';
    return { messages: [error('file-read', `Could not read "${file.name}".${detail}`)] };
  }
}

export function polarFormatForFile(fileName: string, current: PolarImportFormat): PolarImportFormat {
  const normalized = fileName.toLowerCase();
  const dot = normalized.lastIndexOf('.');
  const extension = dot >= 0 ? normalized.slice(dot + 1) : '';
  if (extension === 'csv') return 'csv';
  if (extension === 'pol' || extension === 'txt') return 'xfoil';
  return current;
}

export function coordinateFormatForFile(fileName: string, current: CoordinateImportFormat): CoordinateImportFormat {
  return fileName.toLowerCase().endsWith('.csv') ? 'csv' : current;
}
