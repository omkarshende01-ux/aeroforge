import { useEffect, useMemo, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls, OrthographicCamera } from '@react-three/drei';
import { useDesignStore } from '../state/useDesignStore';
import { controlSurfaceMeshes, fuselageGeometry, horizontalTailMesh, verticalTailMesh, wingMesh } from '../engineering/geometry';
import type { AircraftDesign } from '../domain/types';
import { physicalWingStations } from '../engineering/wingGeometry';
import { wingStationCrossSection } from '../engineering/wingLoft';
import { fuselageStationCrossSection } from '../engineering/fuselageGeometry';
import { horizontalTailPhysicalStations, verticalTailStationCrossSection } from '../engineering/tailGeometry';
import type { AerodynamicMesh, AerodynamicPanel, AnalysisPoint3, AnalysisSurfaceId } from '../domain/analysisGeometry';
import type { AirfoilLibrary } from '../domain/airfoilData';

type StandardView = 'isometric' | 'top' | 'side' | 'front';

function sourceStationId(design: AircraftDesign, stationId: string): string { return design.wing.symmetry === 'symmetric' ? stationId.replace(/-mirrored$/, '') : stationId; }

function WingStationOverlay({ design, airfoilLibrary, selectedStationId, onSelectStation, showDimensions, showCrossSections, showGeometryGuides }: { design: AircraftDesign; airfoilLibrary: AirfoilLibrary; selectedStationId?: string; onSelectStation?: (stationId: string) => void; showDimensions: boolean; showCrossSections: boolean; showGeometryGuides: boolean }) {
  const stations = useMemo(() => physicalWingStations(design.wing, airfoilLibrary), [airfoilLibrary, design.wing]);
  return <>{stations.map((station) => {
    const sourceId = sourceStationId(design, station.id); const selected = sourceId === selectedStationId;
    const quarterChordXM = station.leadingEdgeXM + 0.25 * station.chordM;
    const crossSection = wingStationCrossSection(station, undefined, airfoilLibrary); const closedCrossSection = [...crossSection, crossSection[0]];
    return <group key={station.id}>
      {showCrossSections && <Line points={closedCrossSection} color={selected ? '#ffe08a' : '#69c9d5'} lineWidth={selected ? 2.2 : 1.1} depthTest={false} onClick={(event) => { event.stopPropagation(); onSelectStation?.(sourceId); }} />}
      <group position={[quarterChordXM, station.spanPositionM, station.verticalPositionM]} rotation={[0, station.geometricTwistDeg * Math.PI / 180, 0]}>
      {showGeometryGuides && <mesh position={[0.25 * station.chordM, 0, 0]} onClick={(event) => { event.stopPropagation(); onSelectStation?.(sourceId); }}>
        <boxGeometry args={[station.chordM, selected ? 0.075 : 0.045, selected ? 0.075 : 0.045]} />
        <meshStandardMaterial color={selected ? '#ffe08a' : '#67c7d4'} emissive={selected ? '#c9752f' : '#16414a'} emissiveIntensity={selected ? 1.1 : 0.55} depthTest={false} />
      </mesh>}
      {showGeometryGuides && <mesh position={[-0.25 * station.chordM, 0, 0]} onClick={(event) => { event.stopPropagation(); onSelectStation?.(sourceId); }}>
        <sphereGeometry args={[selected ? 0.085 : 0.055, 14, 10]} /><meshBasicMaterial color="#84d9e3" depthTest={false} />
      </mesh>}
      {showGeometryGuides && <mesh onClick={(event) => { event.stopPropagation(); onSelectStation?.(sourceId); }}>
        <sphereGeometry args={[selected ? 0.11 : 0.07, 14, 10]} /><meshBasicMaterial color={selected ? '#fff0b3' : '#f0a267'} depthTest={false} />
      </mesh>}
      {showDimensions && <Html position={[0, 0, 0.18]} center distanceFactor={12} style={{ pointerEvents: 'none' }}><span className={selected ? 'station-annotation selected' : 'station-annotation'}>{sourceId}<b>y {station.spanPositionM.toFixed(2)} m · c {station.chordM.toFixed(2)} m · θ {station.geometricTwistDeg.toFixed(2)}°</b></span></Html>}
      </group>
    </group>;
  })}</>;
}

