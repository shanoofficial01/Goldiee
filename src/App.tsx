import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { WorkspaceProvider, useWorkspace } from './state/WorkspaceContext';
import { HubPage } from './pages/HubPage';
import { GuidePage } from './pages/GuidePage';
import { CsvTablesPage } from './pages/data/CsvTablesPage';
import { SqlWorkbenchPage } from './pages/data/SqlWorkbenchPage';
import { MdmEntitiesPage } from './pages/mdm/MdmEntitiesPage';
import { MdmSourcesPage } from './pages/mdm/MdmSourcesPage';
import { MdmSurvivorshipPage } from './pages/mdm/MdmSurvivorshipPage';
import { MdmMatchMergePage } from './pages/mdm/MdmMatchMergePage';
import { MdmGoldenRecordsPage } from './pages/mdm/MdmGoldenRecordsPage';
import { MdmPageBuilderPage } from './pages/mdm/MdmPageBuilderPage';
import { MdmStewardshipPage } from './pages/mdm/MdmStewardshipPage';
import { CdgcExplorerPage } from './pages/cdgc/CdgcExplorerPage';
import { CdgcGlossaryPage } from './pages/cdgc/CdgcGlossaryPage';
import { CdgcClassificationsPage } from './pages/cdgc/CdgcClassificationsPage';
import { CdgcLineagePage } from './pages/cdgc/CdgcLineagePage';
import { CdgcScorecardsPage } from './pages/cdgc/CdgcScorecardsPage';
import { CdgcStakeholdersPage } from './pages/cdgc/CdgcStakeholdersPage';
import { CdgcWorkflowsPage } from './pages/cdgc/CdgcWorkflowsPage';
import { CdiConnectionsPage } from './pages/cdi/CdiConnectionsPage';
import { CdiMappingsPage } from './pages/cdi/CdiMappingsPage';
import { CdiTaskflowsPage } from './pages/cdi/CdiTaskflowsPage';
import { CdiSchedulesPage } from './pages/cdi/CdiSchedulesPage';
import { CdqRulesPage } from './pages/cdq/CdqRulesPage';
import { CdqProfilingPage } from './pages/cdq/CdqProfilingPage';
import { CdqRuleSetsPage } from './pages/cdq/CdqRuleSetsPage';
import { CdqExceptionsPage } from './pages/cdq/CdqExceptionsPage';

function AppRoutes() {
  const { ready, loadError } = useWorkspace();

  if (loadError) {
    return (
      <div style={{ padding: 40, maxWidth: 640, margin: '40px auto' }}>
        <div className="panel">
          <div className="panel-header"><span className="panel-title">Failed to initialize workspace</span></div>
          <div className="panel-body stack-sm">
            <div className="banner banner-error mono">{loadError}</div>
            <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} onClick={() => window.location.reload()}>
              Reload Application
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 10 }}>
        <svg width="40" height="40" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#52318e" />
          <path d="M16 5L26 10.75V21.25L16 27L6 21.25V10.75L16 5Z" fill="#ccec1c" fillOpacity="0.28" stroke="#ccec1c" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M16 9.5L22 13V19L16 22.5L10 19V13L16 9.5Z" fill="#ffffd4" />
          <circle cx="16" cy="16" r="2.2" fill="#2d1754" />
        </svg>
        <div className="fw-600" style={{ fontSize: 14 }}>Initializing Goldiee Workspace…</div>
        <div className="text-xs muted">Loading projects, relational tables, and cross-module catalog</div>
      </div>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<HubPage />} />
        <Route path="/guide" element={<GuidePage />} />
        <Route path="/data/tables" element={<CsvTablesPage />} />
        <Route path="/data/sql" element={<SqlWorkbenchPage />} />

        <Route path="/mdm" element={<Navigate to="/mdm/golden" replace />} />
        <Route path="/mdm/entities" element={<MdmEntitiesPage />} />
        <Route path="/mdm/sources" element={<MdmSourcesPage />} />
        <Route path="/mdm/survivorship" element={<MdmSurvivorshipPage />} />
        <Route path="/mdm/match-merge" element={<MdmMatchMergePage />} />
        <Route path="/mdm/golden" element={<MdmGoldenRecordsPage />} />
        <Route path="/mdm/page-builder" element={<MdmPageBuilderPage />} />
        <Route path="/mdm/stewardship" element={<MdmStewardshipPage />} />

        <Route path="/cdgc" element={<Navigate to="/cdgc/explorer" replace />} />
        <Route path="/cdgc/explorer" element={<CdgcExplorerPage />} />
        <Route path="/cdgc/glossary" element={<CdgcGlossaryPage />} />
        <Route path="/cdgc/classifications" element={<CdgcClassificationsPage />} />
        <Route path="/cdgc/lineage" element={<CdgcLineagePage />} />
        <Route path="/cdgc/scorecards" element={<CdgcScorecardsPage />} />
        <Route path="/cdgc/stakeholders" element={<CdgcStakeholdersPage />} />
        <Route path="/cdgc/workflows" element={<CdgcWorkflowsPage />} />

        <Route path="/cdi" element={<Navigate to="/cdi/mappings" replace />} />
        <Route path="/cdi/connections" element={<CdiConnectionsPage />} />
        <Route path="/cdi/mappings" element={<CdiMappingsPage />} />
        <Route path="/cdi/taskflows" element={<CdiTaskflowsPage />} />
        <Route path="/cdi/schedules" element={<CdiSchedulesPage />} />

        <Route path="/cdq" element={<Navigate to="/cdq/rules" replace />} />
        <Route path="/cdq/rules" element={<CdqRulesPage />} />
        <Route path="/cdq/profiling" element={<CdqProfilingPage />} />
        <Route path="/cdq/rulesets" element={<CdqRuleSetsPage />} />
        <Route path="/cdq/exceptions" element={<CdqExceptionsPage />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export function App() {
  const routerBasename = import.meta.env.BASE_URL === '/' ? '/' : import.meta.env.BASE_URL.replace(/\/$/, '');
  return (
    <BrowserRouter basename={routerBasename}>
      <WorkspaceProvider>
        <AppRoutes />
      </WorkspaceProvider>
    </BrowserRouter>
  );
}

export default App;
