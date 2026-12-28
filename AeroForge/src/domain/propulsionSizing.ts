import type { AircraftCgLimits, AircraftLoadingCase, AircraftMassModel, AircraftMassResult, MassProvenance } from './aircraftMass';
import type { AircraftDesign } from './types';
import type { BatteryPackSpecification, ElectricMotorSpecification, ElectronicSpeedControllerSpecification, PistonEngineSpecification, PropellerPerformanceDataset, Vector3 } from './propulsion';

export type PropulsionSizingPoint = {
  id: string; name: string; altitudeM: number; airspeedMs: number; durationS: number; command: number;
  demand: { kind: 'thrust'; thrustN: number; source: string } | { kind: 'level-flight-or-climb'; climbRateMs: number };
};
export type InstalledPropellerMass = { massKg: number; positionM: Vector3; provenance: MassProvenance };
type CandidateBase = {
  id: string; name: string; revision: number; currentRevision: number;
  propeller: PropellerPerformanceDataset; requestedPropellerRevision: number;
  propellerMass: InstalledPropellerMass;
  /** Existing leaf slots explicitly replaced in the PROPOSAL, never in AircraftDesign. */
  bindings: { drive: string; storage: string; propeller: string; controller?: string };
};
export type PropulsionSizingCandidate = CandidateBase & (
  | { kind: 'electric'; motor: ElectricMotorSpecification; esc: ElectronicSpeedControllerSpecification; battery: BatteryPackSpecification }
  | { kind: 'piston'; engine: PistonEngineSpecification; driveMassBasis: 'includes-gearbox' | 'unspecified' }
);
export type PropulsionSizingRequest = {
  modelVersion: '1.0.0'; revision: number; currentRevision: number;
  design: AircraftDesign; massModel: AircraftMassModel; currentMassRevision: number;
  loadingCase: AircraftLoadingCase; cgLimits?: AircraftCgLimits; referencePositionM: Vector3; closureToleranceKg: number;
  points: PropulsionSizingPoint[]; candidates: PropulsionSizingCandidate[];
  reserveFraction: number; socSampleCount: number;
};
export type SizingPointSample = {
  soc?: number; rpm: number; thrustN: number; torqueNm: number; shaftPowerW: number;
  usefulPowerW: number; efficiency?: number; sourcePowerW: number; terminalPowerW?: number;
  currentA?: number; fuelFlowKgPerH?: number; gearboxLossW: number; totalLossW: number;
  torqueResidualNm: number; powerResidualW: number; warnings: string[];
};
export type SizingPointResult = {
  pointId: string; name: string; status: 'supported' | 'infeasible' | 'unsupported' | 'invalid';
  samples: SizingPointSample[]; budgetSample?: SizingPointSample;
  requiredThrustN?: number; minimumThrustMarginN?: number;
  shaftEnergyJ?: number; sourceEnergyJ?: number; lossEnergyJ?: number; usefulEnergyJ?: number;
  diagnostics: string[];
};
export type PropulsionCandidateResult = {
  id: string; name: string; kind: 'electric' | 'piston'; status: 'feasible' | 'infeasible' | 'unsupported' | 'invalid' | 'stale';
  points: SizingPointResult[]; proposalModel?: AircraftMassModel;
  startMass?: AircraftMassResult; endMass?: AircraftMassResult;
  requiredFuelKg?: number; unusableFuelKg?: number; reserveFuelKg?: number; loadedFuelKg?: number;
  requiredChargeAh?: number; availableChargeAh?: number; finalSocEstimate?: number; reserveSoc?: number;
  shaftEnergyJ?: number; sourceEnergyJ?: number; lossEnergyJ?: number; terminalEnergyJ?: number;
  energyResidualJ?: number; massResidualKg?: number;
  provenance: string[]; diagnostics: string[]; limitations: string[];
};
export type PropulsionSizingResult = {
  modelVersion: '1.0.0'; revision: number; status: 'complete' | 'infeasible' | 'unsupported' | 'invalid' | 'stale';
  selectedCandidateId?: string; candidates: PropulsionCandidateResult[]; diagnostics: string[]; limitations: string[];
};
