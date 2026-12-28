import type { AircraftLoadingCase, AircraftMassComponent, AircraftMassModel } from '../domain/aircraftMass';
import type { PropulsionCandidateResult, PropulsionSizingCandidate, PropulsionSizingPoint, PropulsionSizingRequest, PropulsionSizingResult, SizingPointResult, SizingPointSample } from '../domain/propulsionSizing';
import { evaluateAircraftMass } from './aircraftMass';
import { electricPropulsionMassComponents, scaleBatteryPack } from './electricPropulsion';
import { solveCoupledElectricPropellerOperatingPoint } from './electricPropellerSolver';
import { calculatePistonFuelConsumption, calculatePistonPropulsionMassAccounting, solvePistonEnginePropellerOperatingPoint } from './pistonPropulsion';
import { standardAtmosphere } from './atmosphere';
import { calculateMetrics } from './metrics';

const finite = Number.isFinite;
const positive = (v: number) => finite(v) && v > 0;
const nonnegative = (v: number) => finite(v) && v >= 0;
const limitations = [
  'Finite supplied-candidate sizing only; no invented motor/engine scaling or unbounded optimization.',
  'Declared steady operating-point duration budget, not a flight mission, range or takeoff simulation.',
  'Electric budget uses the maximum-current sampled SOC point for each duration; sampled coverage is not a continuous-SOC proof.',
  'Fuel reserve is applied once to usable fuel, excluding unusable fuel. Battery reserve is one SOC floor, not an extra efficiency loss.',
  'Mass/CG/inertia results are proposals; authoritative aircraft mass and geometry are unchanged.',
];

function newCandidate(c: PropulsionSizingCandidate): PropulsionCandidateResult {
  return { id: c.id, name: c.name, kind: c.kind, status: 'invalid', points: [], diagnostics: [], provenance: [c.propeller.provenance.sourceName, c.propeller.provenance.dataClassification, c.propellerMass.provenance.source, c.kind === 'electric' ? c.motor.provenance.sourceName : c.engine.provenance.sourceName], limitations: [...limitations] };
}

