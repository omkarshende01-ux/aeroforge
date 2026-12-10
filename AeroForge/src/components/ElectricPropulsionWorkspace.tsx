import { useMemo, useState } from 'react';
import type { BatteryPackSpecification, ElectricMotorSpecification, ElectronicSpeedControllerSpecification } from '../domain/propulsion';
import { electricPropulsionMassSummary, evaluateElectricPowertrain } from '../engineering/electricPropulsion';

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

export function ElectricPropulsionWorkspace() {
  const [rpm, setRpm] = useState(5000);
  const [torqueNm, setTorqueNm] = useState(4);
  const [soc, setSoc] = useState(1);
  const [series, setSeries] = useState(20);
  const [parallel, setParallel] = useState(2);
  const result = useMemo(() => evaluateElectricPowertrain({ motor, esc, battery: makeBattery(series, parallel), operatingPoint: { rpm, shaftTorqueNm: torqueNm, method: 'analytical-equivalent-circuit' }, batteryStateOfCharge: soc }), [rpm, torqueNm, soc, series, parallel]);
  const mass = useMemo(() => electricPropulsionMassSummary(motor, esc, makeBattery(series, parallel)), [series, parallel]);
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
  </section>;
}
