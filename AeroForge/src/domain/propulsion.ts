import type { EngineeringValidity } from './contracts';

export const PROPULSION_ARCHITECTURE_VERSION = '1.0.0' as const;
export const PROPULSION_OPERATING_CONDITION_VERSION = '1.0.0' as const;
export const PROPULSION_MAP_VERSION = '1.0.0' as const;
export const PROPULSION_MASS_VERSION = '1.0.0' as const;

export type Vector3 = readonly [number, number, number];
export type PropulsionSupportState = 'supported' | 'partial' | 'unsupported' | 'invalid' | 'stale';
export type PropulsionArchitectureKind = 'electric-motor-propeller' | 'piston-engine-propeller';
export type ReservedPropulsionKind = 'turbofan' | 'turbojet' | 'turboprop' | 'hybrid-electric' | 'hydrogen-fuel-cell' | 'distributed-propulsion-interactions';
export type ComponentDataSource = 'entered' | 'estimated' | 'calculated' | 'manufactured-verification';

export type PropulsionOperatingLimits = {
  minimumRpm?: number;
  maximumRpm?: number;
  continuousPowerW?: number;
  maximumPowerW?: number;
  minimumThrottle?: number;
  maximumThrottle?: number;
};

export type PropulsionInstallation = {
  id: string;
  unitId: string;
  positionM: Vector3;
  thrustDirection: Vector3;
  componentIds: string[];
  energySourceId?: string;
  referencePointM?: Vector3;
  operatingLimits?: PropulsionOperatingLimits;
};

export type PropellerDefinition = {
  id: string;
  diameterM: number;
  bladeCount: number;
  rotationDirection?: 'clockwise' | 'counter-clockwise' | 'not-defined';
  installationId?: string;
  dataSource: ComponentDataSource;
};

export type ElectricMotorDefinition = {
  id: string;
  ratedPowerW?: number;
  maximumPowerW?: number;
  ratedRpm?: number;
  dataSource: ComponentDataSource;
};

export type PistonEngineDefinition = {
  id: string;
  ratedPowerW?: number;
  maximumPowerW?: number;
  ratedRpm?: number;
  fuelType?: 'gasoline' | 'diesel' | 'not-defined';
  dataSource: ComponentDataSource;
};

export type ElectricalControllerDefinition = {
  id: string;
  maximumInputPowerW?: number;
  dataSource: ComponentDataSource;
};

export type EnergyStorageDefinition =
  | { id: string; kind: 'battery'; nominalStoredEnergyJ?: number; usableStoredEnergyJ?: number; dataSource: ComponentDataSource }
  | { id: string; kind: 'fuel'; fuelMassKg?: number; chemicalEnergyJ?: number; dataSource: ComponentDataSource };

export type MechanicalDrivetrainDefinition = {
  id: string;
  inputComponentId: string;
  outputComponentId: string;
  gearRatio: number;
  efficiency: number;
  dataSource: ComponentDataSource;
};

export type ElectricPropellerUnit = {
  id: string;
  kind: 'electric-motor-propeller';
  motorId: string;
  controllerId?: string;
  propellerId: string;
  energySourceId: string;
  drivetrainId?: string;
  support: 'supported';
};

export type PistonEnginePropellerUnit = {
  id: string;
  kind: 'piston-engine-propeller';
  engineId: string;
  propellerId: string;
  energySourceId: string;
  drivetrainId?: string;
  support: 'supported';
};

export type PropulsionUnit = ElectricPropellerUnit | PistonEnginePropellerUnit;

export type PropulsionArchitecture = {
  modelVersion: typeof PROPULSION_ARCHITECTURE_VERSION;
  revision: number;
  id: string;
  units: PropulsionUnit[];
  installations: PropulsionInstallation[];
  motors: ElectricMotorDefinition[];
  engines: PistonEngineDefinition[];
  controllers: ElectricalControllerDefinition[];
  propellers: PropellerDefinition[];
  energyStorage: EnergyStorageDefinition[];
  drivetrains: MechanicalDrivetrainDefinition[];
  reservedKinds?: ReservedPropulsionKind[];
};

