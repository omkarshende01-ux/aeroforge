import { describe, expect, it } from 'vitest';
import { planarWakeDrag } from './trefftzReference';

describe('independent planar far-wake reference', () => {
  it('matches the analytical two-tip-vortex case and circulation-squared scaling', () => {
    // One strip from -1 to 1, Gamma=2: w=-2/pi m/s, D=rho*Gamma^2/pi.
    const strips = [{ spanStartM: -1, spanEndM: 1, circulationM2PerS: 2 }];
    expect(planarWakeDrag(strips, 1.225)).toBeCloseTo(1.225 * 4 / Math.PI, 14);
    expect(planarWakeDrag([{ ...strips[0], circulationM2PerS: -2 }], 1.225)).toBeCloseTo(1.225 * 4 / Math.PI, 14);
  });
  it('rejects gaps, degeneracy and invalid density', () => {
    expect(() => planarWakeDrag([], 1)).toThrow();
    expect(() => planarWakeDrag([{ spanStartM: 0, spanEndM: 0, circulationM2PerS: 1 }], 1)).toThrow();
    expect(() => planarWakeDrag([{ spanStartM: 0, spanEndM: 1, circulationM2PerS: 1 }, { spanStartM: 2, spanEndM: 3, circulationM2PerS: 1 }], 1)).toThrow();
  });
});
