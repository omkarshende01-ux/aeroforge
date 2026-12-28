import { useMemo, useState } from 'react';
import type { BatteryPackSpecification, ElectricMotorSpecification, ElectronicSpeedControllerSpecification } from '../domain/propulsion';
import { electricPropulsionMassSummary, evaluateElectricPowertrain } from '../engineering/electricPropulsion';
import { evaluatePropellerPerformance } from '../engineering/propellerPerformance';
import { solveCoupledElectricPropellerOperatingPoint } from '../engineering/electricPropellerSolver';
import { m93PropellerLibrary } from '../validation/m9_3PropellerFixtures';
import { PistonPropulsionWorkspace } from './PistonPropulsionWorkspace';
import { AircraftMassWorkspace } from './AircraftMassWorkspace';

const provenance = { classification: 'manufactured-verification' as const, sourceName: 'M9.2 manufactured compatibility fixture', limitations: ['Demonstration fixture only; not a physical qualification dataset.'] };

const motor: ElectricMotorSpecification = {
  modelVersion: '1.0.0', id: 'm9.2-demo-motor', manufacturerOrModel: 'M9.2 equivalent-circuit fixture', provenance, ratedVoltageV: 80, kvRpmPerV: 100,
  effectiveWindingResistanceOhm: 0.05, noLoadCurrentA: 2, maximumCurrentA: 100, maximumRotationalSpeedRpm: 8000, continuousPowerW: 5000,
  peakPowerW: 7000, maximumTorqueNm: 12, continuousOperatingDurationS: 30, peakOperatingDurationS: 30, massKg: 8, installationPositionM: [1, 2, 3],
  convention: { kvDefinition: 'mechanical-rpm-per-volt', currentDefinition: 'compatible-effective-motor-current', resistanceDefinition: 'compatible-effective-winding', compatibility: 'compatible-si', notes: [] }, validityBounds: { rpm: { minimum: 0, maximum: 8000, unit: 'rpm' } },
};

const esc: ElectronicSpeedControllerSpecification = {
  modelVersion: '1.0.0', id: 'm9.2-demo-esc', manufacturerOrModel: 'M9.2 ESC fixture', provenance, minimumInputVoltageV: 20,
  maximumInputVoltageV: 80, maximumContinuousInputCurrentA: 120, maximumPeakInputCurrentA: 150, motorSideCurrentLimitA: 110, continuousPowerW: 6000,
  peakPowerW: 7000, efficiency: 0.95, massKg: 0.8, installationPositionM: [0, 0, 0],
};

function makeBattery(seriesCellCount: number, parallelCellCount: number): BatteryPackSpecification {
  return {
    modelVersion: '1.0.0', id: 'm9.2-demo-battery', cell: {
      modelVersion: '1.0.0', chemistry: 'lithium-ion', manufacturerOrModel: 'M9.2 cell fixture', provenance, nominalVoltageV: 3.6,
      ratedCapacityAh: 4.2, cellMassKg: 0.07, internalResistanceOhm: 0.016, maximumChargingVoltageV: 4.2, minimumDischargeVoltageV: 2.5,
      continuousDischargeCurrentA: 45, peakDischargeCurrentA: 60, initialStateOfCharge: 1, minimumStateOfCharge: 0.2,
    }, seriesCellCount, parallelCellCount, packMass: { mode: 'cells-plus-additions', enclosureMassKg: 0.2, wiringMassKg: 0.1, connectorsMassKg: 0.1, coolingMassKg: 0.1, batteryManagementSystemMassKg: 0.1 },
    packResistanceAdditionOhm: 0.02, installationPositionM: [0, 0, 0], provenance,
  };
}

const format = (value: number | undefined, digits = 1) => Number.isFinite(value) ? value!.toFixed(digits) : '—';
const statusClass = (status: string) => status === 'supported' || status === 'valid' ? 'valid' : status === 'partial' ? 'partial' : 'invalid';