export type PropulsionArchitectureValidation = {
  modelVersion: typeof PROPULSION_ARCHITECTURE_VERSION;
  architectureRevision: number;
  status: PropulsionSupportState;
  validity: EngineeringValidity;
  errors: string[];
  warnings: string[];
  unsupportedKinds: ReservedPropulsionKind[];
};

export type PropulsionOperatingCondition = {
  modelVersion: typeof PROPULSION_OPERATING_CONDITION_VERSION;
  trueAirspeedMs: number;
  axialInflowVelocityMs: number;
  densityKgM3: number;
  temperatureK: number;
  pressurePa: number;
  speedOfSoundMs: number;
  altitudeM: number;
  propellerRpm: number;
  throttleCommand?: number;
  componentOperatingStatus: 'operating' | 'stopped' | 'unavailable' | 'invalid';
  atmosphereModel: string;
};

export type PropellerTipSpeedDiagnostics = {
  rotationalTipSpeedMs: number;
  helicalTipSpeedMs: number;
  helicalTipMach: number;
  assumptions: string[];
};

export type LegacyAggregatePropulsionInputs = {
  shaftPowerW: number;
  propulsiveEfficiency: number;
  usableShaftEnergyJ: number;
  reserveFraction: number;
};

export type PropulsionResultContract = {
  modelVersion: string;
  designRevision?: number;
  architectureRevision?: number;
  status: PropulsionSupportState;
  warnings: string[];
  limitations: string[];
};

export type PropulsionMapDataClassification = 'experimental' | 'manufacturer-supplied' | 'computational' | 'user-entered' | 'manufactured-verification';

export type PropulsionMapVariable = {
  name: string;
  unit: string;
  description?: string;
};

export type PropulsionMapRecord = {
  modelVersion: typeof PROPULSION_MAP_VERSION;
  id: string;
  componentIdentity: string;
  manufacturerOrPublication?: string;
  sourceUrlOrDocumentReference?: string;
  dataClassification: PropulsionMapDataClassification;
  independentVariables: PropulsionMapVariable[];
  dependentVariables: PropulsionMapVariable[];
  operatingConditions: Record<string, string | number>;
  validityBounds: Record<string, { minimum: number; maximum: number; unit: string }>;
  rawSourceData: readonly (readonly number[])[];
  interpolationAssumptions: string[];
  uncertaintyOrLimitations: string[];
  revision: number;
};

export type ScalarMapPoint = { coordinate: number; value: number };
export type RectilinearScalarMap = {
  xAxis: readonly number[];
  yAxis: readonly number[];
  values: readonly (readonly (number | undefined)[])[];
  xUnit: string;
  yUnit: string;
  valueUnit: string;
  provenance: PropulsionMapRecord;
};

export type MapValidation = {
  status: 'valid' | 'invalid';
  errors: string[];
  warnings: string[];
};

export type MapEvaluation = {
  status: 'valid' | 'invalid' | 'out-of-range' | 'incomplete-cell';
  value?: number;
  provenance: { mapId: string; mapRevision: number; xBounds?: [number, number]; yBounds?: [number, number] };
  warnings: string[];
};

export type PropulsionMassKind = 'motor' | 'engine' | 'controller' | 'propeller' | 'gearbox' | 'drivetrain' | 'battery-system' | 'fuel-system' | 'fuel' | 'supporting-installation';

export type PropulsionMassComponent = {
  id: string;
  kind: PropulsionMassKind;
  massKg: number;
  positionM: Vector3;
  source: ComponentDataSource;
  ownership: 'propulsion-system' | 'aircraft-mass-model';
  alreadyIncludedInLegacyMassModel: boolean;
};

