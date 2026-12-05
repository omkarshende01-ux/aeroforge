import { describe, expect, it } from 'vitest';
import { defaultDesign } from '../domain/types';
import { emptyAirfoilLibrary } from '../domain/airfoilData';
import type { VlmWorkspaceRequest, VlmWorkspaceResponse } from '../domain/vlmWorkspace';
import { DEFAULT_ANALYSIS_MESH_CONFIGURATION, generateAnalysisMesh } from './analysisGeometry';
import { analyzeVlm } from './vlmAnalysis';
import { executeVlmRequest, validateVlmRequest } from './vlmWorkspace';
import { freestreamVelocityAircraftAxes } from './vortexElements';
import { sweepCsv, vlmCsv, vlmJson } from './vlmExport';
import { colorRange, panelValues, signedColor, stripPlot } from './vlmPresentation';
import { VlmWorkerClient } from './vlmWorkerClient';
import { calculateWingReferenceProperties } from './wingGeometry';

const request: VlmWorkspaceRequest = { id: 37, design: structuredClone(defaultDesign), airfoilLibrary: emptyAirfoilLibrary(), configuration: { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, surfaceIds: ['wing'], chordwisePanels: 1, spanwisePanelsPerSection: 1 }, speedMps: 50, betaDeg: 0, densityKgM3: 1.225, alphaDeg: [4], reference: { areaM2: 18, spanM: 12, meanChordM: 1.555, momentPointM: [0, 0, 0] } };

describe('VLM workspace worker execution', () => {
  it('preserves the M7.3 default-aircraft preset regressions', () => {
    const design = structuredClone(defaultDesign); const wing = calculateWingReferenceProperties(design.wing);
    const reference = { areaM2: wing.projectedAreaM2, spanM: wing.totalSpanM, meanChordM: wing.meanAerodynamicChordM, momentPointM: [0, 0, 0] as const };
    for (const [resolution, expectedCL, expectedCDi] of [[4, 0.454621, 0.00761401], [8, 0.465109, 0.00836239]]) {
      const responses: VlmWorkspaceResponse[] = [];
      executeVlmRequest({ ...request, design, configuration: { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, chordwisePanels: resolution, spanwisePanelsPerSection: resolution }, reference }, (response) => responses.push(response));
      const point = responses.find((response) => response.type === 'point');
      if (point?.type !== 'point' || !point.result.coefficients) throw new Error('Missing solved result');
      expect(point.result.coefficients.CL).toBeCloseTo(expectedCL, 6);
      expect(point.result.coefficients.CDi).toBeCloseTo(expectedCDi, 8);
    }
  }, 30000);
  it('rejects invalid inputs and unbounded sweeps', () => {
    expect(validateVlmRequest({ ...request, speedMps: 0 })).not.toHaveLength(0);
    expect(validateVlmRequest({ ...request, alphaDeg: Array(22).fill(0) })).not.toHaveLength(0);
  });
  it('sends identified progress and agrees with the direct solver', () => {
    const responses: VlmWorkspaceResponse[] = [];
    executeVlmRequest(request, (response) => responses.push(response));
    const point = responses.find((r) => r.type === 'point');
    expect(point?.type).toBe('point'); if (point?.type !== 'point') throw new Error('Missing point');
    const mesh = generateAnalysisMesh(request.design, request.configuration, request.airfoilLibrary);
    const direct = analyzeVlm(mesh, request.design, { densityKgM3: 1.225, freestreamVelocityMps: freestreamVelocityAircraftAxes(50, 4 * Math.PI / 180, 0)! }, request.reference);
    expect(point.result.coefficients).toEqual(direct.coefficients);
    expect(responses.every((r) => r.id === 37)).toBe(true);
    expect(responses.at(-1)?.type).toBe('complete');
    expect(vlmCsv(point.result, 'panels')).toContain('ring_circulation_m2_s');
    expect(vlmCsv(point.result, 'summary')).toContain(String(direct.coefficients?.CL));
    expect(panelValues(mesh, point.result, 'circulation')[0]).toBe(point.result.panelCirculationM2PerS?.[point.result.panelIds.indexOf(mesh.panels[0].id)]);
    expect(stripPlot(point.result, 'wing', 'liftN').reduce((sum, point) => sum + point[1], 0)).toBeCloseTo(point.result.components!.wing!.liftN, 8);
    expect(vlmCsv(point.result, 'summary', { altitudeM: 12, densitySource: 'ISA', referenceSource: 'wing' })).toContain('"altitude_m","12"');
    const context = { altitudeM: 12, densitySource: 'ISA', referenceSource: 'wing' };
    const json = JSON.parse(vlmJson([{ alphaDeg: 4, result: point.result, mesh }], context));
    expect(json.points[0].result.panelCirculationM2PerS).toEqual(Array.from(direct.panelCirculationM2PerS!));
    expect(json.altitudeM).toBe(12);
    expect(sweepCsv([{ alphaDeg: 4, result: point.result }], context)).toContain(String(direct.coefficients?.CL));
    for (const kind of ['panels', 'strips', 'components'] as const) expect(vlmCsv(point.result, kind, context)).toContain('"design_revision"');
  });
  it('preserves failed sweep points as results rather than inventing coefficients', () => {
    const responses: VlmWorkspaceResponse[] = [];
    executeVlmRequest({ ...request, alphaDeg: [1, 2], configuration: { ...request.configuration, surfaceIds: [] } }, (response) => responses.push(response));
    const points = responses.filter((r) => r.type === 'point');
    expect(points).toHaveLength(2);
    for (const point of points) if (point.type === 'point') { expect(point.result.status).toBe('invalid'); expect(point.result.coefficients).toBeUndefined(); }
  });
  it('uses a signed symmetric color range and handles absent data', () => {
    expect(colorRange([undefined, -4, 2], 0)).toBe(4);
    expect(colorRange([-4, 2], 8)).toBe(8);
    expect(signedColor(-4, 4)).not.toBe(signedColor(4, 4));
    expect(colorRange([], 0)).toBe(0);
  });
  it('terminates workers and ignores stale and wrong-id responses', () => {
    const workers: { onmessage: ((event: MessageEvent<VlmWorkspaceResponse>) => void) | null; onerror: ((event: ErrorEvent) => void) | null; terminated: boolean; terminate(): void; postMessage(): void }[] = [];
    const client = new VlmWorkerClient(() => { const worker = { onmessage: null, onerror: null, terminated: false, terminate() { this.terminated = true; }, postMessage() {} }; workers.push(worker); return worker as unknown as Worker; });
    const received: VlmWorkspaceResponse[] = []; client.start(request, (r) => received.push(r), () => {});
    const first = workers[0]; client.start({ ...request, id: 38 }, (r) => received.push(r), () => {});
    expect(first.terminated).toBe(true);
    first.onmessage?.({ data: { id: 37, type: 'complete' } } as MessageEvent<VlmWorkspaceResponse>);
    workers[1].onmessage?.({ data: { id: 37, type: 'complete' } } as MessageEvent<VlmWorkspaceResponse>);
    expect(received).toHaveLength(0);
    workers[1].onmessage?.({ data: { id: 38, type: 'stage', message: 'working' } } as MessageEvent<VlmWorkspaceResponse>);
    client.cancel(); expect(workers[1].terminated).toBe(true);
    workers[1].onmessage?.({ data: { id: 38, type: 'complete' } } as MessageEvent<VlmWorkspaceResponse>);
    expect(received).toHaveLength(1);
  });
});
