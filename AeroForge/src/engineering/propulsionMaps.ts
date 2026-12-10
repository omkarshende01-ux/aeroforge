import type { MapEvaluation, MapValidation, PropulsionMapRecord, RectilinearScalarMap, ScalarMapPoint } from '../domain/propulsion';

function finite(value: number): boolean { return Number.isFinite(value); }

function validateAxis(name: string, values: readonly number[], errors: string[]): void {
  if (values.length < 2) errors.push(`${name} requires at least two coordinates.`);
  for (let index = 0; index < values.length; index += 1) {
    if (!finite(values[index])) errors.push(`${name} contains a non-finite coordinate.`);
    if (index > 0 && values[index] <= values[index - 1]) errors.push(`${name} must be strictly increasing without duplicate coordinates.`);
  }
}

export function validatePropulsionMapRecord(record: PropulsionMapRecord): MapValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!record.id || !record.componentIdentity) errors.push('Map identity and component identity are required.');
  if (!Number.isInteger(record.revision) || record.revision < 0) errors.push('Map revision must be a nonnegative integer.');
  if (record.independentVariables.length === 0 || record.dependentVariables.length === 0) errors.push('At least one independent and dependent variable is required.');
  for (const [name, bound] of Object.entries(record.validityBounds)) {
    if (!finite(bound.minimum) || !finite(bound.maximum) || bound.minimum > bound.maximum) errors.push(`${name}: validity bounds are invalid.`);
    if (!bound.unit) errors.push(`${name}: validity-bound unit is required.`);
  }
  for (const row of record.rawSourceData) {
    if (row.some((value) => !finite(value))) errors.push('Raw source data must contain only finite values.');
  }
  if (!record.sourceUrlOrDocumentReference && record.dataClassification !== 'manufactured-verification') warnings.push('Map provenance has no source URL or document reference.');
  if (record.interpolationAssumptions.length === 0) warnings.push('Interpolation assumptions are not recorded.');
  return { status: errors.length === 0 ? 'valid' : 'invalid', errors, warnings };
}

export function validateLinearMap(points: readonly ScalarMapPoint[]): MapValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (points.length < 2) errors.push('A bounded linear map requires at least two points.');
  for (let index = 0; index < points.length; index += 1) {
    if (!finite(points[index].coordinate) || !finite(points[index].value)) errors.push('Linear map coordinates and values must be finite.');
    if (index > 0 && points[index].coordinate <= points[index - 1].coordinate) errors.push('Linear map coordinates must be strictly increasing without duplicates.');
  }
  return { status: errors.length === 0 ? 'valid' : 'invalid', errors, warnings };
}

export function interpolateBoundedLinear(points: readonly ScalarMapPoint[], coordinate: number, provenance: PropulsionMapRecord): MapEvaluation {
  const validation = validateLinearMap(points);
  const base = { provenance: { mapId: provenance.id, mapRevision: provenance.revision }, warnings: [...validation.errors, ...validation.warnings] };
  if (validation.status === 'invalid' || !finite(coordinate)) return { ...base, status: 'invalid' };
  if (coordinate < points[0].coordinate || coordinate > points[points.length - 1].coordinate) return { ...base, status: 'out-of-range' };
  const upperIndex = points.findIndex((point) => point.coordinate >= coordinate);
  if (upperIndex === 0) return { ...base, status: 'valid', value: points[0].value, provenance: { ...base.provenance, xBounds: [points[0].coordinate, points[0].coordinate] } };
  const lower = points[upperIndex - 1];
  const upper = points[upperIndex];
  const fraction = (coordinate - lower.coordinate) / (upper.coordinate - lower.coordinate);
  return { ...base, status: 'valid', value: lower.value + fraction * (upper.value - lower.value), provenance: { ...base.provenance, xBounds: [lower.coordinate, upper.coordinate] } };
}

export function validateRectilinearScalarMap(map: RectilinearScalarMap): MapValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  validateAxis('xAxis', map.xAxis, errors);
  validateAxis('yAxis', map.yAxis, errors);
  if (map.values.length !== map.yAxis.length) errors.push('Map row count must equal y-axis length.');
  for (const row of map.values) if (row.length !== map.xAxis.length) errors.push('Every map row must equal x-axis length.');
  const provenance = validatePropulsionMapRecord(map.provenance);
  errors.push(...provenance.errors);
  warnings.push(...provenance.warnings);
  return { status: errors.length === 0 ? 'valid' : 'invalid', errors, warnings };
}

function bracket(axis: readonly number[], value: number): { lower: number; upper: number } | undefined {
  if (value < axis[0] || value > axis[axis.length - 1]) return undefined;
  const upper = axis.findIndex((coordinate) => coordinate >= value);
  return upper === 0 ? { lower: 0, upper: 0 } : { lower: upper - 1, upper };
}

export function interpolateBoundedBilinear(map: RectilinearScalarMap, x: number, y: number): MapEvaluation {
  const validation = validateRectilinearScalarMap(map);
  const provenance = { mapId: map.provenance.id, mapRevision: map.provenance.revision };
  if (validation.status === 'invalid' || !finite(x) || !finite(y)) return { status: 'invalid', provenance, warnings: [...validation.errors, ...validation.warnings] };
  const xBracket = bracket(map.xAxis, x);
  const yBracket = bracket(map.yAxis, y);
  if (!xBracket || !yBracket) return { status: 'out-of-range', provenance, warnings: [...validation.warnings] };
  const cells = [
    map.values[yBracket.lower][xBracket.lower], map.values[yBracket.lower][xBracket.upper],
    map.values[yBracket.upper][xBracket.lower], map.values[yBracket.upper][xBracket.upper],
  ];
  if (cells.some((value) => value === undefined || !finite(value))) return { status: 'incomplete-cell', provenance, warnings: ['Interpolation cell contains missing or non-finite data.'] };
  const xFraction = xBracket.lower === xBracket.upper ? 0 : (x - map.xAxis[xBracket.lower]) / (map.xAxis[xBracket.upper] - map.xAxis[xBracket.lower]);
  const yFraction = yBracket.lower === yBracket.upper ? 0 : (y - map.yAxis[yBracket.lower]) / (map.yAxis[yBracket.upper] - map.yAxis[yBracket.lower]);
  const lower = (cells[0] as number) + xFraction * ((cells[1] as number) - (cells[0] as number));
  const upper = (cells[2] as number) + xFraction * ((cells[3] as number) - (cells[2] as number));
  return {
    status: 'valid',
    value: lower + yFraction * (upper - lower),
    provenance: { ...provenance, xBounds: [map.xAxis[xBracket.lower], map.xAxis[xBracket.upper]], yBounds: [map.yAxis[yBracket.lower], map.yAxis[yBracket.upper]] },
    warnings: [...validation.warnings],
  };
}
