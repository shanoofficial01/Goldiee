import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileBarChart2,
  FolderKanban,
  GitBranch,
  GitMerge,
  Grid3x3,
  Home,
  Layers,
  LayoutTemplate,
  Link2,
  Network,
  PlugZap,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Tags,
  TerminalSquare,
  Users,
  Workflow,
  Archive,
} from 'lucide-react';
import { useWorkspace } from '../state/WorkspaceContext';
import type { ModuleId } from '../types/goldiee';
import { GlobalSearchModal } from './GlobalSearchModal';
import { LauncherModal } from './LauncherModal';
import { SnapshotModal } from './SnapshotModal';
import { ToastContainer } from './ToastContainer';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ size?: number }>;
  badge?: string | number;
  alert?: boolean;
}

function detectModule(pathname: string): ModuleId {
  if (pathname.startsWith('/mdm')) return 'mdm';
  if (pathname.startsWith('/cdgc')) return 'cdgc';
  if (pathname.startsWith('/cdi')) return 'cdi';
  if (pathname.startsWith('/cdq')) return 'cdq';
  if (pathname.startsWith('/data')) return 'data';
  return 'hub';
}

const MODULE_META: Record<ModuleId, { label: string; short: string; color: string }> = {
  hub: { label: 'Goldiee Hub', short: 'HUB', color: '#d97706' },
  data: { label: 'CSV & SQL Data Hub', short: 'DATA', color: '#475569' },
  mdm: { label: 'Master Data Management', short: 'MDM', color: '#1d4ed8' },
  cdgc: { label: 'Governance & Catalog', short: 'CDGC', color: '#0f766e' },
  cdi: { label: 'Data Integration', short: 'CDI', color: '#c2410c' },
  cdq: { label: 'Data Quality', short: 'CDQ', color: '#be123c' },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    workspace,
    projects,
    savingState,
    switchProject,
    setLauncherOpen,
    setSearchOpen,
    setSnapshotModalOpen,
  } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [projMenuOpen, setProjMenuOpen] = useState(false);
  const projMenuRef = useRef<HTMLDivElement | null>(null);

  const activeModule = detectModule(location.pathname);
  const meta = MODULE_META[activeModule];

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (projMenuRef.current && !projMenuRef.current.contains(e.target as Node)) {
        setProjMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  if (!workspace) return null;

  const falseMergeCount = workspace.mdm.goldenRecords.filter((g) => g.status === 'false_merge_alert').length;
  const openTasks = workspace.mdm.stewardshipTasks.filter((t) => t.status === 'open' || t.status === 'in_review').length;
  const pendingCands = workspace.mdm.matchCandidates.filter((c) => c.status === 'pending').length;
  const openExceptions = workspace.cdq.exceptions.filter((e) => e.status === 'open').length;
  const openCrs = workspace.cdgc.changeRequests.filter((c) => c.status === 'in_review' || c.status === 'draft').length;

  const navByModule: Record<ModuleId, { section: string; items: NavItem[] }[]> = {
    hub: [
      {
        section: 'Workspace',
        items: [
          { label: 'Launcher Hub', to: '/', icon: Home },
          { label: 'CSV Tables', to: '/data/tables', icon: Table2, badge: Object.keys(workspace.tables).length },
          { label: 'SQL Workbench', to: '/data/sql', icon: TerminalSquare },
        ],
      },
      {
        section: 'Services',
        items: [
          { label: 'MDM · Master Data', to: '/mdm/golden', icon: Layers, badge: falseMergeCount || undefined, alert: falseMergeCount > 0 },
          { label: 'CDGC · Governance', to: '/cdgc/explorer', icon: BookOpen, badge: workspace.cdgc.assets.length },
          { label: 'CDI · Integration', to: '/cdi/mappings', icon: Workflow, badge: workspace.cdi.mappings.length },
          { label: 'CDQ · Quality', to: '/cdq/rules', icon: ShieldCheck, badge: openExceptions || undefined, alert: openExceptions > 0 },
        ],
      },
    ],
    data: [
      {
        section: 'CSV-as-Database',
        items: [
          { label: 'Tables & Imports', to: '/data/tables', icon: Table2, badge: Object.keys(workspace.tables).length },
          { label: 'SQL Workbench', to: '/data/sql', icon: TerminalSquare },
        ],
      },
      {
        section: 'Downstream Modules',
        items: [
          { label: 'CDQ Profiling', to: '/cdq/profiling', icon: Activity },
          { label: 'CDI Mapping Designer', to: '/cdi/mappings', icon: Workflow },
          { label: 'CDGC Catalog Explorer', to: '/cdgc/explorer', icon: BookOpen },
          { label: 'MDM Golden Records', to: '/mdm/golden', icon: Layers },
        ],
      },
    ],
    mdm: [
      {
        section: 'Master Data',
        items: [
          { label: 'Golden Records & Unmerge', to: '/mdm/golden', icon: Layers, badge: falseMergeCount > 0 ? `${falseMergeCount}!` : workspace.mdm.goldenRecords.length, alert: falseMergeCount > 0 },
          { label: 'Match & Merge Engine', to: '/mdm/match-merge', icon: GitMerge, badge: pendingCands || undefined },
          { label: 'Stewardship Queue', to: '/mdm/stewardship', icon: ClipboardCheck, badge: openTasks || undefined, alert: openTasks > 0 },
        ],
      },
      {
        section: 'Modeling & Policies',
        items: [
          { label: 'Model & Entity Builder', to: '/mdm/entities', icon: Database },
          { label: 'Sources & Crosswalks', to: '/mdm/sources', icon: Link2, badge: workspace.mdm.sourceSystems.length },
          { label: 'Ranking & Survivorship', to: '/mdm/survivorship', icon: Scale },
          { label: 'Page / UI Builder', to: '/mdm/page-builder', icon: LayoutTemplate },
        ],
      },
    ],
    cdgc: [
      {
        section: 'Catalog & Discovery',
        items: [
          { label: 'Asset Explorer', to: '/cdgc/explorer', icon: BookOpen, badge: workspace.cdgc.assets.length },
          { label: 'Business Glossary', to: '/cdgc/glossary', icon: FolderKanban, badge: workspace.cdgc.glossaryTerms.length },
          { label: 'Data Lineage Graph', to: '/cdgc/lineage', icon: Network },
        ],
      },
      {
        section: 'Governance & Trust',
        items: [
          { label: 'CDEs & Classifications', to: '/cdgc/classifications', icon: Tags },
          { label: 'Quality Scorecards', to: '/cdgc/scorecards', icon: FileBarChart2, badge: workspace.cdgc.scorecards.length },
          { label: 'Stakeholders & Owners', to: '/cdgc/stakeholders', icon: Users },
          { label: 'Change Workflows', to: '/cdgc/workflows', icon: GitBranch, badge: openCrs || undefined },
        ],
      },
    ],
    cdi: [
      {
        section: 'Data Integration',
        items: [
          { label: 'Mapping Designer', to: '/cdi/mappings', icon: Workflow, badge: workspace.cdi.mappings.length },
          { label: 'Taskflows & Logs', to: '/cdi/taskflows', icon: Activity, badge: workspace.cdi.taskflows.length },
          { label: 'Connections & Sources', to: '/cdi/connections', icon: PlugZap },
          { label: 'Parameters & Schedules', to: '/cdi/schedules', icon: CalendarClock },
        ],
      },
    ],
    cdq: [
      {
        section: 'Data Quality',
        items: [
          { label: 'Rule Specifications', to: '/cdq/rules', icon: ShieldCheck, badge: workspace.cdq.rules.length },
          { label: 'Profiling & Anomalies', to: '/cdq/profiling', icon: Activity },
          { label: 'Rule Sets & Mapplets', to: '/cdq/rulesets', icon: Layers, badge: workspace.cdq.ruleSets.length },
          { label: 'Exceptions & Trust', to: '/cdq/exceptions', icon: ShieldAlert, badge: openExceptions || undefined, alert: openExceptions > 0 },
        ],
      },
    ],
  };

  const sections = navByModule[activeModule];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="topbar-icon-btn"
            onClick={() => setLauncherOpen(true)}
            title="Open Goldiee Service Launcher"
            aria-label="Open service launcher"
          >
            <Grid3x3 size={17} />
          </button>

          <Link to="/" className="brand-mark">
            <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <rect width="32" height="32" rx="6" fill="#232b3d" />
              <path d="M16 5L26 10.75V21.25L16 27L6 21.25V10.75L16 5Z" fill="#d97706" fillOpacity="0.22" stroke="#f59e0b" strokeWidth="2.2" strokeLinejoin="round" />
              <path d="M16 9.5L22 13V19L16 22.5L10 19V13L16 9.5Z" fill="#f59e0b" />
              <circle cx="16" cy="16" r="2.2" fill="#161b26" />
            </svg>
            <span>Goldiee</span>
          </Link>

          <div className="topbar-divider" />

          <div className="module-crumb">
            <span className="module-dot" style={{ background: meta.color }} />
            <span>{meta.short}</span>
          </div>

          <div className="project-switcher" ref={projMenuRef}>
            <button
              type="button"
              className="project-switcher-btn"
              onClick={() => setProjMenuOpen((o) => !o)}
              aria-label="Switch workspace project"
            >
              <span className="proj-code">{workspace.meta.code}</span>
              <span className="proj-name">{workspace.meta.name}</span>
              <ChevronDown size={13} opacity={0.75} />
            </button>
            {projMenuOpen && (
              <div className="project-dropdown">
                <div className="project-dropdown-header">Switch Shared Project</div>
                {projects.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    className={`project-dropdown-item${p.id === workspace.meta.id ? ' active' : ''}`}
                    onClick={async () => {
                      setProjMenuOpen(false);
                      if (p.id !== workspace.meta.id) {
                        await switchProject(p.id);
                      }
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="fw-600" style={{ fontSize: 12 }}>{p.name}</div>
                      <div className="text-xs muted">{p.domain}</div>
                    </div>
                    <span className="badge badge-neutral mono">{p.code}</span>
                  </button>
                ))}
                <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: 4, paddingTop: 4 }}>
                  <button
                    type="button"
                    className="project-dropdown-item"
                    onClick={() => {
                      setProjMenuOpen(false);
                      setLauncherOpen(true);
                    }}
                  >
                    <span className="fw-600" style={{ fontSize: 12, color: 'var(--accent-mdm)' }}>+ Manage / Create Projects</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="topbar-right">
          {falseMergeCount > 0 && (
            <button
              type="button"
              className="topbar-icon-btn"
              style={{ background: 'rgba(220, 38, 38, 0.2)', borderColor: 'rgba(248, 113, 113, 0.35)', color: '#fecaca' }}
              onClick={() => navigate('/mdm/golden?id=GLD-SUP-1001')}
              title="Suspected false merge waiting for recovery"
            >
              <AlertTriangle size={13} />
              <span>{falseMergeCount} False Merge</span>
            </button>
          )}

          <button type="button" className="search-trigger" onClick={() => setSearchOpen(true)}>
            <span className="flex-row" style={{ gap: 6 }}>
              <Search size={13} />
              <span className="label-text">Search workspace…</span>
            </span>
            <span className="kbd-hint">⌘K</span>
          </button>

          <button
            type="button"
            className="topbar-icon-btn"
            onClick={() => navigate('/data/sql')}
            title="Open CSV & SQL Workbench"
          >
            <Table2 size={15} />
            <span>Tables</span>
          </button>

          <button
            type="button"
            className="topbar-icon-btn"
            onClick={() => setSnapshotModalOpen(true)}
            title="Export or Import Project Snapshot"
          >
            <Archive size={15} />
            <span>Snapshots</span>
          </button>

          <div className="persist-pill" title="Changes automatically persisted locally">
            <span className={`persist-dot ${savingState}`} />
            <span>{savingState === 'saving' ? 'Saving' : savingState === 'error' ? 'Error' : 'Saved'}</span>
          </div>
        </div>
      </header>

      <div className="app-body">
        <aside className={`left-rail${collapsed ? ' collapsed' : ''}`}>
          <div className="rail-scroll">
            {sections.map((sec) => (
              <div key={sec.section}>
                <div className="rail-section-label">{sec.section}</div>
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      className={({ isActive }) => `rail-link${isActive ? ' active' : ''}`}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon size={15} />
                      <span className="rail-label">{item.label}</span>
                      {item.badge !== undefined && (
                        <span className={`rail-badge${item.alert ? ' alert' : ''}`}>{item.badge}</span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </div>

          <div className="rail-footer">
            <div className="rail-module-grid">
              {[
                { id: 'mdm', label: 'MDM', to: '/mdm/golden', color: '#1d4ed8' },
                { id: 'cdgc', label: 'CDGC', to: '/cdgc/explorer', color: '#0f766e' },
                { id: 'cdi', label: 'CDI', to: '/cdi/mappings', color: '#c2410c' },
                { id: 'cdq', label: 'CDQ', to: '/cdq/rules', color: '#be123c' },
              ].map((m) => (
                <Link
                  key={m.id}
                  to={m.to}
                  className={`rail-mod-btn${activeModule === m.id ? ' active' : ''}`}
                  title={`Switch to ${m.label}`}
                >
                  <span style={{ width: 6, height: 6, borderRadius: 2, background: m.color }} />
                  <span>{m.label}</span>
                </Link>
              ))}
            </div>
            <button
              type="button"
              className="rail-collapse-btn"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
              {!collapsed && <span>Collapse rail</span>}
            </button>
          </div>
        </aside>

        <main className="app-main">{children}</main>
      </div>

      <LauncherModal />
      <GlobalSearchModal />
      <SnapshotModal />
      <ToastContainer />
    </div>
  );
}
