import { useMemo, useState } from 'react';
import type { PistonEngineSpecification } from '../domain/propulsion';
import { calculatePistonFuelConsumption, estimatePistonFuelEndurance, evaluatePistonEngine, importPistonEnginePerformanceMap, solvePistonEnginePropellerOperatingPoint } from '../engineering/pistonPropulsion';
import { evaluatePropellerPerformance } from '../engineering/propellerPerformance';
import { m94EngineLibrary } from '../validation/m9_4PistonFixtures';
import { m93PropellerLibrary } from '../validation/m9_3PropellerFixtures';

const format = (value: number | undefined, digits = 1) => Number.isFinite(value) ? value!.toFixed(digits) : '—';
const statusClass = (status: string) => status === 'supported' || status === 'converged-admissible' || status === 'valid' ? 'valid' : status === 'partial' || status === 'multiple-roots' ? 'partial' : 'invalid';

export function PistonPropulsionWorkspace() {
  const [engineIndex, setEngineIndex] = useState(0);
  const [importedEngine, setImportedEngine] = useState<PistonEngineSpecification | undefined>();
  const [importMessage, setImportMessage] = useState('No imported map; using the selected library contract.');
  const [propellerId, setPropellerId] = useState(m93PropellerLibrary[0].id);
  const [condition, setCondition] = useState<'static' | 'forward-flight'>('static');
  const [throttle, setThrottle] = useState(.1);
  const [engineRpm, setEngineRpm] = useState(5000);
  const [airspeed, setAirspeed] = useState(0);
  const [altitude, setAltitude] = useState(0);
  const [fuelMass, setFuelMass] = useState(40);
  const [reserve, setReserve] = useState(.2);
  const [durationH, setDurationH] = useState(1);
  const engine = importedEngine ?? m94EngineLibrary[engineIndex];
  const propeller = m93PropellerLibrary.find((item) => item.id === propellerId) ?? m93PropellerLibrary[0];
  const result = useMemo(() => solvePistonEnginePropellerOperatingPoint({ engine, propeller, altitudeM: altitude, trueAirspeedMs: condition === 'static' ? 0 : airspeed, throttle }), [engine, propeller, altitude, condition, airspeed, throttle]);
  const prescribed = useMemo(() => evaluatePistonEngine({ engine, engineRpm, throttle, altitudeM: altitude }), [engine, engineRpm, throttle, altitude]);
  const displayed = result.root?.engine ?? prescribed;
  const fuel = useMemo(() => calculatePistonFuelConsumption(displayed, durationH * 3600), [displayed, durationH]);
  const endurance = useMemo(() => estimatePistonFuelEndurance(displayed, fuelMass, reserve), [displayed, fuelMass, reserve]);
  const plot = useMemo(() => {
    const sweeps = condition === 'static' ? propeller.staticSweeps : propeller.forwardSweeps;
    if (!sweeps.length) return { engine: '', propeller: '', fuel: '', min: 0, max: 1 };
    const min = Math.min(...sweeps.map((item) => item.rpm)); const max = Math.max(...sweeps.map((item) => item.rpm));
    const rows = Array.from({ length: 25 }, (_, index) => {
      const rpm = min + (max - min) * index / 24;
      const enginePoint = evaluatePistonEngine({ engine, engineRpm: rpm * (engine.gearbox?.engineToPropellerRatio ?? 1), throttle, altitudeM: altitude });
      const propPoint = evaluatePropellerPerformance({ dataset: propeller, condition, rpm, axialInflowVelocityMs: condition === 'static' ? 0 : airspeed, densityKgM3: 1.225, speedOfSoundMs: 340 });
      return { rpm, engineTorque: enginePoint.propellerTorqueNm, propellerTorque: propPoint.absorbedTorqueNm, fuel: enginePoint.fuelFlowKgPerH };
    }).filter((row) => Number.isFinite(row.engineTorque) && Number.isFinite(row.propellerTorque));
    const maxTorque = Math.max(1e-6, ...rows.flatMap((row) => [row.engineTorque!, row.propellerTorque!]));
    const maxFuel = Math.max(1e-6, ...rows.map((row) => row.fuel ?? 0));
    const points = (field: 'engineTorque' | 'propellerTorque' | 'fuel', scale: number) => rows.map((row) => `${35 + (row.rpm - min) / Math.max(max - min, 1) * 370},${105 - (row[field] ?? 0) / scale * 90}`).join(' ');
    return { engine: points('engineTorque', maxTorque), propeller: points('propellerTorque', maxTorque), fuel: points('fuel', maxFuel), min, max };
  }, [engine, propeller, condition, throttle, altitude, airspeed]);

  const importMap = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const source = { id: file.name, url: `user-file://${file.name}`, sha256: 'not-computed-in-browser', bytes: file.size, sourceRevision: 'user import', acquisitionInstructions: 'User-selected local file.', rawFileRetained: false };
      const importedId = `imported-${file.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
      const imported = importPistonEnginePerformanceMap({ format: 'generic-csv', text: String(reader.result ?? ''), engineId: importedId, mapId: `${importedId}-map`, sourceFile: source, provenance: { classification: 'user-entered', sourceName: file.name, operatingConditions: {}, limitations: ['User-imported map; verify source units and operating bounds before use.'] } });
      if (!imported.map) { setImportMessage(`Import unavailable: ${imported.validation.errors.join(' ')}`); return; }
      const base = m94EngineLibrary[engineIndex];
      setImportedEngine({ ...base, id: importedId, manufacturerOrModel: `Imported ${file.name}`, provenance: { ...base.provenance, classification: 'user-entered', sourceName: file.name, limitations: ['User-imported map; no automatic physical validation.'] }, performanceMap: imported.map });
      setImportMessage(`Imported ${file.name}; bounded ${imported.validation.checkedCells}-cell map active.`);
    };
    reader.readAsText(file);
  };

  const violations = [...prescribed.limitViolations, ...(result.root?.limitViolations ?? [])];
  return <section className="piston-propulsion-workspace">
    <div className="electric-heading"><div><small>M9.4 PISTON-ENGINE PROPULSION</small><h2>Engine, propeller &amp; fuel inspector</h2><p>Steady engine–propeller torque equilibrium with bounded map coverage and explicit fuel accounting.</p></div><span className={`electric-status ${statusClass(result.status)}`}>{result.status.toUpperCase()}</span></div>
    <div className="piston-controls">
      <fieldset><legend>ENGINE / MAP</legend><label>Engine<select aria-label="Piston engine selection" value={engineIndex} onChange={(event) => { setImportedEngine(undefined); setEngineIndex(Number(event.target.value)); }} disabled={Boolean(importedEngine)}>{m94EngineLibrary.map((item, index) => <option key={item.id} value={index}>{item.manufacturerOrModel}</option>)}</select></label><label>Import CSV map<input aria-label="Import piston engine map" type="file" accept=".csv,text/csv" onChange={(event) => importMap(event.target.files?.[0])} /></label><p className="piston-import-message">{importMessage}</p></fieldset>
      <fieldset><legend>OPERATING CONDITION</legend><label>Map condition<select aria-label="Piston map condition" value={condition} onChange={(event) => setCondition(event.target.value as 'static' | 'forward-flight')}><option value="static">Static</option><option value="forward-flight">Forward flight</option></select></label><label>Throttle <input aria-label="Piston throttle" type="number" value={throttle} step=".01" onChange={(event) => setThrottle(Number(event.target.value))} /><i>fraction</i></label><label>Engine RPM <input aria-label="Piston engine RPM" type="number" value={engineRpm} step="100" onChange={(event) => setEngineRpm(Number(event.target.value))} /><i>rpm</i></label></fieldset>
      <fieldset><legend>ATMOSPHERE / FUEL</legend><label>Airspeed <input aria-label="Piston airspeed" type="number" value={airspeed} min="0" step="1" onChange={(event) => setAirspeed(Number(event.target.value))} /><i>m/s</i></label><label>Altitude <input aria-label="Piston altitude" type="number" value={altitude} min="0" step="100" onChange={(event) => setAltitude(Number(event.target.value))} /><i>m</i></label><label>Fuel mass <input aria-label="Usable fuel mass" type="number" value={fuelMass} min="0" step="1" onChange={(event) => setFuelMass(Number(event.target.value))} /><i>kg</i></label><label>Reserve <input aria-label="Fuel reserve fraction" type="number" value={reserve} min="0" max=".99" step=".05" onChange={(event) => setReserve(Number(event.target.value))} /><i>fraction</i></label></fieldset>
    </div>
    <div className="piston-source-card"><strong>{engine.manufacturerOrModel}</strong><span>{engine.provenance.classification.toUpperCase()} · {engine.provenance.sourceName} · rated {format(engine.ratedShaftPowerW / 1000, 1)} kW @ {format(engine.ratedRpm, 0)} rpm</span><small>{engine.provenance.limitations.join(' ')}</small></div>
    <div className="piston-results"><article><small>EQUILIBRIUM RPM</small><strong>{format(result.root?.propellerRpm, 0)} <i>prop rpm</i></strong><span>{format(result.root?.engineRpm, 0)} engine rpm</span></article><article><small>THRUST</small><strong>{format(result.root?.propeller.thrustN, 1)} <i>N</i></strong><span>{condition === 'static' ? 'static' : `${format(result.root?.propeller.propellerEfficiency! * 100, 1)}% efficient`}</span></article><article><small>SHAFT POWER</small><strong>{format(displayed.availablePropellerShaftPowerW, 0)} <i>W</i></strong><span>{format(displayed.engineTorqueNm, 2)} N m engine torque</span></article><article><small>FUEL FLOW</small><strong>{format(displayed.fuelFlowKgPerH, 2)} <i>kg/h</i></strong><span>{format(displayed.fuelFlowLPerH, 2)} L/h</span></article><article><small>CONSUMED / PERIOD</small><strong>{format(fuel.fuelConsumedKg, 2)} <i>kg</i></strong><span>{format(durationH, 1)} h constant condition</span></article><article><small>ENDURANCE</small><strong>{format(endurance.enduranceH, 2)} <i>h</i></strong><span>{format(endurance.usableFuelMassKg, 1)} kg usable after reserve</span></article></div>
    <div className="piston-duration"><label>Fuel-consumption period <input aria-label="Fuel consumption duration" type="number" value={durationH} min="0" step=".25" onChange={(event) => setDurationH(Number(event.target.value))} /><i>hours</i></label><span>Constant operating point only; this is not a mission-range prediction.</span></div>
    <div className="piston-plots"><figure><figcaption>Engine / propeller torque versus propeller RPM <span>{result.root ? 'equilibrium marker shown' : 'no equilibrium marker'}</span></figcaption><svg viewBox="0 0 420 130" role="img" aria-label="Engine and propeller torque curves"><line x1="35" y1="105" x2="405" y2="105"/><line x1="35" y1="15" x2="35" y2="105"/><polyline className="piston-engine-line" points={plot.engine}/><polyline className="piston-propeller-line" points={plot.propeller}/>{result.root && <circle className="piston-intersection" cx={35 + (result.root.propellerRpm - plot.min) / Math.max(plot.max - plot.min, 1) * 370} cy="60" r="5"/>}<text x="38" y="122">{format(plot.min, 0)}</text><text x="370" y="122">{format(plot.max, 0)} rpm</text></svg></figure><figure><figcaption>Fuel consumption versus RPM <span>kg/h</span></figcaption><svg viewBox="0 0 420 130" role="img" aria-label="Fuel consumption versus RPM"><line x1="35" y1="105" x2="405" y2="105"/><line x1="35" y1="15" x2="35" y2="105"/><polyline className="piston-fuel-line" points={plot.fuel}/><text x="38" y="122">{format(plot.min, 0)}</text><text x="370" y="122">{format(plot.max, 0)} rpm</text></svg></figure></div>
    <div className="piston-diagnostics"><div><strong>LIMITS / STATE</strong>{violations.length === 0 ? <p className="diagnostic-ok">No supplied engine-limit violations.</p> : violations.map((item) => <p key={`${item.id}-${item.message}`}>{item.severity.toUpperCase()}: {item.message}</p>)}{prescribed.contract.status !== 'supported' && <p>Prescribed point: {prescribed.contract.status} — {prescribed.contract.warnings.join(' ')}</p>}</div><div><strong>PROVENANCE / LIMITATIONS</strong><p>{engine.performanceMap ? `Map ${engine.performanceMap.id}, revision ${engine.performanceMap.revision}; bounded interpolation only.` : 'No performance map is active.'}</p><p>{result.contract.limitations.join(' ')}</p><p>Manufacturer ratings and manufactured fixtures are displayed with their classifications; no unsupported altitude correction is silently applied.</p></div></div>
  </section>;
}
