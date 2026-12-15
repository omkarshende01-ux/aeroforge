import type { LinearSolution } from '../domain/linearSystem';

/** Dense row-major LU with partial pivoting. The caller's matrix and RHS are never modified. */

export function solveLinearSystem(matrix: Float64Array, rhs: Float64Array): LinearSolution {
  const n = rhs.length; const messages: string[] = [];
  if (!Number.isInteger(n) || n < 1 || n > 1024 || matrix.length !== n * n || !matrix.every(Number.isFinite) || !rhs.every(Number.isFinite)) return { status: 'invalid', messages: ['Matrix must be finite and square, RHS finite, and dimension between 1 and 1024.'] };
  let normA = 0; let maxA = 0;
  for (let i = 0; i < n; i++) { let row = 0; for (let j = 0; j < n; j++) { const v = Math.abs(matrix[i * n + j]); row += v; maxA = Math.max(maxA, v); } normA = Math.max(normA, row); }
  if (!Number.isFinite(normA) || normA === 0) return { status: 'failed', messages: ['Matrix has zero or non-finite infinity norm.'] };
  const lu = matrix.slice(); const permutation = Int32Array.from({ length: n }, (_, i) => i);
  const started = performance.now(); let minPivot = Infinity; let maxU = maxA;
  // Pivot threshold reflects accumulated double-precision roundoff relative to the matrix scale.
  const pivotTolerance = Number.EPSILON * n * normA;
  for (let k = 0; k < n; k++) {
    let row = k; let pivot = Math.abs(lu[k * n + k]);
    for (let i = k + 1; i < n; i++) { const value = Math.abs(lu[i * n + k]); if (value > pivot) { pivot = value; row = i; } }
    if (!Number.isFinite(pivot) || pivot <= pivotTolerance) return { status: 'failed', messages: [`Singular or numerically unresolved pivot at column ${k}; |pivot|=${pivot}, tolerance=${pivotTolerance}.`] };
    minPivot = Math.min(minPivot, pivot);
    if (row !== k) { for (let j = 0; j < n; j++) { const temporary = lu[k * n + j]; lu[k * n + j] = lu[row * n + j]; lu[row * n + j] = temporary; } const temporary = permutation[k]; permutation[k] = permutation[row]; permutation[row] = temporary; }
    const diagonal = lu[k * n + k];
    for (let i = k + 1; i < n; i++) {
      const at = i * n; const factor = lu[at + k] / diagonal; lu[at + k] = factor;
      for (let j = k + 1; j < n; j++) { const value = lu[at + j] - factor * lu[k * n + j]; lu[at + j] = value; maxU = Math.max(maxU, Math.abs(value)); }
    }
  }
  const factorizationMs = performance.now() - started; const solveStarted = performance.now();
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) { let value = rhs[permutation[i]]; for (let j = 0; j < i; j++) value -= lu[i * n + j] * x[j]; x[i] = value; }
  for (let i = n - 1; i >= 0; i--) { let value = x[i]; for (let j = i + 1; j < n; j++) value -= lu[i * n + j] * x[j]; x[i] = value / lu[i * n + i]; }
  const solutionMs = performance.now() - solveStarted;
  if (!x.every(Number.isFinite)) return { status: 'failed', messages: ['The computed solution contains non-finite values.'] };
  const residual = new Float64Array(n); let residualNorm = 0; let rhsNorm = 0; let xNorm = 0;
  for (let i = 0; i < n; i++) { let ax = 0; for (let j = 0; j < n; j++) ax += matrix[i * n + j] * x[j]; residual[i] = ax - rhs[i]; residualNorm = Math.max(residualNorm, Math.abs(residual[i])); rhsNorm = Math.max(rhsNorm, Math.abs(rhs[i])); xNorm = Math.max(xNorm, Math.abs(x[i])); }
  const scale = normA * xNorm + rhsNorm;
  const normalized = rhsNorm === 0 ? (residualNorm === 0 ? 0 : Infinity) : residualNorm / rhsNorm;
  const backward = scale === 0 ? (residualNorm === 0 ? 0 : Infinity) : residualNorm / scale;
  if (![residualNorm, backward, maxU].every(Number.isFinite)) return { status: 'failed', messages: ['Residual or factorization diagnostics overflowed.'] };
  const minimumRelativePivot = minPivot / normA; const pivotGrowth = maxU / maxA;
  if (minimumRelativePivot < 1e-10) messages.push('Small relative LU pivot: the system may be ill-conditioned; the pivot proxy is not a condition-number estimate.');
  if (pivotGrowth > 1e8) messages.push('Large elimination growth may amplify floating-point errors.');
  if (backward > 1e-10) messages.push('Relative backward error exceeds 1e-10.');
  return { status: messages.length ? 'warning' : 'success', solution: x, diagnostics: { absoluteResidualInfinity: residualNorm, normalizedResidualInfinity: normalized, relativeBackwardError: backward, residual, matrixInfinityNorm: normA, minimumRelativePivot, pivotGrowth, factorizationMs, solutionMs }, messages };
}