export type PropulsionMassAccountingResult = {
  modelVersion: typeof PROPULSION_MASS_VERSION;
  status: PropulsionSupportState;
  complete: boolean;
  components: PropulsionMassComponent[];
  ownedMassKg: number;
  centerOfMassM?: Vector3;
  omittedKinds: PropulsionMassKind[];
  warnings: string[];
  errors: string[];
};

export const ELECTRIC_MOTOR_MODEL_VERSION = '1.0.0' as const;
export const ELECTRIC_ESC_MODEL_VERSION = '1.0.0' as const;
export const BATTERY_PACK_MODEL_VERSION = '1.0.0' as const;
export const ELECTRIC_POWERTRAIN_MODEL_VERSION = '1.0.0' as const;

export type ElectricDataClassification = 'measured' | 'manufacturer-supplied' | 'estimated' | 'user-entered' | 'manufactured-verification' | 'calculated';

export type ElectricComponentProvenance = {
  classification: ElectricDataClassification;
  sourceName: string;
  sourceReference?: string;
  sourceUrl?: string;
  testConditions?: Record<string, string | number>;
  limitations: string[];
};

export type MotorParameterConvention = {
  kvDefinition: 'mechanical-rpm-per-volt' | 'mechanical-rad-per-sec-per-volt' | 'missing' | 'ambiguous';
  currentDefinition: 'compatible-effective-motor-current' | 'battery-dc-current' | 'phase-rms' | 'phase-peak' | 'line-current-unknown' | 'ambiguous';
  resistanceDefinition: 'compatible-effective-winding' | 'phase' | 'line-to-line' | 'ambiguous';
  compatibility: 'compatible-si' | 'incompatible' | 'ambiguous';
  notes: string[];
};

export type MotorPerformanceMapField = 'efficiency' | 'electrical-input-power' | 'current' | 'voltage';

export type MotorPerformanceMap = {
  modelVersion: typeof ELECTRIC_MOTOR_MODEL_VERSION;
  motorId: string;
  rpmAxis: readonly number[];
  torqueAxisNm: readonly number[];
  fields: Partial<Record<MotorPerformanceMapField, RectilinearScalarMap>>;
  temperatureK?: number;
  busVoltageV?: number;
  limitations: string[];
};

export type ElectricMotorSpecification = {
  modelVersion: typeof ELECTRIC_MOTOR_MODEL_VERSION;
  id: string;
  manufacturerOrModel: string;
  provenance: ElectricComponentProvenance;
  ratedVoltageV?: number;
  kvRpmPerV?: number;
  torqueConstantNmPerA?: number;
  effectiveWindingResistanceOhm?: number;
  noLoadCurrentA?: number;
  maximumCurrentA?: number;
  maximumRotationalSpeedRpm?: number;
  continuousPowerW?: number;
  peakPowerW?: number;
  maximumTorqueNm?: number;
  continuousOperatingDurationS?: number;
  peakOperatingDurationS?: number;
  massKg?: number;
  installationPositionM?: Vector3;
  convention: MotorParameterConvention;
  validityBounds: Record<string, { minimum: number; maximum: number; unit: string }>;
  performanceMap?: MotorPerformanceMap;
};

export type MotorEvaluationMethod = 'analytical-equivalent-circuit' | 'performance-map';
export type MotorOperatingPoint = {
  rpm: number;
  shaftTorqueNm?: number;
  shaftPowerW?: number;
  method: MotorEvaluationMethod;
  durationS?: number;
  requestedTerminalVoltageV?: number;
};

export type ElectricLimitViolation = {
  id: 'current' | 'voltage' | 'rpm' | 'continuous-power' | 'peak-power' | 'torque' | 'duration' | 'battery-voltage' | 'battery-current' | 'battery-c-rate' | 'battery-soc' | 'battery-terminal-voltage';
  severity: 'warning' | 'invalid';
  message: string;
  actual?: number;
  limit?: number;
  unit?: string;
};