function FuselageStationOverlay({ design, selectedStationId, onSelectStation, showCrossSections }: { design: AircraftDesign; selectedStationId?: string; onSelectStation?: (stationId: string) => void; showCrossSections: boolean }) {
  return <>{design.fuselage.stations.map((station) => { const selected = station.id === selectedStationId; const points = fuselageStationCrossSection(station); const closed = points.length > 1 ? [...points, points[0]] : points; return <group key={station.id}>
    {showCrossSections && closed.length > 1 && <Line points={closed} color={selected ? '#ffe08a' : '#8ea9c7'} lineWidth={selected ? 2.3 : 1.1} depthTest={false} onClick={(event) => { event.stopPropagation(); onSelectStation?.(station.id); }} />}
    <mesh position={[station.xPositionM, station.lateralCenterM, station.verticalCenterM]} onClick={(event) => { event.stopPropagation(); onSelectStation?.(station.id); }}><sphereGeometry args={[selected ? 0.085 : 0.045, 12, 8]} /><meshBasicMaterial color={selected ? '#fff0b3' : '#8095aa'} depthTest={false} /></mesh>
  </group>; })}</>;
}

function TailStationOverlay({ design, airfoilLibrary, selectedHorizontalId, onSelectHorizontal, selectedVerticalId, onSelectVertical, showCrossSections }: { design: AircraftDesign; airfoilLibrary: AirfoilLibrary; selectedHorizontalId?: string; onSelectHorizontal?: (stationId: string) => void; selectedVerticalId?: string; onSelectVertical?: (stationId: string) => void; showCrossSections: boolean }) {
  const horizontal = useMemo(() => horizontalTailPhysicalStations(design.horizontalTail, airfoilLibrary), [airfoilLibrary, design.horizontalTail]);
  return <>{horizontal.map((station) => { const sourceId = station.id.replace(/-mirrored$/, ''); const selected = sourceId === selectedHorizontalId; const points = wingStationCrossSection(station, undefined, airfoilLibrary); return <group key={station.id}>{showCrossSections && <Line points={[...points, points[0]]} color={selected ? '#ffe08a' : '#e8a96b'} lineWidth={selected ? 2.2 : 1.1} depthTest={false} onClick={(event) => { event.stopPropagation(); onSelectHorizontal?.(sourceId); }} />}<mesh position={[station.leadingEdgeXM + 0.25 * station.chordM, station.spanPositionM, station.verticalPositionM]} onClick={(event) => { event.stopPropagation(); onSelectHorizontal?.(sourceId); }}><sphereGeometry args={[selected ? 0.075 : 0.045, 12, 8]} /><meshBasicMaterial color={selected ? '#fff0b3' : '#e8a96b'} depthTest={false} /></mesh></group>; })}
    {design.verticalTail.stations.map((station) => { const selected = station.id === selectedVerticalId; const points = verticalTailStationCrossSection(design.verticalTail, station.id, airfoilLibrary); return <group key={station.id}>{showCrossSections && <Line points={[...points, points[0]]} color={selected ? '#ffe08a' : '#9bd3a9'} lineWidth={selected ? 2.2 : 1.1} depthTest={false} onClick={(event) => { event.stopPropagation(); onSelectVertical?.(station.id); }} />}<mesh position={[station.leadingEdgeXM + 0.25 * station.chordM, design.verticalTail.lateralPositionM, design.verticalTail.baseVerticalPositionM + station.spanPositionM]} onClick={(event) => { event.stopPropagation(); onSelectVertical?.(station.id); }}><sphereGeometry args={[selected ? 0.075 : 0.045, 12, 8]} /><meshBasicMaterial color={selected ? '#fff0b3' : '#9bd3a9'} depthTest={false} /></mesh></group>; })}
  </>;
}

const controlColors = { aileron: '#55c7dd', flap: '#b27be8', elevator: '#eab45f', rudder: '#70d19a' } as const;
const analysisColors: Record<AnalysisSurfaceId, string> = { wing: '#55d5e8', 'horizontal-tail': '#f0b45f', 'vertical-tail': '#77d69b' };

function segmentGeometry(segments: readonly (readonly [AnalysisPoint3, AnalysisPoint3])[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(segments.flatMap(([from, to]) => [...from, ...to]), 3)); return geometry;
}

