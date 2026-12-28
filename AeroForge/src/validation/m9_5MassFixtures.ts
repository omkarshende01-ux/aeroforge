import type { AircraftLoadingCase, AircraftMassComponent, AircraftMassModel, AircraftMassRequest } from '../domain/aircraftMass';

export const m95Provenance = { classification: 'manufactured-verification' as const, source: 'M9.5 independent analytical mass fixture', confidence: 'specified' as const, limitations: ['Manufactured fixture, not a measured aircraft or manufacturer specification.'] };
export const m95Component = (id: string, massKg: number, positionM: [number, number, number]): AircraftMassComponent => ({ kind: 'component', id, name: id, parentId: 'aircraft', physicalId: id, category: 'empty', massKg, positionM, provenance: m95Provenance, inertia: { kind: 'point-mass' } });
export const m95Model = (): AircraftMassModel => ({ modelVersion: '1.0.0', revision: 1, sourceDesignRevision: 7, assumptions: ['Two explicitly declared point masses.'], nodes: [{ kind: 'group', id: 'aircraft', name: 'Aircraft' }, m95Component('a', 2, [0, 0, 0]), m95Component('b', 6, [4, 2, 0])] });
export const m95Case: AircraftLoadingCase = { id: 'nominal', name: 'Nominal', componentMassKg: {} };
export const m95Request = (model = m95Model()): AircraftMassRequest => ({ model, loadingCase: m95Case, authoritativeMassKg: 8, closureToleranceKg: 1e-9, referencePositionM: [0, 0, 0], currentModelRevision: model.revision, currentDesignRevision: 7 });