export type ElectricMotorEvaluation = {
  contract: PropulsionResultContract;
  method: MotorEvaluationMethod;
  motorId: string;
  rpm: number;
  angularVelocityRadS: number;
  shaftTorqueNm?: number;
  shaftPowerW?: number;
  terminalVoltageV?: number;
  currentA?: number;
  electricalInputPowerW?: number;
  backEmfV?: number;
  copperLossW?: number;
  totalLossW?: number;
  efficiency?: number;
  limitViolations: ElectricLimitViolation[];
  mapProvenance?: { mapIds: string[]; revisions: number[]; bounds: Array<{ x: [number, number]; y: [number, number] }> };
};

export type ElectronicSpeedControllerSpecification = {
  modelVersion: typeof ELECTRIC_ESC_MODEL_VERSION;
  id: string;
  manufacturerOrModel: string;
  provenance: ElectricComponentProvenance;
  minimumInputVoltageV?: number;
  maximumInputVoltageV?: number;
  maximumContinuousInputCurrentA?: number;
  maximumPeakInputCurrentA?: number;
  motorSideCurrentLimitA?: number;
  continuousPowerW?: number;
  peakPowerW?: number;
  efficiency?: number;
  efficiencyMap?: RectilinearScalarMap;
  massKg?: number;
  installationPositionM?: Vector3;
};

export type ElectronicSpeedControllerEvaluation = {
  contract: PropulsionResultContract;
  escId: string;
  outputPowerW: number;
  inputPowerW: number;
  lossPowerW: number;
  efficiency: number;
  availableBusVoltageV: number;
  batterySideCurrentA: number;
  motorSideCurrentA: number;
  motorVoltageV?: number;
  limitViolations: ElectricLimitViolation[];
  mapProvenance?: { mapId: string; revision: number; bounds?: { x: [number, number]; y: [number, number] } };
};

export type BatteryCellSpecification = {
  modelVersion: typeof BATTERY_PACK_MODEL_VERSION;
  chemistry: 'lithium-ion' | 'lithium-polymer' | 'lithium-iron-phosphate' | 'other';
  manufacturerOrModel: string;
  provenance: ElectricComponentProvenance;
  nominalVoltageV: number;
  ratedCapacityAh: number;
  cellMassKg: number;
  internalResistanceOhm: number;
  maximumChargingVoltageV?: number;
  minimumDischargeVoltageV?: number;
  continuousDischargeCurrentA?: number;
  peakDischargeCurrentA?: number;
  maximumDischargeCRate?: number;
  initialStateOfCharge: number;
  minimumStateOfCharge: number;
  openCircuitVoltageVsSoc?: readonly ScalarMapPoint[];
  resistanceVsSoc?: readonly ScalarMapPoint[];
};

export type BatteryPackMassDefinition =
  | { mode: 'cells-plus-additions'; enclosureMassKg: number; wiringMassKg: number; connectorsMassKg: number; coolingMassKg: number; batteryManagementSystemMassKg: number }
  | { mode: 'complete-pack-mass'; completePackMassKg: number };

export type BatteryPackSpecification = {
  modelVersion: typeof BATTERY_PACK_MODEL_VERSION;
  id: string;
  cell: BatteryCellSpecification;
  seriesCellCount: number;
  parallelCellCount: number;
  packMass: BatteryPackMassDefinition;
  packResistanceAdditionOhm: number;
  installationPositionM: Vector3;
  provenance: ElectricComponentProvenance;
};

export type BatteryPackScaling = {
  packId: string;
  openCircuitVoltageV: number;
  nominalVoltageV: number;
  capacityAh: number;
  resistanceOhm: number;
  cellMassKg: number;
  totalMassKg: number;
  nominalEnergyWh: number;
  nominalEnergyJ: number;
  minimumTerminalVoltageV?: number;
  maximumTerminalVoltageV?: number;
  warnings: string[];
};

export type BatteryElectricalState = {
  status: 'valid' | 'invalid' | 'out-of-range' | 'infeasible';
  stateOfCharge: number;
  openCircuitVoltageV: number;
  terminalVoltageV: number;
  currentA: number;
  terminalPowerW: number;
  storedElectricalPowerW: number;
  internalLossW: number;
  violations: ElectricLimitViolation[];
  warnings: string[];
};

