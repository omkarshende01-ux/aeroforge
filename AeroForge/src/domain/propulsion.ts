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