function AnalysisSurfaceOverlay({ panels, surfaceId, showNormals, showCollocationPoints, showBoundVortices, showEdges }: { panels: AerodynamicPanel[]; surfaceId: AnalysisSurfaceId; showNormals: boolean; showCollocationPoints: boolean; showBoundVortices: boolean; showEdges: boolean }) {
  const geometries = useMemo(() => {
    const edges = panels.flatMap((panel) => { const c = panel.corners; return [[c.leadingSpanStart, c.trailingSpanStart], [c.trailingSpanStart, c.trailingSpanEnd], [c.trailingSpanEnd, c.leadingSpanEnd], [c.leadingSpanEnd, c.leadingSpanStart]] as [AnalysisPoint3, AnalysisPoint3][]; });
    const normals = panels.map((panel) => [panel.centroidM, [panel.centroidM[0] + panel.unitNormal[0] * 0.18, panel.centroidM[1] + panel.unitNormal[1] * 0.18, panel.centroidM[2] + panel.unitNormal[2] * 0.18] as AnalysisPoint3] as const);
    const vortices = panels.map((panel) => [panel.boundVortexStartM, panel.boundVortexEndM] as const);
    const collocation = new THREE.BufferGeometry(); collocation.setAttribute('position', new THREE.Float32BufferAttribute(panels.flatMap((panel) => [...panel.collocationPointM]), 3));
    return { edges: segmentGeometry(edges), normals: segmentGeometry(normals), vortices: segmentGeometry(vortices), collocation };
  }, [panels]);
  useEffect(() => () => Object.values(geometries).forEach((geometry) => geometry.dispose()), [geometries]);
  const color = analysisColors[surfaceId];
  return <group>
    {showEdges && <lineSegments geometry={geometries.edges} renderOrder={8}><lineBasicMaterial color={color} transparent opacity={0.92} depthTest={false} /></lineSegments>}
    {showNormals && <lineSegments geometry={geometries.normals} renderOrder={9}><lineBasicMaterial color="#fff0a8" depthTest={false} /></lineSegments>}
    {showBoundVortices && <lineSegments geometry={geometries.vortices} renderOrder={10}><lineBasicMaterial color="#ec6fb5" depthTest={false} /></lineSegments>}
    {showCollocationPoints && <points geometry={geometries.collocation} renderOrder={11}><pointsMaterial color="#ffffff" size={0.045} sizeAttenuation depthTest={false} /></points>}
  </group>;
}

function AnalysisMeshOverlay({ mesh, showNormals, showCollocationPoints, showBoundVortices, showEdges }: { mesh: AerodynamicMesh; showNormals: boolean; showCollocationPoints: boolean; showBoundVortices: boolean; showEdges: boolean }) {
  return <>{mesh.surfaces.map((surface) => <AnalysisSurfaceOverlay key={surface.id} surfaceId={surface.id} panels={mesh.panels.filter((panel) => panel.parentSurfaceId === surface.id)} showNormals={showNormals} showCollocationPoints={showCollocationPoints} showBoundVortices={showBoundVortices} showEdges={showEdges} />)}</>;
}

