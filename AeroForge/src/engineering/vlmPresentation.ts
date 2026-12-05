import type { AerodynamicMesh, AnalysisSurfaceId } from '../domain/analysisGeometry';
import type { VlmResult } from '../domain/vlmAnalysis';

export type LoadingMode = 'none' | 'circulation' | 'lift';
export function panelValues(mesh: AerodynamicMesh, result: VlmResult, mode: LoadingMode): (number | undefined)[] {
  const indices = new Map(result.panelIds.map((id, i) => [id, i]));
  const strips = new Map((result.strips ?? []).map((s) => [`${s.surfaceId}:${s.spanIndex}`, s]));
  return mesh.panels.map((p) => mode === 'circulation' ? result.panelCirculationM2PerS?.[indices.get(p.id) ?? -1] : mode === 'lift' ? strips.get(`${p.parentSurfaceId}:${p.spanIndex}`)?.liftN : undefined);
}
export function colorRange(values: (number | undefined)[], fixed: number): number {
  return Number.isFinite(fixed) && fixed > 0 ? fixed : Math.max(0, ...values.filter((v): v is number => v !== undefined && Number.isFinite(v)).map(Math.abs));
}
export function signedColor(value: number, range: number): string {
  const t = Math.max(-1, Math.min(1, range > 0 ? value / range : 0));
  const neutral = 220; const red = t >= 0 ? 235 : Math.round(neutral * (1 + t)); const blue = t <= 0 ? 235 : Math.round(neutral * (1 - t));
  return `rgb(${red},${Math.round(neutral * (1 - Math.abs(t)))},${blue})`;
}
export function stripPlot(result: VlmResult, surface: AnalysisSurfaceId, field: 'circulationM2PerS' | 'liftN' | 'liftPerSpanNPerM'): [number, number][] {
  return (result.strips ?? []).filter((s) => s.surfaceId === surface).map((s) => [(s.spanStartM + s.spanEndM) / 2, s[field]]);
}
