import type { VortexVector3 } from '../../domain/vortexElements';

const inverseFourPi = 1 / (4 * Math.PI);

export const M7_1_VORTEX_BENCHMARKS = {
  finitePerpendicular: {
    startM: [-1, 0, 0] as VortexVector3,
    endM: [1, 0, 0] as VortexVector3,
    evaluationM: [0, 1, 0] as VortexVector3,
    expectedMps: [0, 0, Math.SQRT2 * inverseFourPi] as VortexVector3,
  },
  semiInfinitePerpendicular: {
    originM: [0, 0, 0] as VortexVector3,
    direction: [1, 0, 0] as VortexVector3,
    evaluationM: [0, 1, 0] as VortexVector3,
    expectedMps: [0, 0, inverseFourPi] as VortexVector3,
  },
  infiniteStraight: {
    evaluationM: [0, 1, 0] as VortexVector3,
    expectedMps: [0, 0, 1 / (2 * Math.PI)] as VortexVector3,
  },
  horseshoe: {
    boundStartM: [0, -1, 0] as VortexVector3,
    boundEndM: [0, 1, 0] as VortexVector3,
    wakeDirection: [1, 0, 0] as VortexVector3,
    evaluationM: [0, 0, 1] as VortexVector3,
    expectedMps: [Math.SQRT2 * inverseFourPi, 0, -inverseFourPi] as VortexVector3,
  },
} as const;
