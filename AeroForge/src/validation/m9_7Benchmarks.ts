import { batteryStateAtCurrent, evaluateElectricMotor, evaluateElectricPowertrain, evaluateSharedElectricPowertrain, scaleBatteryPack, simulateBatteryDischarge, solveBatteryConstantPower } from '../engineering/electricPropulsion';
import { solveCoupledElectricPropellerOperatingPoint, solveSharedCoupledElectricPropellerOperatingPoints } from '../engineering/electricPropellerSolver';
import { calculatePistonFuelConsumption, convertPistonFuelFlow, estimatePistonFuelEndurance, evaluatePistonEngine, solvePistonEnginePropellerOperatingPoint } from '../engineering/pistonPropulsion';
import { componentIntrinsicInertia, evaluateAircraftCgEnvelope, evaluateAircraftMass } from '../engineering/aircraftMass';
import { sizeIntegratedPropulsion } from '../engineering/propulsionSizing';
import { calculatePropulsionMassAccounting } from '../engineering/propulsionMass';
import { convertFromSi, convertToSi } from '../engineering/units';
import { evaluatePropellerPerformance } from '../engineering/propellerPerformance';
import { m97Battery, m97Coupled, m97Engine, m97Esc, m97MassRequest, m97Motor, m97Propeller, m97Sizing } from './m9_7Fixtures';
import { rotax912iSReference, m94VerificationEngine } from './m9_4PistonFixtures';
import { uiucApcE12x6, uiucApc10x6 } from './m9_3PropellerFixtures';
import { motor as workspaceMotor, esc as workspaceEsc, makeBattery } from './electricWorkspaceFixtures';

