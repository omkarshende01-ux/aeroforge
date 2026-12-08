import { Line } from '@react-three/drei';
import type { StructuralBeamAnalysisResult } from '../domain/structuralBeam';
import type { StructuralStressAnalysisResult } from '../domain/structuralStress';
import type { StructuralLoadCase } from '../domain/structuralLoads';
import { amplifiedStructuralNodePosition } from '../engineering/structuralVisualization';

type Props = { beam?: StructuralBeamAnalysisResult; stress?: StructuralStressAnalysisResult; loadCase?: StructuralLoadCase; branchVisibility: { port: boolean; starboard: boolean }; showLoads: boolean; showDeformed: boolean; deformationAmplification: number; mode: 'normal' | 'torsion' | 'utilization' };
const color = (value: number, max: number, signed: boolean) => { if (!Number.isFinite(value) || max <= 0) return '#657686'; const ratio = Math.max(-1, Math.min(1, value / max)); if (!signed) { const t = Math.max(0, Math.min(1, Math.abs(ratio))); return 'rgb(' + Math.round(60 + 190 * t) + ',' + Math.round(190 - 100 * t) + ',' + Math.round(220 - 120 * t) + ')'; } return ratio >= 0 ? 'rgb(' + Math.round(100 + 155 * Math.abs(ratio)) + ',' + Math.round(150 - 100 * Math.abs(ratio)) + ',' + Math.round(190 - 150 * Math.abs(ratio)) + ')' : 'rgb(' + Math.round(80 - 30 * Math.abs(ratio)) + ',' + Math.round(150 - 80 * Math.abs(ratio)) + ',220)'; };

export function StructuralOverlay({ beam, stress, loadCase, branchVisibility, showLoads, showDeformed, deformationAmplification, mode }: Props) {
  if (!beam && !stress) return null;
  const allSamples = stress ? [...stress.branches.port.samples, ...stress.branches.starboard.samples] : [];
  const values = allSamples.map((sample) => mode === 'normal' ? sample.stressPa.normalPa : mode === 'torsion' ? sample.torsionalShear.valuePa ?? 0 : sample.failureChecks.find((check) => check.utilization !== undefined)?.utilization ?? 0).filter(Number.isFinite);
  const max = Math.max(1, ...values.map((value) => Math.abs(value)));
  return <>{(['port', 'starboard'] as const).filter((branch) => branchVisibility[branch]).flatMap((branch) => {
    const beamBranch = beam?.branches[branch]; const branchSamples = allSamples.filter((sample) => sample.branchId === branch);
    const sign = branch === 'port' ? -1 : 1;
    const reference = beamBranch?.nodes.map((node) => node.elasticAxisPositionM as [number, number, number]) ?? [];
    const deformed = beamBranch?.nodes.map((node) => amplifiedStructuralNodePosition(node, deformationAmplification)) ?? [];
     return [reference.length > 1 && <Line key={branch + '-axis'} points={reference} color={branch === 'port' ? '#8bb8ff' : '#ff9e76'} lineWidth={1.6} depthTest={false} />, showDeformed && deformed.length > 1 && <Line key={branch + '-deformed'} points={deformed} color="#f4e28a" lineWidth={2.4} depthTest={false} />, ...branchSamples.map((sample) => { const value = mode === 'normal' ? sample.stressPa.normalPa : mode === 'torsion' ? sample.torsionalShear.valuePa ?? 0 : sample.failureChecks.find((check) => check.utilization !== undefined)?.utilization ?? 0; const point: [number, number, number] = [sample.evaluationPointM[0], sign * sample.spanPositionM, sample.evaluationPointM[1]]; return <mesh key={sample.id} position={point}><sphereGeometry args={[0.025, 8, 6]} /><meshBasicMaterial color={color(value, max, mode === 'normal')} depthTest={false} /></mesh>; }), ...(showLoads ? (loadCase?.branches[branch].stationLoads ?? []).map((load) => { const start: [number, number, number] = [load.applicationPositionM[0], sign * load.applicationPositionM[1], load.applicationPositionM[2]]; const end: [number, number, number] = [start[0] + load.forceN[0] / 10000, start[1] + load.forceN[1] / 10000, start[2] + load.forceN[2] / 10000]; return <Line key={branch + '-load-' + load.stationId} points={[start, end]} color="#f5c66e" lineWidth={1.2} depthTest={false} />; }) : [])];
  })}</>;
}
