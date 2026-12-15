import type { VlmWorkspaceRequest, VlmWorkspaceResponse } from '../domain/vlmWorkspace';
import { generateAnalysisMesh } from './analysisGeometry';
import { analyzeVlm } from './vlmAnalysis';
import { freestreamVelocityAircraftAxes } from './vortexElements';

export function validateVlmRequest(request: VlmWorkspaceRequest): string[] {
  const errors: string[] = [];
  if (!Number.isFinite(request.speedMps) || request.speedMps <= 0) errors.push('Airspeed must be positive and finite.');
  if (!Number.isFinite(request.densityKgM3) || request.densityKgM3 <= 0) errors.push('Density must be positive and finite.');
  if (!Number.isFinite(request.betaDeg) || Math.abs(request.betaDeg) >= 90) errors.push('Sideslip must be between -90 and 90 degrees.');
  if (!request.alphaDeg.length || request.alphaDeg.length > 21 || request.alphaDeg.some((a) => !Number.isFinite(a) || Math.abs(a) >= 90)) errors.push('Provide 1–21 angles between -90 and 90 degrees.');
  const ref = request.reference;
  if (![ref.areaM2, ref.spanM, ref.meanChordM].every((v) => Number.isFinite(v) && v > 0) || !ref.momentPointM.every(Number.isFinite)) errors.push('Reference dimensions must be positive and the moment point finite.');
  return errors;
}

/** Executed in a dedicated worker; each sweep point is independently assembled. */
export function executeVlmRequest(request: VlmWorkspaceRequest, send: (response: VlmWorkspaceResponse) => void): void {
  const errors = validateVlmRequest(request);
  if (errors.length) { send({ id: request.id, type: 'error', message: errors.join(' ') }); return; }
  try {
    send({ id: request.id, type: 'stage', message: 'Generating computational mesh' });
    const mesh = generateAnalysisMesh(request.design, request.configuration, request.airfoilLibrary);
    request.alphaDeg.forEach((alphaDeg, index) => {
      send({ id: request.id, type: 'stage', message: `Solving point ${index + 1} of ${request.alphaDeg.length}` });
      const velocity = freestreamVelocityAircraftAxes(request.speedMps, alphaDeg * Math.PI / 180, request.betaDeg * Math.PI / 180);
      if (!velocity) throw new Error('Invalid freestream direction.');
      const result = analyzeVlm(mesh, request.design, { densityKgM3: request.densityKgM3, freestreamVelocityMps: velocity, altitudeM: request.altitudeM }, request.reference, request.sectionalPolar, request.airfoilLibrary);
      send({ id: request.id, type: 'point', index, alphaDeg, result, mesh });
    });
    send({ id: request.id, type: 'complete' });
  } catch (error) { send({ id: request.id, type: 'error', message: error instanceof Error ? error.message : String(error) }); }
}