export type M97Record = { id: string; group: string; name: string; actual: number; expected: number; unit: string; absoluteError: number; relativeError?: number; tolerance: number; passed: boolean; classification: 'analytical' | 'contract' | 'manufacturer-comparison' | 'experimental-source-recovery'; reference: string };
// All expected answers below are independently specified constants or direct closed-form equations.
// Production results occur only in the actual column; no imported benchmark computes expected values.
export function runM97Benchmarks(): M97Record[] {
  const rows: M97Record[] = [];
  const add = (group: string, name: string, actual: number | undefined, expected: number, unit: string, reference: string, absolute = 1e-6, relative = 1e-7, classification: M97Record['classification'] = 'analytical') => {
    const value = actual ?? NaN; const absoluteError = Math.abs(value - expected); const tolerance = Math.max(absolute, Math.abs(expected) * relative);
    rows.push({ id: `V${String(rows.length + 1).padStart(3, '0')}`, group, name, actual: value, expected, unit, absoluteError, relativeError: expected === 0 ? undefined : absoluteError / Math.abs(expected), tolerance, passed: Number.isFinite(value) && absoluteError <= tolerance, classification, reference });
  };
  const check = (group: string, name: string, success: boolean, reference: string) => add(group, name, Number(success), 1, 'boolean', reference, 0, 0, 'contract');
  const point = { rpm: 200 * 30 / Math.PI, shaftTorqueNm: 1.9, method: 'analytical-equivalent-circuit' as const };
  const motor = evaluateElectricMotor(m97Motor(), point);
  add('electric', 'Motor torque/current', motor.currentA, 20, 'A', 'I=1.9/.1+1=20.');
  add('electric', 'Motor voltage', motor.terminalVoltageV, 24, 'V', 'Ke*omega+IR=.1*200+20*.2.');
  add('electric', 'Motor input', motor.electricalInputPowerW, 480, 'W', '24 V * 20 A.');
  add('electric', 'Motor losses', motor.totalLossW, 100, 'W', 'Copper=20²*.2=80; no-load mechanical loss=.1*200*1=20.');
  const chain = evaluateElectricPowertrain({ motor: m97Motor(), esc: m97Esc(), battery: m97Battery(), operatingPoint: point });
  const batteryCurrent = 2 * (480 / .9) / (100 + Math.sqrt(10000 - .8 * (480 / .9)));
  add('electric', 'ESC loss', chain.esc.lossPowerW, 480 / 9, 'W', '480/.9-480.');
  add('electric', 'Battery sag current', chain.battery.currentA, batteryCurrent, 'A', 'Lower root of .2 I²-100 I+480/.9=0.');
  add('electric', 'Full stored-power balance', chain.batteryStoredPowerW - chain.shaftPowerW! - chain.totalComponentLossW, 0, 'W', 'Source minus shaft minus copper/no-load/ESC/battery losses.', .001);
  const shared = evaluateSharedElectricPowertrain([1, 2].map((id) => ({ motor: { ...m97Motor(), id: `motor-${id}` }, esc: { ...m97Esc(), id: `esc-${id}` }, operatingPoint: point })), m97Battery());
  add('electric', 'Shared independent ESC demand', shared.battery.terminalPowerW, 960 / .9, 'W', 'Two 480 W motors, each controller efficiency .9.');
  const pack = scaleBatteryPack(m97Battery());
  add('battery', 'Series-parallel resistance', pack.resistanceOhm, .2, 'ohm', '10*.04/2.');
  add('battery', 'Installed cell mass', pack.totalMassKg, 4, 'kg', '20*.2; additions all zero.');
  const sag = batteryStateAtCurrent(m97Battery(), 1, 10);
  add('battery', 'Terminal voltage at 10 A', sag.terminalVoltageV, 98, 'V', '100-10*.2.');
  check('battery', 'Infeasible high power rejected', solveBatteryConstantPower(m97Battery(), 1, 12501).status === 'infeasible', 'Maximum terminal power=100²/(4*.2)=12500 W.');
  for (const dt of [7, 31]) {
    const discharge = simulateBatteryDischarge(m97Battery(), [{ mode: 'constant-current', value: 10, durationS: 1000 }], dt);
    add('battery', `Depletion time dt=${dt}`, discharge.durationS, 576, 's', '2 Ah * .8 *3600/10; partial last step.');
    add('battery', `Reserve SOC dt=${dt}`, discharge.finalStateOfCharge, .2, 'fraction', 'One declared cell SOC reserve.');
    add('battery', `Terminal energy dt=${dt}`, discharge.terminalEnergyDeliveredJ, 564480, 'J', '98*10*576.');
    add('battery', `Internal loss dt=${dt}`, discharge.internalResistiveLossEnergyJ, 11520, 'J', '10²*.2*576.');
  }
  const variable = m97Battery(); variable.cell.openCircuitVoltageVsSoc = [{ coordinate: .2, value: 8 }, { coordinate: 1, value: 10 }];
  for (const dt of [4, 2, 1]) {
    const discharge = simulateBatteryDischarge(variable, [{ mode: 'constant-current', value: 10, durationS: 100 }], dt);
    const exact = 98000 - 25 * 10000 / 144;
    add('battery-refinement', `Left-rule energy error dt=${dt}`, discharge.terminalEnergyDeliveredJ - exact, 25 * 100 * dt / 144, 'J', 'Voc_pack=75+25SOC; SOC=1-t/720. Exact integral and Euler error=25*100*dt/144.', 1e-5);
  }
  // omega from k*omega²+omega-100*command=0, rationalized independently.
  for (const [k, command, speed] of [[.01, 1, 0], [.01, .5, 3], [.00001, 1, 0], [.1, 1, 0]] as const) {
    const request = m97Coupled(k); request.effectiveControllerCommand = command; request.trueAirspeedMs = speed;
    const result = solveCoupledElectricPropellerOperatingPoint(request); const omega = 200 * command / (1 + Math.sqrt(1 + 400 * command * k));
    add('equilibrium', `Electric omega k=${k}, command=${command}, V=${speed}`, result.root ? result.root.rpm * Math.PI / 30 : undefined, omega, 'rad/s', 'Independent positive quadratic solution; constant coefficients in static/forward map.', 2e-5);
    add('equilibrium', `Electric thrust k=${k}, command=${command}`, result.root?.propeller.thrustN, .1 * 1.225 * (omega / (2 * Math.PI)) ** 2, 'N', 'T=.1*rho*n²*D^4; D=1 m.', 2e-5);
  }
  const coupledShared = m97Coupled(); coupledShared.battery.cell.internalResistanceOhm = .04;
  const same = solveSharedCoupledElectricPropellerOperatingPoints([coupledShared, structuredClone(coupledShared)]);
  const sharedOmega = 200 / (1 + Math.sqrt(1 + 4 * .014 * 100));
  add('equilibrium', 'Shared sag-coupled omega', same.units[0]?.root ? same.units[0].root.rpm * Math.PI / 30 : undefined, sharedOmega, 'rad/s', 'Identical units: I=.01omega², bus=100-.2*(2I); hence .014omega²+omega-100=0.', .001);
  add('equilibrium', 'Shared battery current counted once', same.commonBattery?.currentA, .02 * sharedOmega ** 2, 'A', 'Two motor currents at a single DC bus.', .001);
  const sharedLight = m97Coupled(.00001); const lightOmega = 200 / (1 + Math.sqrt(1.004));
  const sharedLightResult = solveSharedCoupledElectricPropellerOperatingPoints([sharedLight, structuredClone(sharedLight)]);
  add('equilibrium', 'Shared light-load validity-edge root', sharedLightResult.units[0]?.root ? sharedLightResult.units[0].root.rpm * Math.PI / 30 : undefined, lightOmega, 'rad/s', 'Ideal common bus: both identical units have the same closed-form light-load root as one unit.', 2e-5);
  const incompatiblePack = structuredClone(coupledShared); incompatiblePack.battery.id = 'different-physical-pack';
  check('boundaries', 'Different shared battery identities rejected', solveSharedCoupledElectricPropellerOperatingPoints([coupledShared, incompatiblePack]).status !== 'converged-admissible', 'A shared source must have one explicit physical battery identity; silently using the first is invalid.');
  const edge = solveCoupledElectricPropellerOperatingPoint({ motor: workspaceMotor, esc: workspaceEsc, battery: makeBattery(20, 1), propeller: uiucApc10x6, altitudeM: 0, trueAirspeedMs: 0, effectiveControllerCommand: .4 });
  check('equilibrium', 'M9.6 light-load boundary regression', edge.status === 'converged-admissible' && Math.abs(edge.root!.torqueResidualNm) <= 1e-6, 'Published-map coverage plus manufactured motor: numerical residual only, not physical validation.');
  const noRoot = m97Coupled(); noRoot.effectiveControllerCommand = 0;
  check('boundaries', 'Zero-command no equilibrium', solveCoupledElectricPropellerOperatingPoint(noRoot).status === 'no-admissible-root', 'Powered positive-load map at zero supplied drive.');
  const badMap = m97Coupled(); badMap.propeller.staticSweeps[0].observations[0].powerCoefficient = -1;
  check('boundaries', 'Invalid map rejected', solveCoupledElectricPropellerOperatingPoint(badMap).status !== 'converged-admissible', 'Negative powered-propeller CP cannot produce an accepted root.');
  const unsupported = m97Coupled(); unsupported.trueAirspeedMs = 100;
  check('boundaries', 'Forward map coverage rejected', solveCoupledElectricPropellerOperatingPoint(unsupported).status === 'unsupported-map-coverage', 'V=100 gives no covered J/RPM interval.');
  const stale = m97Coupled(); stale.requestedDatasetRevision = 2;
  check('boundaries', 'Stale propeller data rejected', solveCoupledElectricPropellerOperatingPoint(stale).status === 'stale', 'Requested revision differs from map revision.');
  const p = evaluatePistonEngine({ engine: m97Engine(), engineRpm: 400 * 30 / Math.PI, throttle: 1, altitudeM: 0 });
  add('piston', 'Engine torque', p.engineTorqueNm, 2, 'N m', 'Declared constant-torque map.');
  add('piston', 'Reduction output torque', p.propellerTorqueNm, 3, 'N m', 'Qprop=2*.75*2, not Qengine/ratio.');
  add('piston', 'Gearbox loss', p.gearboxLossW, 200, 'W', 'Engine800 W; prop600 W.');
  add('piston', 'Corrected BSFC conversion', p.fuelFlowKgPerH, .24, 'kg/h', '.8 kW *300 g/kWh /1000.');
  add('piston', 'Half-hour fuel consumption', calculatePistonFuelConsumption(p, 1800).fuelConsumedKg, .12, 'kg', '.24 kg/h*.5 h.');
  add('piston', 'Fuel US aviation units', convertPistonFuelFlow(p, 'US gal/h'), .3 / 3.785411784, 'US gal/h', '.24/.8 L/h divided by exact US gallon in litres.');
  add('piston', 'Fuel mass aviation units', convertPistonFuelFlow(p, 'lb/h'), .24 / .45359237, 'lb/h', 'Exact international pound definition.');
  add('piston', 'Reserve endurance', estimatePistonFuelEndurance(p, 1, .25).enduranceS, 11250, 's', '.75/.24 hours*3600.');
  const alt = evaluatePistonEngine({ engine: m97Engine(), engineRpm: 400 * 30 / Math.PI, throttle: .75, altitudeM: 1000 });
  add('piston', 'Altitude/throttle trilinear midpoint', alt.availableEngineShaftPowerW, 540, 'W', '800*.75*.9; manufactured map, not physical altitude validation.');
  for (const [throttle, altitudeM] of [[.5, 0], [1, 2000]] as const) add('piston', `Closed throttle/altitude boundary ${throttle}/${altitudeM}`, evaluatePistonEngine({ engine: m97Engine(), engineRpm: 3000, throttle, altitudeM }).availableEngineShaftPowerW, 200 * Math.PI * throttle * (1 - altitudeM / 10000), 'W', 'Q=2; engine omega=100pi.');
  const altitudeCoverage = m97Engine(); altitudeCoverage.operatingLimits.maximumAltitudeM = 3000;
  check('boundaries', 'Unsupported engine altitude rejected', evaluatePistonEngine({ engine: altitudeCoverage, engineRpm: 3000, throttle: 1, altitudeM: 2001 }).contract.status === 'unsupported', 'Within declared operating ceiling3000m but beyond map2000m: no extrapolation.');
  check('boundaries', 'Unsupported engine throttle rejected', evaluatePistonEngine({ engine: m97Engine(), engineRpm: 3000, throttle: .49, altitudeM: 0 }).contract.status !== 'supported', 'Below map/operating limit .5.');
  const invalidGear = m97Engine(); invalidGear.gearbox!.efficiency = 1.01;
  check('boundaries', 'Invalid gearbox efficiency rejected', evaluatePistonEngine({ engine: invalidGear, engineRpm: 3000, throttle: 1, altitudeM: 0 }).contract.status === 'invalid', 'Efficiency above unity is invalid.');
  const limitedGear = m97Engine(); limitedGear.gearbox!.engineToPropellerRatio = 0;
  check('boundaries', 'Invalid gearbox ratio rejected', evaluatePistonEngine({ engine: limitedGear, engineRpm: 3000, throttle: 1, altitudeM: 0 }).contract.status === 'invalid', 'Zero reduction ratio cannot map engine shaft speed to propeller speed; separate gearbox RPM limits are not part of the supported contract.');
  const prop = m97Propeller(3 / 40000);
  const pistonRoot = solvePistonEnginePropellerOperatingPoint({ engine: m97Engine(), propeller: prop, altitudeM: 0, trueAirspeedMs: 3, densityKgM3: 1.225, speedOfSoundMs: 340, throttle: 1 });
  add('equilibrium', 'Geared forward piston omega', pistonRoot.root ? pistonRoot.root.propellerRpm * Math.PI / 30 : undefined, 200, 'rad/s', 'Qprop=3 N m and Qload=(3/40000)omega².', .001);
  const multi = m97Propeller(); multi.staticSweeps = [1000, 1500, 2000, 2500].map((rpm, i) => ({ ...multi.staticSweeps[0], id: `alternating-${i}`, rpm, observations: [{ advanceRatio: 0, thrustCoefficient: .1, powerCoefficient: (i % 2 ? 4 : 2) * 2 * Math.PI / (1.225 * (rpm / 60) ** 2), rawValues: [] }] }));
  const roots = solvePistonEnginePropellerOperatingPoint({ engine: m97Engine(), propeller: multi, altitudeM: 0, trueAirspeedMs: 0, densityKgM3: 1.225, throttle: 1 });
  add('equilibrium', 'Three bounded piston roots', roots.roots.length, 3, 'roots', 'Qengine-side prop torque=3; alternating Qload=2,4,2,4 brackets exactly one crossing per interval.');
  check('equilibrium', 'Multiple roots not silently selected', roots.status === 'multiple-roots', 'Ambiguous equilibria cannot be presented as unique.');
  const old = evaluatePistonEngine({ engine: m94VerificationEngine, engineRpm: 4000, throttle: .5, altitudeM: 0 });
  add('piston', 'M9.4 corrected BSFC regression', old.fuelFlowKgPerH, .04698275862068966, 'kg/h', '272.5 g/kWh * .17241379310344828 kW /1000.');
  const massRequest = m97MassRequest(); const mass = evaluateAircraftMass(massRequest);
  add('mass', 'Aircraft component mass closure', mass.totalMassKg, 20.5, 'kg', '10+2+1+4+.5+3.');
  add('mass', 'Aircraft CG closure', mass.centerOfGravityM?.[0], 1, 'm', 'First moment=2+1+8+.5+9=20.5; divide20.5.');
  add('mass', 'Intrinsic plus parallel-axis Iyy', mass.inertiaAtCgKgM2?.yy, 100 / 3 + 26, 'kg m²', 'Box10kg(2x4x6): Iyy=100/3; point offsets about CG add26.');
  check('mass', 'Configured authoritative closure passes', mass.closurePassed === true, '20.5 kg reference, .001 kg configured tolerance.');
  const mismatch = evaluateAircraftMass({ ...massRequest, authoritativeMassKg: 21 });
  check('mass', 'Authoritative mismatch stays diagnostic', mismatch.closurePassed === false && mismatch.massDifferenceKg === -.5, 'No overwrite of reference or component masses.');
  const envelope = evaluateAircraftCgEnvelope(massRequest, [massRequest.loadingCase, { id: 'no-payload', name: 'No payload', componentMassKg: { payload: 0 } }]);
  add('mass', 'Sampled forward CG', envelope.forwardXM, 11.5 / 17.5, 'm', 'Remove3kg at x3; 17.5kg, first moment11.5.');
  add('mass', 'Sampled aft CG', envelope.aftXM, 1, 'm', 'Loaded case is aft extremum among the two supplied cases.');
  const duplicate = m97MassRequest(); const node = duplicate.model.nodes.find((n) => n.kind === 'component')!; duplicate.model.nodes.push({ ...node, id: 'duplicate' });
  check('mass', 'Duplicate physical ownership blocked', evaluateAircraftMass(duplicate).status === 'invalid', 'Different node ID cannot count the same physical ID twice.');
  const zero = m97MassRequest(); zero.model.nodes = zero.model.nodes.filter((n) => n.kind === 'group');
  check('mass', 'Zero mass has no CG', evaluateAircraftMass(zero).centerOfGravityM === undefined, 'A zero total cannot define mass-normalized moments.');
  check('mass', 'Impossible supplied inertia rejected', componentIntrinsicInertia(1, { kind: 'supplied-tensor', frame: 'body-aligned', tensorKgM2: { xx: 10, yy: 1, zz: 1, xy: 0, xz: 0, yz: 0 } }) === undefined, 'Ixx>Iyy+Izz violates physical realizability.');
  const three = m97MassRequest(); three.model.nodes = [1, 2].map((id) => ({ ...mass.components[1], id: `point-${id}`, physicalId: `point-${id}`, parentId: undefined, massKg: id === 1 ? 2 : 6, positionM: id === 1 ? [1, 2, 3] : [5, -2, 1], inertia: { kind: 'point-mass' } }));
  const tensor = evaluateAircraftMass(three);
  for (const [key, expected] of [['xx', 30], ['yy', 30], ['zz', 48], ['xy', 24], ['xz', 12], ['yz', -12]] as const) add('inertia', `3D tensor ${key}`, tensor.inertiaAtCgKgM2?.[key], expected, 'kg m²', '2kg@(1,2,3),6kg@(5,-2,1); CG=(4,-1,1.5); signed off-diagonal entries.');
  for (const n of three.model.nodes) if (n.kind === 'component') n.positionM = [n.positionM[0] + 100, n.positionM[1] - 50, n.positionM[2] + 10];
  add('inertia', 'Translation invariant CG Ixy', evaluateAircraftMass(three).inertiaAtCgKgM2?.xy, 24, 'kg m²', 'Common translation changes CG/reference inertia, not inertia about CG.');
  const ledger = calculatePropulsionMassAccounting([{ id: 'owned', kind: 'motor', massKg: 2, positionM: [1, 0, 0], source: 'manufactured-verification', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel: false }, { id: 'legacy', kind: 'battery-system', massKg: 4, positionM: [2, 0, 0], source: 'manufactured-verification', ownership: 'propulsion-system', alreadyIncludedInLegacyMassModel: true }]);
  add('ownership', 'Legacy mass is not added twice', ledger.ownedMassKg, 2, 'kg', '4kg battery already belongs to authoritative legacy model.');
  const er = m97Sizing('electric'); const before = JSON.stringify(er); const electric = sizeIntegratedPropulsion(er).candidates[0]; const omega = 200 / (1 + Math.sqrt(5)); const current = 100 - omega;
  add('sizing', 'Integrated electric charge', electric.requiredChargeAh, current / 120, 'Ah', '30 seconds at I=100-omega; divide3600.', 1e-5);
  add('sizing', 'Single battery reserve', electric.availableChargeAh, 1.5, 'Ah', '2 Ah*(1-.25), not two reserve applications.');
  add('sizing', 'Proposed electric mass', electric.startMass?.totalMassKg, 20.5, 'kg', 'Explicit slots replaced with same2+1+4+.5kg, never appended.');
  add('sizing', 'Installed battery mass unchanged', electric.endMass?.totalMassKg, 20.5, 'kg', 'SOC depletion does not consume installed battery mass.');
  check('sizing', 'Authoritative inputs unchanged', JSON.stringify(er) === before, 'Pure proposal evaluation cannot mutate the request.');
  const pr = m97Sizing('piston'); const piston = sizeIntegratedPropulsion(pr).candidates[0];
  add('sizing', 'Required piston fuel', piston.requiredFuelKg, .12, 'kg', '800W*300g/kWh*.5h/1e6.', 1e-5);
  add('sizing', 'Usable fuel reserve', piston.reserveFuelKg, .04, 'kg', '.12*.25/.75.', 1e-5);
  add('sizing', 'Fuel includes unusable once', piston.loadedFuelKg, .26, 'kg', '.1 unusable+.12 consumed+.04 reserve.', 1e-5);
  add('sizing', 'Proposed loaded mass', piston.startMass?.totalMassKg, 16.76, 'kg', '10+2+1+.5+3+.26; tank slot replaced.', 1e-5);
  add('sizing', 'Proposed final CG', piston.endMass?.centerOfGravityM?.[0], 12.78 / 16.64, 'm', 'End fuel=.14kg atx2; mass16.64kg, first moment12.78.', 1e-6);
  add('sizing', 'Proposed initial Iyy', piston.startMass?.inertiaAtCgKgM2?.yy, 100 / 3 + 30.5 + 4 * .26 - 13.02 ** 2 / 16.76, 'kg m²', 'Independent origin tensor minus M*cg², with explicit box intrinsic.', 1e-5);
  const depletion = m97Sizing('electric'); depletion.points[0].durationS = 200;
  check('sizing', 'Insufficient battery budget infeasible', sizeIntegratedPropulsion(depletion).status === 'infeasible', '200*38.1966/3600=2.122Ah exceeds1.5Ah.');
  const fuelCapacity = m97Sizing('piston'); const fuelNode = fuelCapacity.massModel.nodes.find((n) => n.kind === 'component' && n.id === 'storage'); if (fuelNode?.kind === 'component') { fuelNode.massKg = .2; fuelNode.loadingBoundsKg!.maximum = .2; }
  check('sizing', 'Insufficient fuel capacity infeasible', sizeIntegratedPropulsion(fuelCapacity).status === 'infeasible', '.26kg required exceeds .2kg declared tank capacity.');
  const invalid = m97Sizing('electric'); invalid.reserveFraction = 1;
  check('sizing', 'Invalid reserve blocked', sizeIntegratedPropulsion(invalid).status === 'invalid', 'Reserve must be strictly below1.');
  const staleSizing = m97Sizing('electric'); staleSizing.currentMassRevision = 2;
  check('sizing', 'Stale mass proposal blocked', sizeIntegratedPropulsion(staleSizing).status === 'stale', 'Current mass revision must match snapshot.');
  const units = evaluateElectricMotor(m97Motor(), { rpm: point.rpm, shaftPowerW: 380, method: 'analytical-equivalent-circuit' });
  add('units', 'Power versus torque input invariance', units.currentA, 20, 'A', '380W/200rad/s=1.9Nm; same independently specified motor point.');
  add('units', 'Exact horsepower input', convertToSi(1, 'power', 'aviation'), 745.6998715822702, 'W', 'Mechanical hp=550 ft*lbf/s.');
  add('units', 'BSFC aviation display', convertFromSi(.3 / 3.6e6, 'fuelConsumption', 'aviation'), .3 * .7456998715822702 / .45359237, 'lb/(hp h)', 'kg/kWh converted independently by exact lb and mechanical hp.');
  const rotax = evaluatePistonEngine({ engine: rotax912iSReference, engineRpm: 5800, throttle: 1, altitudeM: 0 });
  add('references', 'Rotax torque from published power/RPM', rotax.engineTorqueNm, 121, 'N m', 'BRP OM912i Ed1/Rev0 page5-3: 73.5kW/5800rpm and rounded121.0Nm; absolute tolerance .06Nm covers printed rounding.', .06, 0, 'manufacturer-comparison');
  add('references', 'Rotax published volumetric flow', rotax.fuelFlowLPerH, 26.1, 'L/h', 'BRP OM912i page1-14, takeoff5800rpm; source recovery, no density validation.', 1e-8, 0, 'manufacturer-comparison');
  const uiuc = evaluatePropellerPerformance({ dataset: uiucApcE12x6, condition: 'forward-flight', rpm: 4030, axialInflowVelocityMs: .292675 * (4030 / 60) * .3048, densityKgM3: 1.225, speedOfSoundMs: 340 });
  add('references', 'UIUC bounded source CT', uiuc.thrustCoefficient, .059225, 'coefficient', 'UIUC apce_12x6_0631od_4030.txt J=.292675 source row, not withheld prediction.', 1e-6, 0, 'experimental-source-recovery');
  return rows;
}