function Aircraft({ design, airfoilLibrary, selectedStationId, onSelectStation, selectedFuselageStationId, onSelectFuselageStation, selectedHorizontalTailStationId, onSelectHorizontalTailStation, selectedVerticalTailStationId, onSelectVerticalTailStation, selectedControlSurfaceId, onSelectControlSurface, showStationMarkers, showDimensions, showCrossSections, showGeometryGuides, analysisMesh, showPanelNormals, showCollocationPoints, showBoundVortices, showAnalysisEdges, showAircraftGeometry }: { design: AircraftDesign; airfoilLibrary: AirfoilLibrary; selectedStationId?: string; onSelectStation?: (stationId: string) => void; selectedFuselageStationId?: string; onSelectFuselageStation?: (stationId: string) => void; selectedHorizontalTailStationId?: string; onSelectHorizontalTailStation?: (stationId: string) => void; selectedVerticalTailStationId?: string; onSelectVerticalTailStation?: (stationId: string) => void; selectedControlSurfaceId?: string; onSelectControlSurface?: (controlSurfaceId: string) => void; showStationMarkers: boolean; showDimensions: boolean; showCrossSections: boolean; showGeometryGuides: boolean; analysisMesh?: AerodynamicMesh; showPanelNormals: boolean; showCollocationPoints: boolean; showBoundVortices: boolean; showAnalysisEdges: boolean; showAircraftGeometry: boolean }) {
  const geometries = useMemo(() => ({ wing: wingMesh(design, airfoilLibrary), fuselage: fuselageGeometry(design), horizontalTail: horizontalTailMesh(design, airfoilLibrary), verticalTail: verticalTailMesh(design, airfoilLibrary) }), [airfoilLibrary, design]);
  const controls = useMemo(() => controlSurfaceMeshes(design, airfoilLibrary), [airfoilLibrary, design]);
  useEffect(() => () => Object.values(geometries).forEach((geometry) => geometry.dispose()), [geometries]);
  useEffect(() => () => controls.forEach((control) => control.geometry.dispose()), [controls]);
  return <>
    {showAircraftGeometry && <>
    <mesh geometry={geometries.wing}><meshPhysicalMaterial color="#d94f35" metalness={0.08} roughness={0.34} clearcoat={0.28} clearcoatRoughness={0.36} side={THREE.FrontSide} /></mesh>
    <mesh geometry={geometries.fuselage}><meshPhysicalMaterial color="#e8eef4" metalness={0.06} roughness={0.28} clearcoat={0.38} clearcoatRoughness={0.3} side={THREE.FrontSide} /></mesh>
    <mesh geometry={geometries.horizontalTail}><meshPhysicalMaterial color="#d94f35" metalness={0.08} roughness={0.34} clearcoat={0.28} clearcoatRoughness={0.36} side={THREE.FrontSide} /></mesh>
    <mesh geometry={geometries.verticalTail}><meshPhysicalMaterial color="#d94f35" metalness={0.08} roughness={0.34} clearcoat={0.28} clearcoatRoughness={0.36} side={THREE.FrontSide} /></mesh>
    {controls.map((control) => { const selected = control.controlSurfaceId === selectedControlSurfaceId; return <group key={control.instanceKey}>
      <mesh geometry={control.geometry} onClick={(event) => { event.stopPropagation(); onSelectControlSurface?.(control.controlSurfaceId); }}><meshStandardMaterial color={selected ? '#ffe08a' : controlColors[control.kind]} emissive={selected ? '#c9752f' : '#17242a'} emissiveIntensity={selected ? 0.8 : 0.25} roughness={0.35} side={THREE.DoubleSide} transparent opacity={0.9} polygonOffset polygonOffsetFactor={-2} /></mesh>
      <Line points={[control.hingeStart, control.hingeEnd]} color={selected ? '#fff2b6' : '#f4f7fa'} lineWidth={selected ? 2.5 : 1.4} depthTest={false} onClick={(event) => { event.stopPropagation(); onSelectControlSurface?.(control.controlSurfaceId); }} />
    </group>; })}
    {showStationMarkers && <WingStationOverlay design={design} airfoilLibrary={airfoilLibrary} selectedStationId={selectedStationId} onSelectStation={onSelectStation} showDimensions={showDimensions} showCrossSections={showCrossSections} showGeometryGuides={showGeometryGuides} />}
    {showStationMarkers && <FuselageStationOverlay design={design} selectedStationId={selectedFuselageStationId} onSelectStation={onSelectFuselageStation} showCrossSections={showCrossSections} />}
    {showStationMarkers && <TailStationOverlay design={design} airfoilLibrary={airfoilLibrary} selectedHorizontalId={selectedHorizontalTailStationId} onSelectHorizontal={onSelectHorizontalTailStation} selectedVerticalId={selectedVerticalTailStationId} onSelectVertical={onSelectVerticalTailStation} showCrossSections={showCrossSections} />}
    </>}
    {analysisMesh && <AnalysisMeshOverlay mesh={analysisMesh} showNormals={showPanelNormals} showCollocationPoints={showCollocationPoints} showBoundVortices={showBoundVortices} showEdges={showAnalysisEdges} />}
  </>;
}

function ViewController({ view, centerX, reset }: { view: StandardView; centerX: number; reset: number }) {
  const camera = useThree((state) => state.camera) as THREE.OrthographicCamera;
  const controls = useThree((state) => state.controls) as { target: THREE.Vector3; update: () => void } | null;
  useEffect(() => {
    const settings: Record<StandardView, { position: [number, number, number]; up: [number, number, number]; zoom: number }> = {
      isometric: { position: [centerX - 10, -12, 8], up: [0, 0, 1], zoom: 28 },
      top: { position: [centerX, 0, 20], up: [0, 1, 0], zoom: 22 },
      side: { position: [centerX, -20, 1], up: [0, 0, 1], zoom: 35 },
      front: { position: [-16, 0, 0.5], up: [0, 0, 1], zoom: 34 },
    };
    const selected = settings[view]; camera.position.set(...selected.position); camera.up.set(...selected.up); camera.zoom = selected.zoom; camera.lookAt(centerX, 0, 0); camera.updateProjectionMatrix();
    if (controls) { controls.target.set(centerX, 0, 0); controls.update(); }
  }, [camera, centerX, controls, view, reset]);
  return null;
}

