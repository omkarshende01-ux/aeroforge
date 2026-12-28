import type { AircraftMassComponent, AircraftMassModel, AircraftMassRequest } from '../domain/aircraftMass';
import type { BatteryPackSpecification, ElectricMotorSpecification, ElectronicSpeedControllerSpecification, ElectricPropellerOperatingPointRequest, PistonEngineSpecification, PropellerPerformanceDataset } from '../domain/propulsion';
import type { PropulsionSizingRequest } from '../domain/propulsionSizing';
import { defaultDesign } from '../domain/types';

// Inputs only. None of these factories calls a production engineering function.
export const m97Source = { classification: 'manufactured-verification' as const, sourceName: 'M9.7 independently specified analytical fixtures', operatingConditions: { role: 'analytical verification only' }, limitations: ['Artificial component values, not measured hardware or an aircraft validation.'] };
export const m97MassSource = { classification: 'manufactured-verification' as const, source: m97Source.sourceName, confidence: 'specified' as const, limitations: m97Source.limitations };
export function m97Motor(): ElectricMotorSpecification {
  return { modelVersion: '1.0.0', id: 'm97-motor', manufacturerOrModel: 'Independent compatible-SI motor', provenance: m97Source, ratedVoltageV: 100, torqueConstantNmPerA: .1, effectiveWindingResistanceOhm: .2, noLoadCurrentA: 1, maximumCurrentA: 200, maximumRotationalSpeedRpm: 12000, maximumTorqueNm: 200, continuousPowerW: 1e6, peakPowerW: 1e6, massKg: 2, installationPositionM: [1, 0, 0], convention: { kvDefinition: 'mechanical-rpm-per-volt', currentDefinition: 'compatible-effective-motor-current', resistanceDefinition: 'compatible-effective-winding', compatibility: 'compatible-si', notes: [] }, validityBounds: { rpm: { minimum: 1, maximum: 12000, unit: 'rpm' } } };
}
export function m97Esc(): ElectronicSpeedControllerSpecification {
  return { modelVersion: '1.0.0', id: 'm97-esc', manufacturerOrModel: 'Independent constant-efficiency ESC', provenance: m97Source, minimumInputVoltageV: 1, maximumInputVoltageV: 200, maximumContinuousInputCurrentA: 1000, maximumPeakInputCurrentA: 1000, motorSideCurrentLimitA: 1000, continuousPowerW: 1e6, peakPowerW: 1e6, efficiency: .9, massKg: 1, installationPositionM: [1, 0, 0] };
}
export function m97Battery(): BatteryPackSpecification {
  return { modelVersion: '1.0.0', id: 'm97-battery', cell: { modelVersion: '1.0.0', chemistry: 'lithium-ion', manufacturerOrModel: 'Artificial 10 V / 1 Ah cell', provenance: m97Source, nominalVoltageV: 10, ratedCapacityAh: 1, cellMassKg: .2, internalResistanceOhm: .04, minimumDischargeVoltageV: .1, maximumChargingVoltageV: 11, continuousDischargeCurrentA: 1000, peakDischargeCurrentA: 1000, initialStateOfCharge: 1, minimumStateOfCharge: .2 }, seriesCellCount: 10, parallelCellCount: 2, packMass: { mode: 'cells-plus-additions', enclosureMassKg: 0, wiringMassKg: 0, connectorsMassKg: 0, coolingMassKg: 0, batteryManagementSystemMassKg: 0 }, packResistanceAdditionOhm: 0, installationPositionM: [2, 0, 0], provenance: m97Source };
}
export function m97Propeller(k = .01): PropellerPerformanceDataset {
  // At explicitly supplied rho=1.225, D=1 m, CP produces Q=k*omega^2.
  const cp = 8 * Math.PI ** 3 * k / 1.225;
  const point = (j: number) => ({ advanceRatio: j, thrustCoefficient: .1, powerCoefficient: cp, rawValues: [j, .1, cp] });
  const sweep = (rpm: number, condition: 'static' | 'forward-flight') => ({ id: `m97-${condition}-${rpm}`, rpm, condition, sourceFileId: 'm97-analytic-map', operatingConditions: {}, observations: condition === 'static' ? [point(0)] : [point(.05), point(1)] });
  return { modelVersion: '1.0.0', id: 'm97-propeller', manufacturer: 'Manufactured', model: 'Constant CT and CP', diameterM: 1, nominalPitchM: .5, bladeCount: 2, dataRevision: 1, provenance: { dataClassification: 'manufactured-verification', sourceName: m97Source.sourceName, sourceUrlOrDocumentReference: 'manufactured://m9.7', sourceFiles: [{ id: 'm97-analytic-map', url: 'manufactured://m9.7/constant-coefficients', rawFileRetained: false }], operatingConditions: { densityKgM3: 1.225 }, uncertaintiesOrLimitations: m97Source.limitations, extractionProcedure: ['Declared CT=.1 and CP=8*pi^3*k/1.225. No production output used.'] }, staticSweeps: [sweep(100, 'static'), sweep(3000, 'static')], forwardSweeps: [sweep(100, 'forward-flight'), sweep(3000, 'forward-flight')] };
}
export function m97Coupled(k = .01): ElectricPropellerOperatingPointRequest {
  const motor = { ...m97Motor(), torqueConstantNmPerA: 1, effectiveWindingResistanceOhm: 1, noLoadCurrentA: 0 };
  const battery = m97Battery(); battery.cell.internalResistanceOhm = 0;
  return { motor, esc: { ...m97Esc(), efficiency: 1 }, battery, propeller: m97Propeller(k), altitudeM: 0, trueAirspeedMs: 0, densityKgM3: 1.225, speedOfSoundMs: 340, effectiveControllerCommand: 1, requestedDatasetRevision: 1 };
}
export function m97Engine(): PistonEngineSpecification {
  const rpmAxis = [1000, 3000, 6000]; const throttleAxis = [.5, 1]; const altitudeAxisM = [0, 2000];
  return { modelVersion: '1.0.0', id: 'm97-engine', manufacturerOrModel: 'Independent constant-torque engine', provenance: m97Source, ratedShaftPowerW: 400 * Math.PI, ratedRpm: 6000, maximumTorqueNm: 3, naturallyAspirated: true, massKg: 2, installationPositionM: [1, 0, 0], operatingLimits: { minimumRpm: 1000, maximumRpm: 6000, ratedRpm: 6000, continuousPowerW: 2000, maximumPowerW: 2000, minimumThrottle: .5, maximumThrottle: 1, maximumAltitudeM: 2000 }, fuel: { type: 'mogas', densityKgPerL: .8, lowerHeatingValueJPerKg: 40e6, dataSource: 'manufactured-verification', limitations: m97Source.limitations }, gearbox: { id: 'm97-gearbox', engineToPropellerRatio: 2, efficiency: .75, dataSource: 'manufactured-verification', limitations: ['Gearbox mass included in engine mass.'] }, performanceMap: { modelVersion: '1.0.0', id: 'm97-engine-map', engineId: 'm97-engine', rpmAxis, throttleAxis, altitudeAxisM, shaftPowerW: altitudeAxisM.map((h) => throttleAxis.map((t) => rpmAxis.map((rpm) => 2 * rpm * 2 * Math.PI / 60 * t * (1 - h / 10000)))), bsfcGPerKWh: altitudeAxisM.map(() => throttleAxis.map(() => rpmAxis.map(() => 300))), revision: 1, provenance: m97Source, limitations: m97Source.limitations } };
}
export function m97MassModel(): AircraftMassModel {
  const specs: Array<[string, number, number]> = [['frame', 10, 0], ['drive', 2, 1], ['controller', 1, 1], ['storage', 4, 2], ['propeller', .5, 1], ['payload', 3, 3]];
  return { modelVersion: '1.0.0', revision: 1, sourceDesignRevision: defaultDesign.revision, assumptions: m97Source.limitations, nodes: [{ kind: 'group', id: 'root', name: 'Aircraft' }, ...specs.map(([id, massKg, x]): AircraftMassComponent => ({ kind: 'component', id, name: id, physicalId: `m97-${id}`, parentId: 'root', category: id === 'payload' ? 'payload' : id === 'storage' ? 'fuel' : 'empty', massKg, positionM: [x, 0, 0], inertia: id === 'frame' ? { kind: 'uniform-box', dimensionsM: [2, 4, 6] } : { kind: 'point-mass' }, loadingBoundsKg: id === 'storage' ? { minimum: .1, maximum: 5 } : id === 'payload' ? { minimum: 0, maximum: 3 } : undefined, provenance: m97MassSource }))] };
}
export function m97MassRequest(): AircraftMassRequest {
  return { model: m97MassModel(), loadingCase: { id: 'loaded', name: 'Loaded', componentMassKg: {} }, authoritativeMassKg: 20.5, closureToleranceKg: .001, referencePositionM: [0, 0, 0], currentModelRevision: 1, currentDesignRevision: defaultDesign.revision };
}
export function m97Sizing(kind: 'electric' | 'piston'): PropulsionSizingRequest {
  const c = m97Coupled();
  const massModel = m97MassModel();
  const electric = { kind: 'electric' as const, id: 'electric', name: 'Independent electric', revision: 1, currentRevision: 1, motor: c.motor, esc: c.esc, battery: c.battery, propeller: c.propeller, requestedPropellerRevision: 1, propellerMass: { massKg: .5, positionM: [1, 0, 0] as const, provenance: m97MassSource }, bindings: { drive: 'drive', controller: 'controller', storage: 'storage', propeller: 'propeller' } };
  const rho = 101325 / (287.05287 * 288.15);
  // Integrated ISA sea-level density differs from rounded 1.225; adjust the INPUT coefficient to preserve the declared analytical load law.
  for (const sweep of [...c.propeller.staticSweeps, ...c.propeller.forwardSweeps]) for (const p of sweep.observations) p.powerCoefficient *= 1.225 / rho;
  const pistonPropeller = m97Propeller(3 / 200 ** 2);
  for (const sweep of [...pistonPropeller.staticSweeps, ...pistonPropeller.forwardSweeps]) for (const p of sweep.observations) p.powerCoefficient *= 1.225 / rho;
  const piston = { kind: 'piston' as const, id: 'piston', name: 'Independent geared piston', revision: 1, currentRevision: 1, engine: m97Engine(), driveMassBasis: 'includes-gearbox' as const, propeller: pistonPropeller, requestedPropellerRevision: 1, propellerMass: electric.propellerMass, bindings: { drive: 'drive', storage: 'storage', propeller: 'propeller' } };
  return { modelVersion: '1.0.0', revision: 1, currentRevision: 1, design: structuredClone(defaultDesign), massModel, currentMassRevision: 1, loadingCase: { id: 'loaded', name: 'Loaded', componentMassKg: {} }, referencePositionM: [0, 0, 0], closureToleranceKg: .001, points: [{ id: 'static', name: 'Independent static requirement', altitudeM: 0, airspeedMs: 0, durationS: kind === 'piston' ? 1800 : 30, command: 1, demand: { kind: 'thrust', thrustN: 0, source: m97Source.sourceName } }], candidates: kind === 'piston' ? [piston] : [electric], reserveFraction: .25, socSampleCount: 3 };
}