export type BatteryDischargeSegment = { durationS: number; mode: 'constant-current' | 'constant-power'; value: number };

export type BatteryDischargeResult = {
  contract: PropulsionResultContract;
  status: 'complete' | 'terminated-limit' | 'invalid';
  initialStateOfCharge: number;
  finalStateOfCharge: number;
  durationS: number;
  dischargedCapacityAh: number;
  remainingCapacityAh: number;
  terminalEnergyDeliveredJ: number;
  internalResistiveLossEnergyJ: number;
  samples: Array<BatteryElectricalState & { timeS: number }>;
  firstViolation?: ElectricLimitViolation;
};

export type ElectricPowertrainRequest = {
  motor: ElectricMotorSpecification;
  esc: ElectronicSpeedControllerSpecification;
  battery: BatteryPackSpecification;
  operatingPoint: MotorOperatingPoint;
  batteryStateOfCharge?: number;
};

export type ElectricPowertrainResult = {
  contract: PropulsionResultContract;
  motor: ElectricMotorEvaluation;
  esc: ElectronicSpeedControllerEvaluation;
  battery: BatteryElectricalState;
  shaftPowerW?: number;
  batteryStoredPowerW: number;
  totalComponentLossW: number;
  overallEfficiency?: number;
  limitViolations: ElectricLimitViolation[];
};

export type SharedElectricPowertrainRequest = {
  motor: ElectricMotorSpecification;
  esc: ElectronicSpeedControllerSpecification;
  operatingPoint: MotorOperatingPoint;
}[];

export type SharedElectricPowertrainResult = {
  contract: PropulsionResultContract;
  units: Array<{ motor: ElectricMotorEvaluation; esc: ElectronicSpeedControllerEvaluation }>;
  battery: BatteryElectricalState;
  totalShaftPowerW: number;
  totalBatteryStoredPowerW: number;
  totalComponentLossW: number;
  overallEfficiency?: number;
  limitViolations: ElectricLimitViolation[];
};

export const PROPELLER_PERFORMANCE_MODEL_VERSION = '1.0.0' as const;

export type PropellerPerformanceCondition = 'static' | 'forward-flight';
export type PropellerPerformanceDataClassification = 'experimental' | 'computational' | 'manufacturer-supplied' | 'user-entered' | 'manufactured-verification';

export type PropellerSourceFileReference = {
  id: string;
  url: string;
  sha256?: string;
  bytes?: number;
  publication?: string;
  sourceRevision?: string;
  acquisitionInstructions?: string;
  rawFileRetained: boolean;
};

export type PropellerPerformanceProvenance = {
  dataClassification: PropellerPerformanceDataClassification;
  sourceName: string;
  sourceUrlOrDocumentReference: string;
  publication?: string;
  sourceRevision?: string;
  sourceFiles: PropellerSourceFileReference[];
  operatingConditions: Record<string, string | number>;
  uncertaintiesOrLimitations: string[];
  extractionProcedure: string[];
};

export type PropellerCoefficientObservation = {
  advanceRatio: number;
  thrustCoefficient: number;
  powerCoefficient: number;
  torqueCoefficient?: number;
  suppliedEfficiency?: number;
  rawValues: readonly number[];
};

export type PropellerPerformanceSweep = {
  id: string;
  condition: PropellerPerformanceCondition;
  rpm: number;
  observations: PropellerCoefficientObservation[];
  sourceFileId: string;
  operatingConditions: Record<string, string | number>;
};

export type PropellerPerformanceDataset = {
  modelVersion: typeof PROPELLER_PERFORMANCE_MODEL_VERSION;
  id: string;
  manufacturer: string;
  model: string;
  diameterM: number;
  nominalPitchM?: number;
  bladeCount: number;
  massKg?: number;
  rotationDirection?: 'clockwise' | 'counter-clockwise' | 'not-defined';
  rpmLimits?: { minimum?: number; maximum?: number };
  dataRevision: number;
  provenance: PropellerPerformanceProvenance;
  staticSweeps: PropellerPerformanceSweep[];
  forwardSweeps: PropellerPerformanceSweep[];
};

