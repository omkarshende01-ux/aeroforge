import type { VortexVector3 } from '../domain/vortexElements';

export function isFiniteVector3(vector: VortexVector3): boolean {
  return vector.every(Number.isFinite);
}

export function addVector3(a: VortexVector3, b: VortexVector3): VortexVector3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function subtractVector3(a: VortexVector3, b: VortexVector3): VortexVector3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scaleVector3(vector: VortexVector3, factor: number): VortexVector3 {
  return [vector[0] * factor, vector[1] * factor, vector[2] * factor];
}

export function dotVector3(a: VortexVector3, b: VortexVector3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function crossVector3(a: VortexVector3, b: VortexVector3): VortexVector3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function magnitudeVector3(vector: VortexVector3): number {
  return Math.hypot(vector[0], vector[1], vector[2]);
}

export function normalizeVector3(vector: VortexVector3): VortexVector3 | undefined {
  const magnitude = magnitudeVector3(vector);
  return Number.isFinite(magnitude) && magnitude > 0 ? scaleVector3(vector, 1 / magnitude) : undefined;
}

export function sumVector3(vectors: readonly VortexVector3[]): VortexVector3 {
  return vectors.reduce<VortexVector3>((sum, vector) => addVector3(sum, vector), [0, 0, 0]);
}