/** Make a distinct proposal by replacing explicitly identified leaves, not by appending to aggregate masses. */
function proposalModel(request: PropulsionSizingRequest, c: PropulsionSizingCandidate): AircraftMassModel {
  const model = structuredClone(request.massModel);
  const ids = Object.values(c.bindings).filter((id): id is string => id !== undefined);
  if (new Set(ids).size !== ids.length) throw new Error('Drive/controller/storage/propeller must bind to distinct component leaves.');
  const slot = (id: string | undefined): AircraftMassComponent => {
    const node = model.nodes.find((n) => n.id === id);
    if (!node || node.kind !== 'component') throw new Error(`Missing mass component binding: ${id ?? 'controller'}.`);
    if (Object.hasOwn(request.loadingCase.componentMassKg, node.id)) throw new Error(`Sizing-owned slot ${node.id} cannot also be overridden by the loading case.`);
    return node;
  };
  const replace = (id: string | undefined, physicalId: string, massKg: number | undefined, positionM: readonly [number, number, number] | undefined, category: AircraftMassComponent['category'], source: string, classification: AircraftMassComponent['provenance']['classification']) => {
    const node = slot(id);
    if (massKg === undefined || !nonnegative(massKg) || !positionM || !positionM.every(finite)) throw new Error(`Missing/invalid source mass or installation position for ${physicalId}.`);
    if (node.inertia?.kind === 'supplied-tensor' && node.massKg !== massKg) throw new Error(`${node.id}: supplied intrinsic tensor cannot be scaled to a different candidate mass.`);
    Object.assign(node, { physicalId, massKg, positionM: [...positionM], category, provenance: { classification, source, confidence: 'preliminary', limitations: ['Proposed replacement of a declared mass slot; primitive inertia, if supplied, uses fixed dimensions.'] } });
    if (category !== 'fuel') node.loadingBoundsKg = undefined;
  };
  const driveProvenance = c.kind === 'electric' ? c.motor.provenance : c.engine.provenance;
  const cls = driveProvenance.classification === 'manufactured-verification' ? 'manufactured-verification' : driveProvenance.classification === 'manufacturer-supplied' ? 'manufacturer-supplied' : 'entered';
  if (c.kind === 'electric') {
    const ledger = electricPropulsionMassComponents(c.motor, c.esc, c.battery);
    const motor = ledger.find((n) => n.kind === 'motor'); const controller = ledger.find((n) => n.kind === 'controller'); const battery = ledger.find((n) => n.kind === 'battery-system');
    replace(c.bindings.drive, c.motor.id, motor?.massKg, motor?.positionM, 'empty', c.motor.provenance.sourceName, cls);
    replace(c.bindings.controller, c.esc.id, controller?.massKg, controller?.positionM, 'empty', c.esc.provenance.sourceName, c.esc.provenance.classification === 'manufactured-verification' ? 'manufactured-verification' : 'entered');
    replace(c.bindings.storage, c.battery.id, battery?.massKg, battery?.positionM, 'battery', c.battery.provenance.sourceName, c.battery.provenance.classification === 'manufactured-verification' ? 'manufactured-verification' : 'entered');
  } else {
    if (c.engine.gearbox && c.driveMassBasis !== 'includes-gearbox') throw new Error('Engine mass coverage of the gearbox must be explicitly declared; unspecified installation mass is unsupported.');
    if (c.bindings.controller) throw new Error('A piston candidate cannot use an electric controller binding.');
    const ledger = calculatePistonPropulsionMassAccounting(c.engine, 0, [0, 0, 0]);
    const engine = ledger.components.find((n) => n.kind === 'engine');
    replace(c.bindings.drive, c.engine.id, engine?.massKg, engine?.positionM, 'empty', c.engine.provenance.sourceName, cls);
    const fuel = slot(c.bindings.storage);
    if (fuel.category !== 'fuel' || !fuel.loadingBoundsKg) throw new Error('Piston storage must bind to a fuel component with unusable/capacity bounds.');
  }
  replace(c.bindings.propeller, c.propeller.id, c.propellerMass.massKg, c.propellerMass.positionM, 'empty', c.propellerMass.provenance.source, c.propellerMass.provenance.classification);
  return model;
}

function socSamples(c: Extract<PropulsionSizingCandidate, { kind: 'electric' }>, request: PropulsionSizingRequest): number[] {
  const minimum = Math.max(request.reserveFraction, c.battery.cell.minimumStateOfCharge);
  const initial = c.battery.cell.initialStateOfCharge;
  if (minimum > initial) throw new Error('Requested battery reserve exceeds the initial SOC.');
  const values = Array.from({ length: request.socSampleCount }, (_, i) => i === 0 ? minimum : i === request.socSampleCount - 1 ? initial : minimum + (initial - minimum) * i / (request.socSampleCount - 1));
  for (const map of [c.battery.cell.openCircuitVoltageVsSoc, c.battery.cell.resistanceVsSoc]) for (const p of map ?? []) if (p.coordinate >= minimum && p.coordinate <= initial) values.push(p.coordinate);
  return [...new Set(values)].sort((a, b) => a - b);
}