export type PropellerDatasetValidation = {
  status: PropulsionSupportState;
  errors: string[];
  warnings: string[];
  checkedObservations: number;
};

export type PropellerEvaluationRequest = {
  dataset: PropellerPerformanceDataset;
  condition: PropellerPerformanceCondition;
  rpm: number;
  axialInflowVelocityMs: number;
  densityKgM3: number;
  speedOfSoundMs: number;
};

export type PropellerPerformanceEvaluation = {
  contract: PropulsionResultContract;
  datasetId: string;
  condition: PropellerPerformanceCondition;
  rpm: number;
  rotationalSpeedRevS: number;
  advanceRatio: number;
  thrustCoefficient: number;
  powerCoefficient: number;
  torqueCoefficient: number;
  thrustN: number;
  absorbedPowerW: number;
  absorbedTorqueNm: number;
  propellerEfficiency?: number;
  usefulThrustPowerW: number;
  diskLoadingPa: number;
  tipSpeedMs: number;
  helicalTipMach: number;
  interpolation: { sweepIds: string[]; rpmBounds: [number, number]; advanceRatioBounds: [number, number] };
  sourceObservations: number;
  warnings: string[];
};

export type PropellerImportFormat = 'uiuc-static' | 'uiuc-forward-flight' | 'generic-csv' | 'apc-computational';

export type PropellerImportRequest = {
  format: PropellerImportFormat;
  condition?: PropellerPerformanceCondition;
  text: string;
  datasetIdentity: { id: string; manufacturer: string; model: string; diameterM: number; bladeCount: number; nominalPitchM?: number };
  rpm?: number;
  sourceFile: PropellerSourceFileReference;
  provenance: Omit<PropellerPerformanceProvenance, 'sourceFiles'>;
};

export type ElectricPropellerOperatingPointRequest = {
  motor: ElectricMotorSpecification;
  esc: ElectronicSpeedControllerSpecification;
  battery: BatteryPackSpecification;
  propeller: PropellerPerformanceDataset;
  altitudeM: number;
  trueAirspeedMs: number;
  axialInflowVelocityMs?: number;
  densityKgM3?: number;
  speedOfSoundMs?: number;
  effectiveControllerCommand: number;
  batteryStateOfCharge?: number;
  requestedDatasetRevision?: number;
  installation?: PropulsionInstallation;
};

export type OperatingPointSolverStatus = 'converged-admissible' | 'converged-limit-violating' | 'no-admissible-root' | 'multiple-roots' | 'unsupported-map-coverage' | 'non-converged' | 'invalid-input' | 'stale';

export type OperatingPointIteration = {
  rpm: number;
  residualTorqueNm?: number;
  batteryVoltageV?: number;
  batteryCurrentA?: number;
  electricalResidualW?: number;
  powerBalanceResidualW?: number;
  valid: boolean;
};

export type CoupledOperatingPointRoot = {
  rpm: number;
  motorTorqueNm: number;
  propellerAbsorbedTorqueNm: number;
  shaftPowerW: number;
  propeller: PropellerPerformanceEvaluation;
  motor: ElectricMotorEvaluation;
  esc: ElectronicSpeedControllerEvaluation;
  battery: BatteryElectricalState;
  componentLossesW: { motor: number; esc: number; battery: number; total: number };
  motorEfficiency?: number;
  propellerEfficiency?: number;
  overallEfficiency?: number;
  torqueResidualNm: number;
  electricalResidualW: number;
  powerBalanceResidualW: number;
  limitViolations: ElectricLimitViolation[];
};

