import type { PropulsionMassAccountingResult, PropulsionMassComponent, PropulsionMassKind, Vector3 } from '../domain/propulsion';

const requiredKinds: PropulsionMassKind[] = ['motor', 'engine', 'controller', 'propeller', 'battery-system', 'fuel-system', 'fuel'];

function finiteVector(vector: Vector3): boolean { return vector.every(Number.isFinite); }

function addMassMoment(a: Vector3, b: Vector3, massKg: number): Vector3 {
  return [a[0] + b[0] * massKg, a[1] + b[1] * massKg, a[2] + b[2] * massKg];
}

export function calculatePropulsionMassAccounting(components: readonly PropulsionMassComponent[]): PropulsionMassAccountingResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const ids = new Set<string>();
  let ownedMassKg = 0;
  let firstMoment: Vector3 = [0, 0, 0];
  for (const component of components) {
    if (ids.has(component.id)) errors.push(`Duplicate propulsion mass component id "${component.id}".`);
    ids.add(component.id);
    if (!Number.isFinite(component.massKg) || component.massKg < 0) errors.push(`${component.id}: mass must be finite and nonnegative.`);
    if (!finiteVector(component.positionM)) errors.push(`${component.id}: installation position must be finite.`);
    if (component.alreadyIncludedInLegacyMassModel && component.ownership === 'propulsion-system') warnings.push(`${component.id}: marked as already included in the legacy mass model; it is not added to a complete aircraft mass total.`);
    if (component.ownership === 'propulsion-system' && !component.alreadyIncludedInLegacyMassModel) {
      ownedMassKg += component.massKg;
      firstMoment = addMassMoment(firstMoment, component.positionM, component.massKg);
    }
  }
  const presentKinds = new Set(components.map((component) => component.kind));
  const omittedKinds = requiredKinds.filter((kind) => !presentKinds.has(kind));
  if (omittedKinds.length > 0) warnings.push(`Component records are incomplete; omitted categories: ${omittedKinds.join(', ')}.`);
  if (components.some((component) => component.source === 'estimated')) warnings.push('One or more component masses are estimated rather than entered or calculated from a complete component record.');
  const status = errors.length > 0 ? 'invalid' : components.length === 0 ? 'partial' : 'partial';
  const complete = errors.length === 0 && omittedKinds.length === 0;
  return {
    modelVersion: '1.0.0',
    status: errors.length > 0 ? 'invalid' : complete ? 'supported' : status,
    complete,
    components: [...components],
    ownedMassKg: errors.length > 0 ? 0 : ownedMassKg,
    centerOfMassM: errors.length === 0 && ownedMassKg > 0 ? [firstMoment[0] / ownedMassKg, firstMoment[1] / ownedMassKg, firstMoment[2] / ownedMassKg] : undefined,
    omittedKinds,
    warnings,
    errors,
  };
}
