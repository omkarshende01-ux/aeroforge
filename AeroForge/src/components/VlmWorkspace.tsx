import { useEffect, useMemo, useRef, useState } from 'react';
import type { AerodynamicMesh } from '../domain/analysisGeometry';
import type { VlmResult } from '../domain/vlmAnalysis';
import type { VlmWorkspaceRequest, VlmWorkspaceResponse } from '../domain/vlmWorkspace';
import { ANALYSIS_MESH_PRESETS, DEFAULT_ANALYSIS_MESH_CONFIGURATION } from '../engineering/analysisGeometry';
import { standardAtmosphere } from '../engineering/atmosphere';
import { validateVlmRequest } from '../engineering/vlmWorkspace';
import { calculateWingReferenceProperties } from '../engineering/wingGeometry';
import { useDesignStore } from '../state/useDesignStore';
import { Viewport } from './Viewport';
import { WorkspaceErrorBoundary } from './WorkspaceErrorBoundary';
import { VlmOverlay } from './VlmOverlay';
import { VlmPlot } from './VlmPlot';
import { sweepCsv, vlmCsv, vlmJson } from '../engineering/vlmExport';
import type { AerodynamicPanel, AnalysisSurfaceId } from '../domain/analysisGeometry';
import { colorRange, panelValues, stripPlot } from '../engineering/vlmPresentation';
import { VlmWorkerClient } from '../engineering/vlmWorkerClient';

type Point = { alphaDeg: number; result: VlmResult; mesh: AerodynamicMesh };
const number = (n: number | undefined) => n === undefined ? '—' : n.toPrecision(6);

