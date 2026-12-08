import type { StructuralBeamNodeResult } from '../domain/structuralBeam';
import type { VortexVector3 } from '../domain/vortexElements';
import { addVector3, crossVector3, scaleVector3, subtractVector3 } from './vector3';

export const DEFORMATION_AMPLIFICATION_PRESETS = [1, 5, 10, 25, 50, 100] as const;
export type DeformationAmplification = (typeof DEFORMATION_AMPLIFICATION_PRESETS)[number];

export type StructuralVisualizationNode = Pick<StructuralBeamNodeResult, 'referenceAxisPositionM' | 'elasticAxisPositionM' | 'displacementGlobalM' | 'rotationGlobalRad'>;

/** Apply the supported small-rotation beam convention to a display-only node position. */
export function amplifiedStructuralNodePosition(node: StructuralVisualizationNode, amplification: number): VortexVector3 {
  if (!Number.isFinite(amplification) || amplification < 0) throw new Error('Deformation amplification must be finite and nonnegative.');
  const referenceToElastic = subtractVector3(node.referenceAxisPositionM, node.elasticAxisPositionM);
  const referenceDisplacement = addVector3(node.displacementGlobalM, crossVector3(node.rotationGlobalRad, referenceToElastic));
  return addVector3(node.referenceAxisPositionM, scaleVector3(referenceDisplacement, amplification));
}

export function deformationScaleLabel(amplification: number): 'TRUE SCALE' | 'EXAGGERATED DISPLAY' {
  return amplification === 1 ? 'TRUE SCALE' : 'EXAGGERATED DISPLAY';
}