export function Viewport({ designOverride, selectedStationId, onSelectStation, selectedFuselageStationId, onSelectFuselageStation, selectedHorizontalTailStationId, onSelectHorizontalTailStation, selectedVerticalTailStationId, onSelectVerticalTailStation, selectedControlSurfaceId, onSelectControlSurface, showStationMarkers = false, showDimensions = false, showCrossSections = false, showGeometryGuides = false, analysisMesh, showPanelNormals = false, showCollocationPoints = false, showBoundVortices = false, showAnalysisEdges = true, showAircraftGeometry = true, analysisOverlay }: { designOverride?: AircraftDesign; selectedStationId?: string; onSelectStation?: (stationId: string) => void; selectedFuselageStationId?: string; onSelectFuselageStation?: (stationId: string) => void; selectedHorizontalTailStationId?: string; onSelectHorizontalTailStation?: (stationId: string) => void; selectedVerticalTailStationId?: string; onSelectVerticalTailStation?: (stationId: string) => void; selectedControlSurfaceId?: string; onSelectControlSurface?: (controlSurfaceId: string) => void; showStationMarkers?: boolean; showDimensions?: boolean; showCrossSections?: boolean; showGeometryGuides?: boolean; analysisMesh?: AerodynamicMesh; showPanelNormals?: boolean; showCollocationPoints?: boolean; showBoundVortices?: boolean; showAnalysisEdges?: boolean; showAircraftGeometry?: boolean; analysisOverlay?: ReactNode } = {}) {
  const storedDesign = useDesignStore((state) => state.design);
  const airfoilLibrary = useDesignStore((state) => state.airfoilLibrary);
  const design = designOverride ?? storedDesign;
  const [view, setView] = useState<StandardView>('isometric'); const [reset, setReset] = useState(0); const [contextLost, setContextLost] = useState(false); const centerX = (design.fuselage.stations[0].xPositionM + design.fuselage.stations.at(-1)!.xPositionM) / 2;
  return <div className="viewport">
    {contextLost ? <div role="alert">WebGL context lost. <button onClick={() => setContextLost(false)}>Retry visualization</button></div> : <Canvas fallback={<div role="alert">WebGL unavailable; numerical results remain available.</div>} onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', (event) => { event.preventDefault(); setContextLost(true); }, { once: true })} resize={{ scroll: false, debounce: { scroll: 0, resize: 80 } }} gl={{ antialias: true }}>
      <OrthographicCamera makeDefault position={[centerX - 10, -12, 8]} up={[0, 0, 1]} zoom={28} near={0.1} far={100} />
      <ViewController view={view} centerX={centerX} reset={reset} />
      <color attach="background" args={['#0d121a']} /><hemisphereLight args={['#edf5ff', '#202833', 1.55]} /><directionalLight position={[-4, -6, 10]} intensity={2.35} /><directionalLight position={[8, 5, 3]} intensity={0.65} color="#b9d8f2" />
      <Aircraft design={design} airfoilLibrary={airfoilLibrary} selectedStationId={selectedStationId} onSelectStation={onSelectStation} selectedFuselageStationId={selectedFuselageStationId} onSelectFuselageStation={onSelectFuselageStation} selectedHorizontalTailStationId={selectedHorizontalTailStationId} onSelectHorizontalTailStation={onSelectHorizontalTailStation} selectedVerticalTailStationId={selectedVerticalTailStationId} onSelectVerticalTailStation={onSelectVerticalTailStation} selectedControlSurfaceId={selectedControlSurfaceId} onSelectControlSurface={onSelectControlSurface} showStationMarkers={showStationMarkers} showDimensions={showDimensions} showCrossSections={showCrossSections} showGeometryGuides={showGeometryGuides} analysisMesh={analysisMesh} showPanelNormals={showPanelNormals} showCollocationPoints={showCollocationPoints} showBoundVortices={showBoundVortices} showAnalysisEdges={showAnalysisEdges} showAircraftGeometry={showAircraftGeometry} />{analysisOverlay}<gridHelper args={[30, 30, '#405469', '#253343']} rotation={[Math.PI / 2, 0, 0]} position={[centerX, 0, -0.72]} /><axesHelper args={[1.2]} position={[0, 0, -0.7]} />
      <OrbitControls makeDefault target={[centerX, 0, 0]} enableDamping dampingFactor={0.08} screenSpacePanning />
    </Canvas>}
    <div className="view-toolbar" aria-label="Standard aircraft views">{(['isometric', 'top', 'side', 'front'] as StandardView[]).map((name) => <button key={name} className={view === name ? 'active' : ''} onClick={() => setView(name)}>{name}</button>)}<button onClick={() => setReset((value) => value + 1)}>reset camera</button></div>
    <div className="axis-note">x aft · y starboard · z up</div>
  </div>;
}
