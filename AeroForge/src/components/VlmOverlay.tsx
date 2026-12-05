import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { AerodynamicMesh, AerodynamicPanel, AnalysisSurfaceId } from '../domain/analysisGeometry';
import type { VlmResult } from '../domain/vlmAnalysis';
import { colorRange, panelValues, signedColor } from '../engineering/vlmPresentation';

export type VlmOverlayOptions = { mode: 'none' | 'circulation' | 'lift'; surface: 'all' | AnalysisSurfaceId; wake: boolean; forces: boolean; fixedRange?: number; onSelect: (panel: AerodynamicPanel) => void };

export function VlmOverlay({ mesh, result, options }: { mesh: AerodynamicMesh; result: VlmResult; options: VlmOverlayOptions }) {
  const values = panelValues(mesh, result, options.mode);
  const range = colorRange(values, options.fixedRange ?? 0);
  const lines = useMemo(() => {
    const coords: number[] = [];
    if (options.wake) for (const panel of mesh.panels) if (panel.trailingEdge && (options.surface === 'all' || panel.parentSurfaceId === options.surface)) for (const point of [panel.corners.trailingSpanStart, panel.corners.trailingSpanEnd]) coords.push(...point, point[0] + 10, point[1], point[2]);
    if (options.forces) {
      const loads = (result.strips ?? []).filter((s) => options.surface === 'all' || s.surfaceId === options.surface).flatMap((s) => [...s.boundLoads, ...s.connectorLoads]);
      const max = Math.max(0, ...loads.map((l) => Math.hypot(...l.forceN)));
      if (max > 0) for (const load of loads) {
        const p = new THREE.Vector3(...load.positionM); const v = new THREE.Vector3(...load.forceN).divideScalar(max); const length = v.length();
        if (length === 0) continue;
        const tip = p.clone().add(v); const direction = v.clone().normalize(); const reference = Math.abs(direction.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0); const side = new THREE.Vector3().crossVectors(direction, reference).normalize();
        const back = tip.clone().addScaledVector(direction, -Math.min(0.15, length * 0.3)); const width = Math.min(0.06, length * 0.12);
        coords.push(...p.toArray(), ...tip.toArray(), ...tip.toArray(), ...back.clone().addScaledVector(side, width).toArray(), ...tip.toArray(), ...back.addScaledVector(side, -width).toArray());
      }
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3)); return geometry;
  }, [mesh, result, options.wake, options.forces, options.surface]);
  useEffect(() => () => lines.dispose(), [lines]);
  return <group>{options.mode !== 'none' && mesh.panels.map((panel, i) => {
    if ((options.surface !== 'all' && panel.parentSurfaceId !== options.surface) || values[i] === undefined) return null;
    const c = panel.corners; const vertices = [...c.leadingSpanStart, ...c.trailingSpanStart, ...c.trailingSpanEnd, ...c.leadingSpanStart, ...c.trailingSpanEnd, ...c.leadingSpanEnd];
    return <mesh key={panel.id} onClick={(event) => { event.stopPropagation(); options.onSelect(panel); }} renderOrder={12}><bufferGeometry><bufferAttribute attach="attributes-position" args={[new Float32Array(vertices), 3]} /></bufferGeometry><meshBasicMaterial color={signedColor(values[i]!, range)} side={THREE.DoubleSide} transparent opacity={0.85} depthTest={false} /></mesh>;
  })}<lineSegments geometry={lines} renderOrder={13}><lineBasicMaterial color="#f9db7d" depthTest={false} /></lineSegments></group>;
}