function evaluatePoint(request: PropulsionSizingRequest, c: PropulsionSizingCandidate, p: PropulsionSizingPoint): SizingPointResult {
  const result: SizingPointResult = { pointId: p.id, name: p.name, status: 'supported', samples: [], diagnostics: [] };
  const a = standardAtmosphere(p.altitudeM);
  const fail = (status: SizingPointResult['status'], message: string) => { result.status = status; result.diagnostics.push(message); };
  if (c.kind === 'electric') {
    const sampledSoc = socSamples(c, request);
    for (const soc of sampledSoc) scaleBatteryPack(c.battery, soc); // reject missing SOC-map support before numerical matching
    for (const soc of sampledSoc) {
      const solve = solveCoupledElectricPropellerOperatingPoint({ motor: c.motor, esc: c.esc, battery: c.battery, propeller: c.propeller, altitudeM: p.altitudeM, trueAirspeedMs: p.airspeedMs, densityKgM3: a.densityKgM3, speedOfSoundMs: a.speedOfSoundMs, effectiveControllerCommand: p.command, batteryStateOfCharge: soc, requestedDatasetRevision: c.requestedPropellerRevision });
      const root = solve.root;
      if (!root || solve.status !== 'converged-admissible' || root.limitViolations.length || root.propeller.contract.status !== 'supported') { fail(solve.status === 'invalid-input' ? 'invalid' : solve.status === 'multiple-roots' || solve.status === 'unsupported-map-coverage' ? 'unsupported' : 'infeasible', `SOC ${soc}: ${solve.status}. ${solve.contract.warnings.join(' ')}`); continue; }
      const motor = root.motor; const esc = root.esc;
      // Duration limits are evaluated here, since the scalar equilibrium solver has no duration input.
      if ((c.motor.continuousOperatingDurationS !== undefined && p.durationS > c.motor.continuousOperatingDurationS) || (c.motor.continuousPowerW !== undefined && root.shaftPowerW > c.motor.continuousPowerW)) { fail('infeasible', 'Declared duration or continuous motor power limit exceeded; no peak-duty allowance is inferred.'); continue; }
      const loss = root.componentLossesW.total;
      result.samples.push({ soc, rpm: root.rpm, thrustN: root.propeller.thrustN, torqueNm: root.propellerAbsorbedTorqueNm, shaftPowerW: root.shaftPowerW, usefulPowerW: root.propeller.usefulThrustPowerW, efficiency: root.propellerEfficiency, sourcePowerW: root.battery.storedElectricalPowerW, terminalPowerW: root.battery.terminalPowerW, currentA: root.battery.currentA, gearboxLossW: 0, totalLossW: loss, torqueResidualNm: root.torqueResidualNm, powerResidualW: root.battery.storedElectricalPowerW - root.shaftPowerW - loss, warnings: [...motor.contract.warnings, ...esc.contract.warnings, ...root.propeller.warnings] });
    }
    result.budgetSample = result.samples.reduce<SizingPointSample | undefined>((best, sample) => !best || sample.currentA! > best.currentA! ? sample : best, undefined);
  } else {
    const solve = solvePistonEnginePropellerOperatingPoint({ engine: c.engine, propeller: c.propeller, altitudeM: p.altitudeM, trueAirspeedMs: p.airspeedMs, densityKgM3: a.densityKgM3, speedOfSoundMs: a.speedOfSoundMs, throttle: p.command, requestedDatasetRevision: c.requestedPropellerRevision });
    const root = solve.root;
    if (!root || solve.status !== 'converged-admissible' || root.limitViolations.length || root.propeller.contract.status !== 'supported') { fail(solve.status === 'multiple-roots' || solve.status === 'unsupported-map-coverage' ? 'unsupported' : solve.status === 'invalid-input' ? 'invalid' : 'infeasible', `${solve.status}. ${root?.limitViolations.map((v) => v.message).join(' ') ?? ''}`); return result; }
    const fuel = calculatePistonFuelConsumption(root.engine, p.durationS);
    if (fuel.status !== 'valid' || root.engine.fuelEnergyRateW === undefined) { fail('unsupported', 'BSFC/direct fuel flow and supplied fuel LHV are required for integrated fuel/energy accounting.'); return result; }
    const power = root.engine.availableEngineShaftPowerW!;
    const sample: SizingPointSample = { rpm: root.propellerRpm, thrustN: root.propeller.thrustN, torqueNm: root.propellerAbsorbedTorqueNm, shaftPowerW: root.shaftPowerW, usefulPowerW: root.propeller.usefulThrustPowerW, efficiency: root.propeller.propellerEfficiency, sourcePowerW: root.engine.fuelEnergyRateW, fuelFlowKgPerH: root.fuelFlowKgPerH, gearboxLossW: root.engine.gearboxLossW!, totalLossW: root.engine.fuelEnergyRateW - root.shaftPowerW, torqueResidualNm: root.torqueResidualNm, powerResidualW: power - root.shaftPowerW - root.engine.gearboxLossW!, warnings: root.engine.warnings };
    if (sample.totalLossW < 0) { fail('invalid', 'Supplied fuel energy is below delivered shaft energy; incompatible fuel/power data.'); return result; }
    result.samples = [sample]; result.budgetSample = sample;
  }
  for (const s of result.samples) {
    const values = [s.rpm, s.thrustN, s.torqueNm, s.shaftPowerW, s.sourcePowerW, s.totalLossW, s.torqueResidualNm, s.powerResidualW];
    if (!values.every(finite) || s.sourcePowerW < 0 || s.shaftPowerW < 0 || Math.abs(s.torqueResidualNm) > 1e-5 || Math.abs(s.powerResidualW) > Math.max(.01, s.shaftPowerW * 1e-4)) fail('infeasible', 'Operating-point numerical residual or energy consistency gate failed.');
  }
  if (result.budgetSample && result.status === 'supported') {
    const s = result.budgetSample;
    result.shaftEnergyJ = s.shaftPowerW * p.durationS; result.sourceEnergyJ = s.sourcePowerW * p.durationS; result.lossEnergyJ = s.totalLossW * p.durationS; result.usefulEnergyJ = s.usefulPowerW * p.durationS;
  }
  return result;
}