export function summarizeM97() {
  const records = runM97Benchmarks();
  return { milestone: 'M9.7', evidenceVersion: '1.0.0', total: records.length, passed: records.filter((r) => r.passed).length, maxNonzeroRelativeError: Math.max(...records.map((r) => r.relativeError ?? 0)), maxToleranceFraction: Math.max(...records.map((r) => r.tolerance ? r.absoluteError / r.tolerance : r.passed ? 0 : Infinity)), records, inputs: { motor: m97Motor(), esc: m97Esc(), battery: m97Battery(), coupled: m97Coupled(), engine: m97Engine(), mass: m97MassRequest(), electricSizing: m97Sizing('electric'), pistonSizing: m97Sizing('piston') }, limitations: ['Analytical/manufactured fixtures and labelled published references; not aircraft physical validation.', 'External-solver comparison not required by approved M9.7 scope and not performed.', 'Finite supplied-candidate steady budgets and sampled SOC; no full mission or thermal model.'] };
}
export function m97Csv() {
  return 'id,group,name,actual,expected,unit,absolute_error,tolerance,passed,classification\n' + runM97Benchmarks().map((r) => [r.id, r.group, JSON.stringify(r.name), r.actual, r.expected, JSON.stringify(r.unit), r.absoluteError, r.tolerance, r.passed, r.classification].join(',')).join('\n') + '\n';
}
export function m97Svg() {
  const rows = runM97Benchmarks().filter((r) => r.tolerance > 0); const groups = [...new Set(rows.map((r) => r.group))];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="860" height="460" viewBox="0 0 860 460"><rect width="860" height="460" fill="#102330"/><g fill="#e4edf3" font-family="sans-serif"><text x="30" y="30" font-size="18">M9.7 independent verification — error / declared tolerance</text><text x="30" y="54" font-size="12">Analytical, contract and source comparisons; not physical aircraft validation</text>${groups.map((group, i) => { const maximum = Math.max(...rows.filter((r) => r.group === group).map((r) => r.absoluteError / r.tolerance)); return `<text x="30" y="${86 + i * 30}" font-size="12">${group}</text><rect x="185" y="${72 + i * 30}" width="${Math.min(maximum, 1.1) * 510}" height="18" fill="#76c9d0"/><text x="755" y="${86 + i * 30}" font-size="11">${maximum.toExponential(2)}</text>`; }).join('')}<line x1="695" x2="695" y1="65" y2="420" stroke="#f0b36d"/><text x="600" y="445" font-size="12">Acceptance boundary = 1</text></g></svg>\n`;
}