export function VlmWorkspace({ active }: { active: boolean }) {
  const design = useDesignStore((s) => s.design); const airfoilLibrary = useDesignStore((s) => s.airfoilLibrary); const projectMesh = useDesignStore((s) => s.analysisMesh);
  const wing = useMemo(() => calculateWingReferenceProperties(design.wing), [design.wing]);
  const [speed, setSpeed] = useState(50); const [alpha, setAlpha] = useState(4); const [beta, setBeta] = useState(0); const [altitude, setAltitude] = useState(0);
  const [densityOverride, setDensityOverride] = useState(false); const [densityInput, setDensityInput] = useState(1.225);
  const [referenceOverride, setReferenceOverride] = useState(false); const [area, setArea] = useState(wing.projectedAreaM2); const [span, setSpan] = useState(wing.totalSpanM); const [chord, setChord] = useState(wing.meanAerodynamicChordM);
  const [mx, setMx] = useState(0); const [my, setMy] = useState(0); const [mz, setMz] = useState(0);
  const [preset, setPreset] = useState<keyof typeof ANALYSIS_MESH_PRESETS>('coarse');
  const [start, setStart] = useState(-2); const [end, setEnd] = useState(6); const [step, setStep] = useState(2);
  const [points, setPoints] = useState<Point[]>([]); const [status, setStatus] = useState('Not run'); const [key, setKey] = useState('');
  const [showMesh, setShowMesh] = useState(true); const [showNormals, setShowNormals] = useState(false); const [showCollocation, setShowCollocation] = useState(false); const [showVortices, setShowVortices] = useState(true);
  const [mode, setMode] = useState<'none' | 'circulation' | 'lift'>('none'); const [surface, setSurface] = useState<'all' | AnalysisSurfaceId>('wing'); const [showWake, setShowWake] = useState(false); const [showForces, setShowForces] = useState(false); const [fixedRange, setFixedRange] = useState(0); const [selected, setSelected] = useState<AerodynamicPanel>();
  const client = useRef(new VlmWorkerClient(() => new Worker(new URL('../workers/vlm.worker.ts', import.meta.url), { type: 'module' }))); const sequence = useRef(0); const [running, setRunning] = useState(false);
  const density = densityOverride ? densityInput : altitude >= 0 && altitude <= 11000 ? standardAtmosphere(altitude).densityKgM3 : NaN;
  const reference = { areaM2: referenceOverride ? area : wing.projectedAreaM2, spanM: referenceOverride ? span : wing.totalSpanM, meanChordM: referenceOverride ? chord : wing.meanAerodynamicChordM, momentPointM: [mx, my, mz] as const };
  const signature = JSON.stringify({ design, airfoilLibrary, projectMeshRevision: projectMesh?.designRevision, projectMeshConfiguration: projectMesh?.configuration, speed, alpha, beta, altitude, density, reference, preset, start, end, step });
  const stale = !!key && signature !== key;
  useEffect(() => { const current = client.current; return () => { sequence.current++; current.cancel(); }; }, []);
  useEffect(() => { if (!active && running) { sequence.current++; client.current.cancel(); setRunning(false); setStatus('Canceled on leaving workspace'); } }, [active, running]);
  const cancel = () => { sequence.current++; client.current.cancel(); setRunning(false); setStatus('Canceled'); };
  const run = (sweep: boolean) => {
    const angles: number[] = [];
    if (sweep && Number.isFinite(start) && Number.isFinite(end) && Number.isFinite(step) && step > 0 && end >= start) for (let i = 0; i < 22 && start + i * step <= end + 1e-10; i++) angles.push(start + i * step);
    else if (!sweep) angles.push(alpha);
    const request: VlmWorkspaceRequest = { id: ++sequence.current, design: structuredClone(design), airfoilLibrary: structuredClone(airfoilLibrary), configuration: { ...DEFAULT_ANALYSIS_MESH_CONFIGURATION, ...ANALYSIS_MESH_PRESETS[preset] }, speedMps: speed, densityKgM3: density, betaDeg: beta, alphaDeg: angles, reference };
    const errors = validateVlmRequest(request); if (!Number.isFinite(altitude) || altitude < 0 || altitude > 11000) errors.push('Altitude must be between 0 and 11,000 m.');
    if (errors.length) { setStatus(errors.join(' ')); return; }
    setPoints([]); setSelected(undefined); setKey(signature); setRunning(true); setStatus('Starting worker');
    client.current.start(request, (msg: VlmWorkspaceResponse) => { if (msg.id !== sequence.current) return;
      if (msg.type === 'stage') setStatus(msg.message);
      if (msg.type === 'point') setPoints((current) => [...current, { alphaDeg: msg.alphaDeg, result: msg.result, mesh: msg.mesh }]);
      if (msg.type === 'complete' || msg.type === 'error') { setStatus(msg.type === 'complete' ? 'Completed' : `Failed: ${msg.message}`); setRunning(false); }
    }, (message) => { if (request.id !== sequence.current) return; setStatus(`Worker failed: ${message}`); setRunning(false); });
  };
  const current = points.at(-1); const result = current?.result; const valid = !!result?.coefficients;
  const visibleMesh = current && { ...current.mesh, surfaces: current.mesh.surfaces.filter((s) => surface === 'all' || surface === s.id), panels: current.mesh.panels.filter((p) => surface === 'all' || surface === p.parentSurfaceId) };
  const legendRange = current && result ? colorRange(panelValues(current.mesh, result, mode), fixedRange) : 0;
  const exportJson = () => { if (!result || stale || running) return; const blob = new Blob([vlmJson(points, { altitudeM: altitude, densitySource: densityOverride ? 'user' : 'ISA-1976-troposphere', referenceSource: referenceOverride ? 'user' : 'wing geometry' })], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'vlm-results.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); };
  const exportCsv = (kind: 'summary' | 'panels' | 'strips' | 'components' | 'sweep') => { if (!result || stale || running) return; const context = { altitudeM: altitude, densitySource: densityOverride ? 'user' : 'ISA-1976-troposphere', referenceSource: referenceOverride ? 'user' : 'wing geometry' }; const data = kind === 'sweep' ? sweepCsv(points, context) : vlmCsv(result, kind, context); const url = URL.createObjectURL(new Blob([data], { type: 'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = `vlm-${kind}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); };
  const input = (label: string, value: number, setter: (v: number) => void, disabled = false) => <label>{label}<input type="number" disabled={disabled} value={Number.isFinite(value) ? value : ''} onChange={(e) => setter(e.target.value === '' ? NaN : Number(e.target.value))} /></label>;
  return <div className="mesh-workspace vlm-workspace">
    <div className="mesh-viewport"><WorkspaceErrorBoundary workspaceName="3D visualization"><Viewport analysisMesh={visibleMesh} showAnalysisEdges={showMesh} showPanelNormals={showNormals} showCollocationPoints={showCollocation} showBoundVortices={showVortices} analysisOverlay={current && result ? <VlmOverlay mesh={current.mesh} result={result} options={{ mode, surface, wake: showWake, forces: showForces, fixedRange, onSelect: setSelected }} /> : undefined} /></WorkspaceErrorBoundary></div>
    <section className="mesh-panel vlm-panel">
      <div className="mesh-heading"><div><small>WORK IN PROGRESS · FIXED +X WAKE · NEUTRAL CONTROLS</small><h2>Vortex lattice analysis</h2><p>Workspace verification is incomplete. Inviscid attached-flow predictions remain preliminary; induced drag is not total drag.</p></div></div>
      <div className="vlm-controls">
        {input('Airspeed (m/s)', speed, setSpeed)}{input('Angle of attack (deg)', alpha, setAlpha)}{input('Sideslip (deg)', beta, setBeta)}{input('Altitude (m)', altitude, setAltitude)}
        <label><input type="checkbox" checked={densityOverride} onChange={(e) => setDensityOverride(e.target.checked)} /> Override ISA density</label>{input('Density (kg/m³)', density, setDensityInput, !densityOverride)}
        <label>Mesh preset<select value={preset} onChange={(e) => setPreset(e.target.value as typeof preset)}>{Object.keys(ANALYSIS_MESH_PRESETS).map((name) => <option key={name}>{name}</option>)}</select></label>
        <label><input type="checkbox" checked={referenceOverride} onChange={(e) => setReferenceOverride(e.target.checked)} /> Override wing references</label>
        {input('Area (m²)', reference.areaM2, setArea, !referenceOverride)}{input('Span (m)', reference.spanM, setSpan, !referenceOverride)}{input('Mean chord (m)', reference.meanChordM, setChord, !referenceOverride)}{input('Moment x (m)', mx, setMx)}{input('Moment y (m)', my, setMy)}{input('Moment z (m)', mz, setMz)}
      </div>
      <div className="vlm-actions"><button onClick={() => run(false)} disabled={running}>Run Analysis</button><button onClick={cancel} disabled={!running}>Cancel Analysis</button><button onClick={() => { cancel(); setPoints([]); setKey(''); setStatus('Cleared'); }}>Clear Results</button><button onClick={exportJson} disabled={!valid || stale || running}>Export JSON</button><strong>{stale ? 'STALE · ' : ''}{status}</strong></div>
      <div className="vlm-controls">{input('Sweep start (deg)', start, setStart)}{input('Sweep end (deg)', end, setEnd)}{input('Increment (deg)', step, setStep)}<button onClick={() => run(true)} disabled={running}>Run angle sweep</button></div>
      <div className="vlm-controls">{[[showMesh, setShowMesh, 'Mesh'], [showVortices, setShowVortices, 'Bound vortices'], [showNormals, setShowNormals, 'Normals'], [showCollocation, setShowCollocation, 'Collocation']] .map(([checked, setter, label]) => <label key={label as string}><input type="checkbox" checked={checked as boolean} onChange={(e) => (setter as (value: boolean) => void)(e.target.checked)} /> {label as string}</label>)}</div>
      <div className="vlm-controls"><label>Loading display<select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}><option value="none">None</option><option value="circulation">Panel ring circulation</option><option value="lift">Strip lift</option></select></label><label>Surface<select value={surface} onChange={(e) => setSurface(e.target.value as typeof surface)}><option value="all">All</option><option value="wing">Wing</option><option value="horizontal-tail">Horizontal tail</option><option value="vertical-tail">Vertical tail</option></select></label><label><input type="checkbox" checked={showWake} onChange={(e) => setShowWake(e.target.checked)} /> Fixed +x wake (10 m depiction)</label><label><input type="checkbox" checked={showForces} onChange={(e) => setShowForces(e.target.checked)} /> Edge force vectors (relative scale)</label>{input('Color ± range (0 auto)', fixedRange, setFixedRange)}<span>Blue {number(-legendRange)} · pale 0 · red {number(legendRange)} {mode === 'circulation' ? 'm²/s' : mode === 'lift' ? 'N' : ''} ({fixedRange > 0 ? 'fixed' : 'automatic'})</span></div>
      {selected && <div className="vlm-results">Selected panel {selected.id} · {selected.parentSurfaceId} · span {selected.spanIndex}, chord {selected.chordIndex} · ring Γ {number(result?.panelCirculationM2PerS?.[result.panelIds.indexOf(selected.id)])} m²/s. Ring strength is not physical shared-edge strength.</div>}
      <div className="vlm-actions">{(['summary', 'panels', 'strips', 'components', 'sweep'] as const).map((kind) => <button key={kind} disabled={!valid || stale || running} onClick={() => exportCsv(kind)}>Export {kind} CSV</button>)}</div>
      {result && <div className="vlm-results"><h3>Results · α {current.alphaDeg}° · {result.status}{stale ? ' · previous inputs' : ''}</h3>{result.coefficients && result.total && <><p>CL {number(result.coefficients.CL)} · CDi {number(result.coefficients.CDi)} · CY {number(result.coefficients.CY)} · Cl {number(result.coefficients.Cl)} · Cm {number(result.coefficients.Cm)} · Cn {number(result.coefficients.Cn)}</p><p>Lift {number(result.total.liftN)} N · induced drag {number(result.total.inducedDragN)} N · side force {number(result.total.sideForceN)} N · q {number(result.dynamicPressurePa)} Pa</p><p>Aircraft force [N]: {result.total.forceN.map(number).join(', ')} · moment [N m]: {result.total.momentNm.map(number).join(', ')}</p></>}
        {Object.entries(result.components ?? {}).map(([name, load]) => <p key={name}>{name}: force [{load.forceN.map(number).join(', ')}] N; moment [{load.momentNm.map(number).join(', ')}] N m; lift {number(load.liftN)} N; induced drag {number(load.inducedDragN)} N</p>)}
        <details><summary>Numerical diagnostics and warnings</summary><p>Model {result.modelVersion}: {result.formulation}; {result.panelIds.length} panels; max residual {number(result.solverDiagnostics?.absoluteResidualInfinity)} m/s; backward error {number(result.solverDiagnostics?.relativeBackwardError)}; minimum relative pivot proxy {number(result.solverDiagnostics?.minimumRelativePivot)} (not a condition number); pivot growth {number(result.solverDiagnostics?.pivotGrowth)}.</p><p>Assembly {number(result.timingMs.assembly)} ms · factorization {number(result.timingMs.factorization)} ms · substitution {number(result.timingMs.solution)} ms · force recovery {number(result.timingMs.forceRecovery)} ms · total {number(result.timingMs.total)} ms</p>{[...result.warnings, ...result.limitations].map((warning, i) => <p key={i}>{warning}</p>)}</details>
      </div>}
      {points.length > 1 && <div className="vlm-results"><h3>Sweep points</h3>{points.map((p, i) => <p key={i}>α {number(p.alphaDeg)}° · {p.result.status} · CL {number(p.result.coefficients?.CL)} · CDi {number(p.result.coefficients?.CDi)} · Cm {number(p.result.coefficients?.Cm)}</p>)}</div>}
      {result && <div className="vlm-plots">{(surface === 'all' ? (['wing', 'horizontal-tail', 'vertical-tail'] as const) : [surface]).flatMap((id) => (['circulationM2PerS', 'liftN', 'liftPerSpanNPerM'] as const).map((field) => <VlmPlot key={id + field} title={`${id}: ${field}`} xLabel={id === 'vertical-tail' ? 'z m' : 'y m'} yLabel={field === 'circulationM2PerS' ? 'm²/s' : field === 'liftN' ? 'N' : 'N/m'} points={stripPlot(result, id, field)} />))}{(['forceN', 'momentNm'] as const).flatMap((field) => [0, 1, 2].map((axis) => <VlmPlot key={field + axis} connect={false} title={`Component ${field} ${'xyz'[axis]}`} xLabel="component: 0 wing, 1 horizontal, 2 vertical" yLabel={field === 'forceN' ? 'N' : 'N m'} points={(['wing', 'horizontal-tail', 'vertical-tail'] as const).flatMap((id, i) => result.components?.[id] ? [[i, result.components[id]![field][axis]] as [number, number]] : [])} />))}<VlmPlot title="Boundary residual" xLabel="panel index" yLabel="m/s" points={Array.from(result.solverDiagnostics?.residual ?? []).map((v, i) => [i, v])} />{(['CL', 'CDi', 'Cm'] as const).map((field) => <VlmPlot key={field} title={`${field} vs angle`} xLabel="degrees" yLabel={field} points={points.flatMap((p) => p.result.coefficients ? [[p.alphaDeg, p.result.coefficients[field]] as [number, number]] : [])} />)}<VlmPlot title="Induced drag polar" xLabel="CL" yLabel="CDi" points={points.flatMap((p) => p.result.coefficients ? [[p.result.coefficients.CL, p.result.coefficients.CDi] as [number, number]] : [])} /><VlmPlot title="Lift / induced drag" xLabel="degrees" yLabel="L/Di" points={points.flatMap((p) => p.result.total && Math.abs(p.result.total.inducedDragN) > 1e-12 ? [[p.alphaDeg, p.result.total.liftN / p.result.total.inducedDragN] as [number, number]] : [])} /></div>}
    </section>
  </div>;
}