function ElectricPropulsionInspector() {
  const [rpm, setRpm] = useState(5000);
  const [torqueNm, setTorqueNm] = useState(4);
  const [soc, setSoc] = useState(1);
  const [series, setSeries] = useState(20);
  const [parallel, setParallel] = useState(2);
  const [propellerId, setPropellerId] = useState(m93PropellerLibrary[2].id);
  const [flightSpeed, setFlightSpeed] = useState(10);
  const [propellerRpm, setPropellerRpm] = useState(4500);
  const [controllerCommand, setControllerCommand] = useState(.68);
  const [propellerCondition, setPropellerCondition] = useState<'static' | 'forward-flight'>('forward-flight');
  const result = useMemo(() => evaluateElectricPowertrain({ motor, esc, battery: makeBattery(series, parallel), operatingPoint: { rpm, shaftTorqueNm: torqueNm, method: 'analytical-equivalent-circuit' }, batteryStateOfCharge: soc }), [rpm, torqueNm, soc, series, parallel]);
  const mass = useMemo(() => electricPropulsionMassSummary(motor, esc, makeBattery(series, parallel)), [series, parallel]);
  const propeller = m93PropellerLibrary.find((item) => item.id === propellerId) ?? m93PropellerLibrary[0];
  const propellerEvaluation = useMemo(() => evaluatePropellerPerformance({ dataset: propeller, condition: propellerCondition, rpm: propellerRpm, axialInflowVelocityMs: propellerCondition === 'static' ? 0 : flightSpeed, densityKgM3: 1.225, speedOfSoundMs: 340 }), [propeller, propellerCondition, propellerRpm, flightSpeed]);
  const coupled = useMemo(() => solveCoupledElectricPropellerOperatingPoint({ motor, esc, battery: makeBattery(series, parallel), propeller, altitudeM: 0, trueAirspeedMs: propellerCondition === 'static' ? 0 : flightSpeed, effectiveControllerCommand: controllerCommand, batteryStateOfCharge: soc }), [propeller, propellerCondition, flightSpeed, controllerCommand, soc, series, parallel]);
  const violations = [...result.motor.limitViolations, ...result.esc.limitViolations, ...result.battery.violations];
  return <section className="electric-propulsion-workspace">
    <div className="electric-heading"><div><small>M9.2 ELECTRIC POWERTRAIN</small><h2>Motor, ESC &amp; battery inspector</h2><p>Evaluate a supplied RPM/shaft-torque point through one shared electrical chain.</p></div><span className={`electric-status ${statusClass(result.contract.status)}`}>{result.contract.status.toUpperCase()}</span></div>
    <div className="electric-controls">
      <fieldset><legend>OPERATING POINT</legend><label>Motor speed <input type="number" value={rpm} min="0" step="100" onChange={(event) => setRpm(Number(event.target.value))} /><i>rpm</i></label><label>Shaft torque <input type="number" value={torqueNm} min="0" step="0.1" onChange={(event) => setTorqueNm(Number(event.target.value))} /><i>N m</i></label></fieldset>
      <fieldset><legend>BATTERY PACK</legend><label>Series cells <input type="number" value={series} min="1" step="1" onChange={(event) => setSeries(Number(event.target.value))} /><i>Ns</i></label><label>Parallel cells <input type="number" value={parallel} min="1" step="1" onChange={(event) => setParallel(Number(event.target.value))} /><i>Np</i></label><label>State of charge <input type="number" value={soc} min="0.2" max="1" step="0.01" onChange={(event) => setSoc(Number(event.target.value))} /><i>fraction</i></label></fieldset>
      <div className="electric-provenance"><strong>DATA CLASSIFICATION</strong><span>MANUFACTURED-VERIFICATION</span><p>Compatible fixture values are visible for wiring and contract verification; they are not measured component data.</p></div>
    </div>
    <div className="electric-metrics">
      <article><small>MOTOR CURRENT</small><strong>{format(result.motor.currentA)} <i>A</i></strong><span>{format(result.motor.terminalVoltageV)} V terminal</span></article>
      <article><small>MOTOR INPUT</small><strong>{format(result.motor.electricalInputPowerW, 0)} <i>W</i></strong><span>{format(result.motor.shaftPowerW, 0)} W shaft</span></article>
      <article><small>ESC LOSS</small><strong>{format(result.esc.lossPowerW, 0)} <i>W</i></strong><span>{format(result.esc.batterySideCurrentA)} A battery side</span></article>
      <article><small>BATTERY TERMINAL</small><strong>{format(result.battery.terminalVoltageV)} <i>V</i></strong><span>{format(result.battery.terminalPowerW, 0)} W delivered</span></article>
      <article><small>OVERALL EFFICIENCY</small><strong>{format((result.overallEfficiency ?? 0) * 100)} <i>%</i></strong><span>{format(result.battery.stateOfCharge * 100)}% SOC</span></article>
      <article><small>PROPULSION MASS</small><strong>{format(mass.ownedMassKg, 2)} <i>kg</i></strong><span>motor + ESC + battery</span></article>
    </div>
    <div className="electric-diagnostics"><div><strong>LIMIT DIAGNOSTICS</strong>{violations.length === 0 ? <span className="diagnostic-ok">No supplied limits exceeded.</span> : violations.map((item) => <p key={`${item.id}-${item.message}`}>{item.id}: {item.message}</p>)}</div><div><strong>MODEL NOTES</strong><p>Equivalent-circuit motor and bounded battery internal-resistance model. No propeller matching, thermal transient, aging, balancing, regeneration or phase-current model is inferred.</p></div></div>
    <section className="propeller-analysis-panel">
      <div className="propeller-analysis-heading"><div><small>M9.3 TRACEABLE PROPELLER LIBRARY</small><h3>Fixed-pitch map and coupled operating point</h3><p>Experimental UIUC source samples are bounded to their declared RPM/J coverage. The combined motor installation is illustrative, not a matched physical validation.</p></div><span className={`electric-status ${coupled.status === 'converged-admissible' ? 'valid' : coupled.status === 'converged-limit-violating' ? 'partial' : 'invalid'}`}>{coupled.status.toUpperCase()}</span></div>
      <div className="propeller-controls"><label>Propeller<select aria-label="Propeller library selection" value={propellerId} onChange={(event) => setPropellerId(event.target.value)}>{m93PropellerLibrary.map((item) => <option key={item.id} value={item.id}>{item.manufacturer} {item.model}</option>)}</select></label><label>Map condition<select aria-label="Propeller map condition" value={propellerCondition} onChange={(event) => setPropellerCondition(event.target.value as 'static' | 'forward-flight')}><option value="forward-flight">Forward flight</option><option value="static">Static</option></select></label><label>Axial inflow <input aria-label="Propeller axial inflow m/s" type="number" value={flightSpeed} min="0" step="1" onChange={(event) => setFlightSpeed(Number(event.target.value))} /><i>m/s</i></label><label>Prescribed RPM <input aria-label="Prescribed propeller RPM" type="number" value={propellerRpm} min="1" step="100" onChange={(event) => setPropellerRpm(Number(event.target.value))} /><i>rpm</i></label><label>Effective command <input aria-label="Effective controller command" type="number" value={controllerCommand} min="0" max="1" step=".01" onChange={(event) => setControllerCommand(Number(event.target.value))} /><i>0–1</i></label></div>
      <div className="propeller-source-card"><strong>{propeller.manufacturer} {propeller.model}</strong><span>{(propeller.diameterM * 1000).toFixed(1)} mm · {propeller.bladeCount} blades · revision {propeller.dataRevision}</span><small>{propeller.provenance.dataClassification.toUpperCase()} · {propeller.provenance.sourceName} · {propeller.provenance.sourceFiles.length} traceable files</small></div>
      <div className="propeller-results"><article><small>MAP STATUS</small><strong>{propellerEvaluation.contract.status.toUpperCase()}</strong><span>{propellerEvaluation.interpolation.sweepIds.join(' / ') || 'No supported interval'}</span></article><article><small>PRESCRIBED THRUST</small><strong>{format(propellerEvaluation.thrustN, 1)} <i>N</i></strong><span>{format(propellerEvaluation.absorbedTorqueNm, 2)} N m absorbed</span></article><article><small>PROP SHAFT POWER</small><strong>{format(propellerEvaluation.absorbedPowerW, 0)} <i>W</i></strong><span>CT {format(propellerEvaluation.thrustCoefficient, 4)} · CP {format(propellerEvaluation.powerCoefficient, 4)}</span></article><article><small>PROP EFFICIENCY</small><strong>{propellerEvaluation.propellerEfficiency === undefined ? 'STATIC' : `${format(propellerEvaluation.propellerEfficiency * 100, 1)}%`}</strong><span>J {format(propellerEvaluation.advanceRatio, 3)} · tip Mach {format(propellerEvaluation.helicalTipMach, 3)}</span></article><article><small>EQUILIBRIUM RPM</small><strong>{format(coupled.root?.rpm, 0)} <i>rpm</i></strong><span>{coupled.status.replaceAll('-', ' ')}</span></article><article><small>COUPLED THRUST</small><strong>{format(coupled.root?.propeller.thrustN, 1)} <i>N</i></strong><span>{format(coupled.root?.battery.currentA)} A battery</span></article></div>
      <div className="propeller-plots"><figure><figcaption>CT / CP versus advance ratio <span>selected sweep</span></figcaption><svg viewBox="0 0 420 130" role="img" aria-label="Thrust and power coefficient plot"><line x1="35" y1="105" x2="405" y2="105"/><line x1="35" y1="15" x2="35" y2="105"/><polyline className="propeller-ct-line" points={propeller.forwardSweeps[0]?.observations.map((point) => `${35 + point.advanceRatio / .75 * 370},${105 - point.thrustCoefficient / .12 * 90}`).join(' ') ?? ''}/><polyline className="propeller-cp-line" points={propeller.forwardSweeps[0]?.observations.map((point) => `${35 + point.advanceRatio / .75 * 370},${105 - point.powerCoefficient / .06 * 90}`).join(' ') ?? ''}/><text x="38" y="122">J 0</text><text x="376" y="122">J .75</text></svg></figure><figure><figcaption>Motor / propeller torque <span>{coupled.root ? 'calculated intersection' : 'no invented marker'}</span></figcaption><svg viewBox="0 0 420 130" role="img" aria-label="Motor and propeller torque plot"><line x1="35" y1="105" x2="405" y2="105"/><line x1="35" y1="15" x2="35" y2="105"/>{coupled.root && <circle className="propeller-intersection" cx={35 + Math.max(0, Math.min(1, (coupled.root.rpm - 3000) / 3500)) * 370} cy="65" r="5"/>}<text x="38" y="122">3k rpm</text><text x="368" y="122">6.5k rpm</text></svg></figure></div>
      <div className="propeller-diagnostics"><div><strong>COUPLED SOLVER</strong><p>Intervals: {coupled.admissibleRpmIntervals.map((interval) => `${format(interval[0], 0)}–${format(interval[1], 0)} rpm`).join(', ') || 'none'}</p><p>Torque residual: {format(coupled.convergence.finalTorqueResidualNm, 6)} N m · electrical residual: {format(coupled.convergence.finalElectricalResidualW, 4)} W</p><p>Iterations: {coupled.convergence.iterationCount} · command law: effective motor voltage = command × battery bus</p></div><div><strong>LIMITS / PROVENANCE</strong>{coupled.root?.limitViolations.length ? coupled.root.limitViolations.map((item) => <p key={`${item.id}-${item.message}`}>{item.message}</p>) : <p className="diagnostic-ok">No coupled component-limit violations.</p>}<p>Experimental source data are not blended across propeller identities, static/forward-flight conditions, or unsupported J intervals.</p></div></div>
    </section>
  </section>;
}

export function ElectricPropulsionWorkspace() {
  const [mode, setMode] = useState<'electric' | 'piston' | 'mass'>('electric');
  return <section className="propulsion-mode-workspace">
    <nav className="propulsion-mode-tabs" aria-label="Propulsion type"><button className={mode === 'electric' ? 'active' : ''} onClick={() => setMode('electric')}>Electric propulsion</button><button className={mode === 'piston' ? 'active' : ''} onClick={() => setMode('piston')}>Piston propulsion</button><button className={mode === 'mass' ? 'active' : ''} onClick={() => setMode('mass')}>Aircraft mass &amp; loading</button></nav>
    <div hidden={mode !== 'electric'}><ElectricPropulsionInspector /></div>
    <div hidden={mode !== 'piston'}><PistonPropulsionWorkspace /></div>
    <div hidden={mode !== 'mass'}><AircraftMassWorkspace /></div>
  </section>;
}