export type CoupledOperatingPointResult = {
  contract: PropulsionResultContract;
  status: OperatingPointSolverStatus;
  root?: CoupledOperatingPointRoot;
  roots: CoupledOperatingPointRoot[];
  admissibleRpmIntervals: Array<[number, number]>;
  iterations: OperatingPointIteration[];
  convergence: { toleranceTorqueNm: number; toleranceElectricalW: number; tolerancePowerW: number; iterationCount: number; finalTorqueResidualNm?: number; finalElectricalResidualW?: number; finalPowerBalanceResidualW?: number };
  warnings: string[];
  limitations: string[];
};

export type SharedCoupledOperatingPointResult = {
  contract: PropulsionResultContract;
  status: OperatingPointSolverStatus;
  units: CoupledOperatingPointResult[];
  commonBattery?: BatteryElectricalState;
  totalThrustN: number;
  totalShaftPowerW: number;
  totalBatteryPowerW: number;
  totalComponentLossW: number;
  combinedForceN?: Vector3;
  combinedMomentNm?: Vector3;
  warnings: string[];
};

export const PISTON_ENGINE_MODEL_VERSION = '1.0.0' as const;
export const PISTON_ENGINE_MAP_VERSION = '1.0.0' as const;

export type PistonEngineDataClassification = 'manufacturer-supplied' | 'estimated' | 'user-entered' | 'manufactured-verification' | 'calculated';
export type PistonFuelType = 'avgas' | 'mogas' | 'diesel' | 'other';
export type PistonFuelFlowUnit = 'kg/h' | 'L/h' | 'lb/h' | 'US gal/h';
export type PistonEngineProvenance = {
  classification: PistonEngineDataClassification;
  sourceName: string;
  sourceReference?: string;
  sourceUrl?: string;
  sourceFiles?: PropellerSourceFileReference[];
  operatingConditions: Record<string, string | number>;
  limitations: string[];
};

export type PistonEngineOperatingLimits = {
  minimumRpm: number;
  maximumRpm: number;
  ratedRpm: number;
  continuousPowerW?: number;
  maximumPowerW?: number;
  minimumThrottle: number;
  maximumThrottle: number;
  maximumAltitudeM?: number;
};

export type PistonEngineGearbox = {
  id: string;
  engineToPropellerRatio: number;
  efficiency: number;
  dataSource: PistonEngineDataClassification;
  limitations: string[];
};

export type PistonFuelSpecification = {
  type: PistonFuelType;
  densityKgPerL: number;
  lowerHeatingValueJPerKg?: number;
  dataSource: PistonEngineDataClassification;
  limitations: string[];
};

export type PistonEngineGrid3D = readonly (readonly (readonly (number | undefined)[])[])[];
export type PistonEnginePerformanceMap = {
  modelVersion: typeof PISTON_ENGINE_MAP_VERSION;
  id: string;
  engineId: string;
  rpmAxis: readonly number[];
  throttleAxis: readonly number[];
  altitudeAxisM: readonly number[];
  shaftPowerW: PistonEngineGrid3D;
  bsfcGPerKWh?: PistonEngineGrid3D;
  fuelFlowKgPerH?: PistonEngineGrid3D;
  provenance: PistonEngineProvenance;
  revision: number;
  limitations: string[];
};

export type PistonEngineAltitudeModel = {
  kind: 'naturally-aspirated-density-power-proxy';
  referenceAltitudeM: number;
  densityExponent: number;
  assumptions: string[];
};

export type PistonEngineSpecification = {
  modelVersion: typeof PISTON_ENGINE_MODEL_VERSION;
  id: string;
  manufacturerOrModel: string;
  provenance: PistonEngineProvenance;
  ratedShaftPowerW: number;
  ratedRpm: number;
  maximumTorqueNm?: number;
  naturallyAspirated: boolean;
  operatingLimits: PistonEngineOperatingLimits;
  massKg?: number;
  installationPositionM: Vector3;
  fuel: PistonFuelSpecification;
  gearbox?: PistonEngineGearbox;
  performanceMap?: PistonEnginePerformanceMap;
  altitudeModel?: PistonEngineAltitudeModel;
};

