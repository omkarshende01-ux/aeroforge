import { describe, expect, it } from 'vitest';
import { amplifiedStructuralNodePosition, deformationScaleLabel } from './structuralVisualization';

describe('structural deformation visualization', () => {
  it('applies translation and small rigid-section rotation without changing the source node', () => {
    const node = {
      referenceAxisPositionM: [10, 20, 30] as [number, number, number],
      elasticAxisPositionM: [10, 21, 30] as [number, number, number],
      displacementGlobalM: [0.1, 0.2, 0.3] as [number, number, number],
      rotationGlobalRad: [0, 0, 0.01] as [number, number, number],
    };
    expect(amplifiedStructuralNodePosition(node, 1)).toEqual([10.11, 20.2, 30.3]);
    expect(amplifiedStructuralNodePosition(node, 5)).toEqual([10.55, 21, 31.5]);
    expect(node.referenceAxisPositionM).toEqual([10, 20, 30]);
  });

  it('labels true scale separately from exaggerated display', () => {
    expect(deformationScaleLabel(1)).toBe('TRUE SCALE');
    expect(deformationScaleLabel(25)).toBe('EXAGGERATED DISPLAY');
  });

  it('rejects invalid display amplification', () => {
    expect(() => amplifiedStructuralNodePosition({ referenceAxisPositionM: [0, 0, 0], elasticAxisPositionM: [0, 0, 0], displacementGlobalM: [0, 0, 0], rotationGlobalRad: [0, 0, 0] }, Number.NaN)).toThrow(/amplification/i);
  });
});