function massAt(request: PropulsionSizingRequest, model: AircraftMassModel, loadingCase: AircraftLoadingCase) {
  return evaluateAircraftMass({ model, loadingCase, authoritativeMassKg: request.design.massKg, closureToleranceKg: request.closureToleranceKg, referencePositionM: request.referencePositionM, currentModelRevision: request.currentMassRevision, currentDesignRevision: request.design.revision, cgLimits: request.cgLimits });
}

function evaluateCandidate(request: PropulsionSizingRequest, c: PropulsionSizingCandidate): PropulsionCandidateResult {
  const r = newCandidate(c);
  if (c.revision !== c.currentRevision || c.requestedPropellerRevision !== c.propeller.dataRevision) return { ...r, status: 'stale', diagnostics: ['Candidate or propeller source revision changed.'] };
  try {
    const model = proposalModel(request, c); r.proposalModel = model;
    const preflight = massAt(request, model, request.loadingCase);
    if (preflight.status === 'invalid' || preflight.status === 'stale') return { ...r, status: preflight.status, diagnostics: preflight.errors.length ? preflight.errors : preflight.warnings };
    r.points = request.points.map((p) => evaluatePoint(request, c, p));
    if (r.points.some((p) => p.status !== 'supported')) { r.status = r.points.some((p) => p.status === 'invalid') ? 'invalid' : r.points.some((p) => p.status === 'unsupported') ? 'unsupported' : 'infeasible'; r.diagnostics.push(...r.points.flatMap((p) => p.diagnostics)); return r; }
    r.shaftEnergyJ = r.points.reduce((sum, p) => sum + p.shaftEnergyJ!, 0);
    r.sourceEnergyJ = r.points.reduce((sum, p) => sum + p.sourceEnergyJ!, 0);
    r.lossEnergyJ = r.points.reduce((sum, p) => sum + p.lossEnergyJ!, 0);
    r.energyResidualJ = r.sourceEnergyJ - r.shaftEnergyJ - r.lossEnergyJ;
    const startCase = structuredClone(request.loadingCase); const endCase = structuredClone(request.loadingCase);
    if (c.kind === 'electric') {
      const scaling = scaleBatteryPack(c.battery);
      r.reserveSoc = Math.max(c.battery.cell.minimumStateOfCharge, request.reserveFraction);
      r.requiredChargeAh = r.points.reduce((sum, point, i) => sum + point.budgetSample!.currentA! * request.points[i].durationS / 3600, 0);
      r.availableChargeAh = scaling.capacityAh * (c.battery.cell.initialStateOfCharge - r.reserveSoc);
      r.finalSocEstimate = c.battery.cell.initialStateOfCharge - r.requiredChargeAh / scaling.capacityAh;
      r.terminalEnergyJ = r.points.reduce((sum, point, i) => sum + point.budgetSample!.terminalPowerW! * request.points[i].durationS, 0);
      if (r.requiredChargeAh > r.availableChargeAh + 1e-9) r.diagnostics.push('Battery charge budget exceeds available capacity above the single reserve SOC floor.');
    } else {
      const fuel = model.nodes.find((n): n is AircraftMassComponent => n.kind === 'component' && n.id === c.bindings.storage)!;
      const bounds = fuel.loadingBoundsKg!;
      r.requiredFuelKg = r.points.reduce((sum, point, i) => sum + point.budgetSample!.fuelFlowKgPerH! * request.points[i].durationS / 3600, 0);
      r.unusableFuelKg = bounds.minimum; r.reserveFuelKg = r.requiredFuelKg * request.reserveFraction / (1 - request.reserveFraction);
      r.loadedFuelKg = r.unusableFuelKg + r.requiredFuelKg + r.reserveFuelKg;
      if (r.loadedFuelKg > bounds.maximum + 1e-9) { r.status = 'infeasible'; r.diagnostics.push('Sized fuel including reserve and unusable fuel exceeds declared tank capacity.'); return r; }
      startCase.componentMassKg[fuel.id] = r.loadedFuelKg;
      endCase.componentMassKg[fuel.id] = r.unusableFuelKg + r.reserveFuelKg;
    }
    r.startMass = massAt(request, model, startCase); r.endMass = massAt(request, model, endCase);
    if ([r.startMass, r.endMass].some((m) => m.status === 'invalid')) { r.status = 'invalid'; r.diagnostics.push(...r.startMass.errors, ...r.endMass.errors); return r; }
    r.massResidualKg = r.startMass.totalMassKg! - r.endMass.totalMassKg! - (r.requiredFuelKg ?? 0);
    const metrics = calculateMetrics(request.design); const mass = r.startMass.totalMassKg!;
    for (let i = 0; i < request.points.length; i++) {
      const p = request.points[i]; const row = r.points[i];
      if (p.demand.kind === 'thrust') row.requiredThrustN = p.demand.thrustN;
      else {
        if (p.airspeedMs === 0) { row.status = 'unsupported'; row.diagnostics.push('Static demand needs explicit thrust; level-flight power is not divided by zero airspeed.'); continue; }
        const rho = standardAtmosphere(p.altitudeM).densityKgM3; const q = .5 * rho * p.airspeedMs ** 2; const fc = request.design.flightCondition;
        if (!positive(metrics.wingAreaM2) || !positive(metrics.aspectRatio) || !positive(fc.oswaldEfficiency) || !nonnegative(fc.cd0) || !positive(fc.clMax)) throw new Error('Aircraft aerodynamic demand parameters are invalid.');
        const cl = mass * 9.80665 / (q * metrics.wingAreaM2);
        if (cl > fc.clMax) { row.status = 'infeasible'; row.diagnostics.push('Required level-flight CL exceeds the supplied CLmax.'); }
        row.requiredThrustN = q * metrics.wingAreaM2 * (fc.cd0 + cl ** 2 / (Math.PI * fc.oswaldEfficiency * metrics.aspectRatio)) + mass * 9.80665 * p.demand.climbRateMs / p.airspeedMs;
      }
      row.minimumThrustMarginN = Math.min(...row.samples.map((s) => s.thrustN)) - row.requiredThrustN;
      if (row.minimumThrustMarginN < -1e-8) { row.status = 'infeasible'; row.diagnostics.push('Selected candidate does not meet required thrust at every sampled operating state.'); }
    }
    if ([r.startMass, r.endMass].some((m) => m.cgState === 'outside-limits' || m.cgState === 'unsupported-mass')) r.diagnostics.push('Proposed loading snapshots do not satisfy the supplied CG limit coverage.');
    if (!finite(r.energyResidualJ) || !finite(r.massResidualKg) || Math.abs(r.energyResidualJ) > Math.max(.1, r.sourceEnergyJ * 1e-6) || Math.abs(r.massResidualKg) > 1e-8) r.diagnostics.push('Integrated energy or mass conservation residual exceeded tolerance.');
    r.status = r.points.some((p) => p.status === 'unsupported') ? 'unsupported' : r.diagnostics.length || r.points.some((p) => p.status !== 'supported') ? 'infeasible' : 'feasible';
    r.diagnostics.push(...r.points.flatMap((p) => p.diagnostics));
    return r;
  } catch (error) { return { ...r, status: 'invalid', diagnostics: [error instanceof Error ? error.message : 'Candidate evaluation failed.'] }; }
}

