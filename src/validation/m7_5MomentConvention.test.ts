import { describe, expect, it } from 'vitest';
import { momentAboutReference } from '../engineering/vlmAnalysis';

describe('independent aircraft-axis pitching moment sign', () => {
  it('maps upward force ahead of the reference to positive nose-up and aft to negative', () => {
    // r × F, aircraft +x aft, +y starboard, +z up: My = -rx Fz.
    const force = [0, 0, 10] as const, reference = [0, 0, 0] as const;
    expect(momentAboutReference(force, [-2, 0, 0], reference)[1]).toBe(20);
    expect(momentAboutReference(force, [2, 0, 0], reference)[1]).toBe(-20);
    // q S c is positive, so its coefficient preserves the same sign.
    expect(momentAboutReference(force, [-2, 0, 0], reference)[1] / (50 * 2 * 4)).toBe(0.05);
    expect(momentAboutReference(force, [2, 0, 0], reference)[1] / (50 * 2 * 4)).toBe(-0.05);
  });
});
