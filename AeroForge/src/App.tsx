import { useState } from 'react';
import { Box, Calculator, CircleGauge, ClipboardList, Grid3X3, Layers3, Route, Settings2, SlidersHorizontal, TrendingUp, Wind, Wrench } from 'lucide-react';
import { Viewport } from './components/Viewport';
import { Inspector } from './components/Inspector';
import { AerodynamicsPanel } from './components/AerodynamicsPanel';
import { MultidisciplinaryPanel } from './components/MultidisciplinaryPanel';
import { MissionInspector } from './components/MissionInspector';
import { MissionWorkspace } from './components/MissionWorkspace';
import { ConstraintAnalysisWorkspace } from './components/ConstraintAnalysisWorkspace';
import { PreliminarySizingWorkspace } from './components/PreliminarySizingWorkspace';
import { WingGeometryWorkspace } from './components/WingGeometryWorkspace';
import { AnalysisMeshWorkspace } from './components/AnalysisMeshWorkspace';
import { AirfoilAnalysisWorkspace } from './components/AirfoilAnalysisWorkspace';
import { WorkspaceErrorBoundary } from './components/WorkspaceErrorBoundary';
import { VlmWorkspace } from './components/VlmWorkspace';
import { StructuralWorkspace } from './components/StructuralWorkspace';
import { ElectricPropulsionWorkspace } from './components/ElectricPropulsionWorkspace';
import { WORKSPACE_NAVIGATION_ORDER } from './appNavigation';
import './styles.css';

const moduleDefinitions = {
  mission: { id: 'mission', name: 'Mission', icon: Route }, sizing: { id: 'sizing', name: 'Sizing', icon: Calculator }, geometry: { id: 'geometry', name: 'Geometry', icon: Box }, airfoils: { id: 'airfoils', name: 'Airfoils', icon: Wind }, aerodynamics: { id: 'aerodynamics', name: 'Aerodynamics', icon: CircleGauge }, structural: { id: 'structural', name: 'Structures', icon: Wrench }, constraints: { id: 'constraints', name: 'Constraints', icon: TrendingUp }, mesh: { id: 'mesh', name: 'Analysis mesh', icon: Grid3X3 }, vlm: { id: 'vlm', name: 'VLM analysis', icon: Wind }, performance: { id: 'performance', name: 'Performance', icon: SlidersHorizontal }, overview: { id: 'overview', name: 'Overview', icon: Layers3 }, validation: { id: 'validation', name: 'Validation', icon: ClipboardList },
} as const;
const modules = [...WORKSPACE_NAVIGATION_ORDER.map((id) => moduleDefinitions[id]), moduleDefinitions.overview, moduleDefinitions.validation];

type ActiveModule = 'mission' | 'constraints' | 'sizing' | 'geometry' | 'airfoils' | 'mesh' | 'vlm' | 'structural' | 'aerodynamics' | 'performance';
const enabledModules = new Set<ActiveModule>(['mission', 'constraints', 'sizing', 'geometry', 'airfoils', 'mesh', 'vlm', 'structural', 'aerodynamics', 'performance']);

function moduleTitle(activeModule: ActiveModule) {
  return activeModule === 'mission' ? 'MISSION REQUIREMENTS & FEASIBILITY' : activeModule === 'constraints' ? 'AIRCRAFT CONSTRAINT ANALYSIS' : activeModule === 'sizing' ? 'ITERATIVE PRELIMINARY AIRCRAFT SIZING' : activeModule === 'geometry' ? 'GEOMETRY EDITOR' : activeModule === 'airfoils' ? 'AIRFOIL DATA LIBRARY' : activeModule === 'mesh' ? 'ANALYSIS-READY GEOMETRY' : activeModule === 'vlm' ? 'VORTEX LATTICE ANALYSIS' : activeModule === 'structural' ? 'INTERACTIVE STRUCTURAL ANALYSIS' : activeModule === 'aerodynamics' ? 'AERODYNAMIC ESTIMATES' : 'PRELIMINARY PERFORMANCE & ELECTRIC POWERTRAIN';
}