function sizeCheckedPropulsion(request: PropulsionSizingRequest): PropulsionSizingResult {
  const r: PropulsionSizingResult = { modelVersion: '1.0.0', revision: request.revision, status: 'invalid', candidates: [], diagnostics: [], limitations: [...limitations] };
  if (request.revision !== request.currentRevision || request.massModel.revision !== request.currentMassRevision || request.massModel.sourceDesignRevision !== request.design.revision) return { ...r, status: 'stale', diagnostics: ['Sizing inputs, mass snapshot or aircraft source revision changed.'] };
  if (request.modelVersion !== '1.0.0' || !Number.isInteger(request.revision) || request.revision < 1 || !nonnegative(request.reserveFraction) || request.reserveFraction >= 1 || !Number.isInteger(request.socSampleCount) || request.socSampleCount < 2 || request.socSampleCount > 17 || !request.points.length || request.points.length > 32 || !request.candidates.length || request.candidates.length > 32 || new Set(request.points.map((p) => p.id)).size !== request.points.length || new Set(request.candidates.map((c) => c.id)).size !== request.candidates.length) return { ...r, diagnostics: ['Invalid version/revision, reserve, SOC sample count, or operating-point/candidate list (1–32 unique entries).'] };
  for (const p of request.points) if (!p.id || !nonnegative(p.altitudeM) || p.altitudeM > 11000 || !nonnegative(p.airspeedMs) || !nonnegative(p.durationS) || p.durationS > 86400 || !nonnegative(p.command) || p.command > 1 || (p.demand.kind === 'thrust' ? !nonnegative(p.demand.thrustN) || !p.demand.source.trim() : !nonnegative(p.demand.climbRateMs))) r.diagnostics.push(`${p.name}: invalid conditions, duration, command, or demand provenance.`);
  if (r.diagnostics.length) return r;
  r.candidates = request.candidates.map((c) => evaluateCandidate(request, c));
  const feasible = r.candidates.filter((c) => c.status === 'feasible').sort((a, b) => a.startMass!.totalMassKg! - b.startMass!.totalMassKg!);
  // Any unresolved candidate prevents a claim of global minimum across the entire supplied set.
  r.selectedCandidateId = feasible[0]?.id;
  r.status = feasible.length ? 'complete' : r.candidates.some((c) => c.status === 'stale') ? 'stale' : r.candidates.some((c) => c.status === 'invalid') ? 'invalid' : r.candidates.some((c) => c.status === 'unsupported') ? 'unsupported' : 'infeasible';
  if (r.candidates.some((c) => c.status === 'invalid' || c.status === 'unsupported' || c.status === 'stale')) r.diagnostics.push('Selection is among evaluable feasible candidates only; unresolved candidates remain explicitly excluded.');
  return r;
}