export type PistonEngineMapValidation = { status: PropulsionSupportState; errors: string[]; warnings: string[]; checkedCells: number };
export type PistonEngineEvaluationRequest = { engine: PistonEngineSpecification; engineRpm: number; throttle: number; altitudeM: number };
export type PistonEngineLimitViolation = { id: 'rpm' | 'throttle' | 'power' | 'torque' | 'altitude' | 'fuel'; severity: 'warning' | 'invalid'; message: string; actual?: number; limit?: number; unit?: string };
export type PistonEngineEvaluation = {
  contract: PropulsionResultContract;
  engineId: string;
  engineRpm: number;
  propellerRpm: number;
  throttle: number;
  altitudeM: number;
  availableEngineShaftPowerW?: number;
  availablePropellerShaftPowerW?: number;
  engineTorqueNm?: number;
  propellerTorqueNm?: number;
  gearboxLossW?: number;
  bsfcGPerKWh?: number;
  fuelFlowKgPerH?: number;
  fuelFlowLPerH?: number;
  fuelEnergyRateW?: number;
  altitudeDerateFactor?: number;
  mapProvenance?: { mapId: string; revision: number; rpmBounds?: [number, number]; throttleBounds?: [number, number]; altitudeBounds?: [number, number] };
  limitViolations: PistonEngineLimitViolation[];
  warnings: string[];
};

export type PistonEngineImportRequest = {
  format: 'generic-csv';
  text: string;
  engineId: string;
  mapId: string;
  sourceFile: PropellerSourceFileReference;
  provenance: Omit<PistonEngineProvenance, 'sourceFiles'>;
};

export type PistonPropellerOperatingPointRequest = {
  engine: PistonEngineSpecification;
  propeller: PropellerPerformanceDataset;
  altitudeM: number;
  trueAirspeedMs: number;
  axialInflowVelocityMs?: number;
  densityKgM3?: number;
  speedOfSoundMs?: number;
  throttle: number;
  requestedDatasetRevision?: number;
  installation?: PropulsionInstallation;
};

export type PistonOperatingPointRoot = {
  propellerRpm: number;
  engineRpm: number;
  engineTorqueNm: number;
  propellerAbsorbedTorqueNm: number;
  shaftPowerW: number;
  engine: PistonEngineEvaluation;
  propeller: PropellerPerformanceEvaluation;
  torqueResidualNm: number;
  powerResidualW: number;
  fuelFlowKgPerH?: number;
  fuelFlowLPerH?: number;
  limitViolations: PistonEngineLimitViolation[];
};

export type PistonOperatingPointIteration = { propellerRpm: number; engineRpm: number; residualTorqueNm?: number; valid: boolean };
export type PistonPropellerOperatingPointResult = {
  contract: PropulsionResultContract;
  status: OperatingPointSolverStatus;
  root?: PistonOperatingPointRoot;
  roots: PistonOperatingPointRoot[];
  admissibleRpmIntervals: Array<[number, number]>;
  iterations: PistonOperatingPointIteration[];
  convergence: { toleranceTorqueNm: number; tolerancePowerW: number; iterationCount: number; finalTorqueResidualNm?: number; finalPowerResidualW?: number };
  warnings: string[];
  limitations: string[];
};

export type PistonFuelConsumptionResult = {
  contract: PropulsionResultContract;
  status: 'valid' | 'invalid' | 'unavailable';
  durationS: number;
  fuelFlowKgPerH?: number;
  fuelFlowLPerH?: number;
  fuelConsumedKg?: number;
  fuelConsumedL?: number;
  fuelEnergyConsumedJ?: number;
  warnings: string[];
};

export type PistonFuelEnduranceResult = {
  contract: PropulsionResultContract;
  status: 'valid' | 'invalid' | 'unavailable';
  usableFuelMassKg?: number;
  enduranceS?: number;
  enduranceH?: number;
  reserveFuelMassKg?: number;
  warnings: string[];
};
