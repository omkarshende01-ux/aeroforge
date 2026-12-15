export type LinearDiagnostics = {
  absoluteResidualInfinity: number;
  normalizedResidualInfinity: number;
  relativeBackwardError: number;
  residual: Float64Array;
  matrixInfinityNorm: number;
  /** Minimum |U_ii| divided by ||A||_infinity; a pivot proxy, not a condition number. */
  minimumRelativePivot: number;
  pivotGrowth: number;
  factorizationMs: number;
  solutionMs: number;
};
export type LinearSolution = {
  status: 'success' | 'warning' | 'invalid' | 'failed';
  solution?: Float64Array;
  diagnostics?: LinearDiagnostics;
  messages: string[];
};