export function App() {
  const [activeModule, setActiveModule] = useState<ActiveModule>('mission');
  const [visitedVlm, setVisitedVlm] = useState(false);
  const [showProjectNotice, setShowProjectNotice] = useState(false);
  const title = moduleTitle(activeModule);
  const navigateToVlm = () => { setVisitedVlm(true); setActiveModule('vlm'); };

  const renderActiveWorkspace = () => {
    if (activeModule === 'mission') return <MissionWorkspace />;
    if (activeModule === 'constraints') return <ConstraintAnalysisWorkspace />;
    if (activeModule === 'sizing') return <PreliminarySizingWorkspace />;
    if (activeModule === 'geometry') return <WingGeometryWorkspace />;
    if (activeModule === 'airfoils') return <AirfoilAnalysisWorkspace />;
    if (activeModule === 'mesh') return <AnalysisMeshWorkspace />;
    if (activeModule === 'structural') return <StructuralWorkspace onNavigateToVlm={navigateToVlm} />;
    if (activeModule === 'vlm') return null;
    return <><Viewport />{activeModule === 'aerodynamics' ? <AerodynamicsPanel /> : <><MultidisciplinaryPanel />{activeModule === 'performance' ? <ElectricPropulsionWorkspace /> : null}</>}</>;
  };

  return <main className="app-shell">
    <header>
      <div className="brand"><div className="brand-mark">AF</div><div><b>AEROFORGE</b><span>Aircraft Engineering Studio</span></div></div>
      <div className="project"><span>PROJECT</span><strong>AeroForge demonstrator</strong><small>LOCAL · UNSAVED</small></div>
      <button className="icon-button" type="button" aria-label="Project controls" aria-expanded={showProjectNotice} onClick={() => setShowProjectNotice((visible) => !visible)}><Settings2 size={17} /></button>
      {showProjectNotice && <div className="project-notice" role="status">Local session only. Project persistence and file management are not enabled in this release.</div>}
    </header>
    <div className="workspace">
      <nav className="rail" aria-label="Aircraft design workspaces"><div className="rail-label">WORKSPACES</div>{modules.map(({ id, name, icon: Icon }) => { const enabled = enabledModules.has(id as ActiveModule); return <button disabled={!enabled} onClick={() => { if (enabled) { if (id === 'vlm') setVisitedVlm(true); setActiveModule(id as ActiveModule); } }} aria-current={activeModule === id ? 'page' : undefined} className={activeModule === id ? 'rail-item active' : 'rail-item'} key={id}><Icon size={18} /><span>{name}</span>{!enabled && <small>SOON</small>}</button>; })}<div className="rail-foot">M8.8<br /><span>RELIABILITY AUDIT</span></div></nav>
      <section className="center">
        <div className="subbar"><span><span className="dot" /> {title}</span><span className="units">INTERNAL: SI · DISPLAY: SELECTABLE</span></div>
        {activeModule === 'vlm' ? null : <WorkspaceErrorBoundary workspaceName={title}>{renderActiveWorkspace()}</WorkspaceErrorBoundary>}
        {visitedVlm && <div style={{ display: activeModule === 'vlm' ? 'flex' : 'none', flex: 1, minHeight: 0 }}><WorkspaceErrorBoundary workspaceName="VLM Analysis"><VlmWorkspace active={activeModule === 'vlm'} /></WorkspaceErrorBoundary></div>}
      </section>
      {activeModule === 'mission' || activeModule === 'constraints' ? <MissionInspector /> : activeModule !== 'sizing' && activeModule !== 'geometry' && activeModule !== 'airfoils' && activeModule !== 'mesh' && activeModule !== 'vlm' && activeModule !== 'structural' ? <Inspector module={activeModule} /> : null}
    </div>
  </main>;
}