/** Runtime guard also protects full-request JSON imports; typed callers are not assumed trusted. */
export function sizeIntegratedPropulsion(request: PropulsionSizingRequest): PropulsionSizingResult {
  try { return sizeCheckedPropulsion(request); }
  catch (error) { return { modelVersion: '1.0.0', revision: request?.revision ?? 0, status: 'invalid', candidates: [], diagnostics: [`Missing or incompatible sizing input: ${error instanceof Error ? error.message : 'invalid request'}`], limitations: [...limitations] }; }
}

export function propulsionSizingCsv(result: PropulsionSizingResult): string {
  const quote = (v: string) => `"${v.replaceAll('"', '""')}"`;
  return 'candidate,status,point,rpm,thrust_N,required_thrust_N,shaft_W,source_W,fuel_kg_h,current_A\n' + result.candidates.flatMap((c) => c.points.map((p) => [quote(c.id), c.status, quote(p.pointId), p.budgetSample?.rpm ?? '', p.budgetSample?.thrustN ?? '', p.requiredThrustN ?? '', p.budgetSample?.shaftPowerW ?? '', p.budgetSample?.sourcePowerW ?? '', p.budgetSample?.fuelFlowKgPerH ?? '', p.budgetSample?.currentA ?? ''].join(','))).join('\n') + '\n';
}
