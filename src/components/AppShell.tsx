import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  Archive,
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Compass,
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
  Sparkles,
  Table2,
  Tags,
  TerminalSquare,
  Users,
  Workflow,
} from 'lucide-react';
import { useWorkspace } from '../state/WorkspaceContext';
import { computePlaygroundQuests } from '../engine/quests';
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
  if (pathname.startsWith('/guide')) return 'guide';
  if (pathname.startsWith('/mdm')) return 'mdm';
  if (pathname.startsWith('/cdgc')) return 'cdgc';
  if (pathname.startsWith('/cdi')) return 'cdi';
  if (pathname.startsWith('/cdq')) return 'cdq';
  if (pathname.startsWith('/data')) return 'data';
  return 'hub';
}

const MODULE_META: Record<ModuleId, { label: string; short: string; color: string; soft: string; ink: string }> = {
  hub: { label: 'Playground Hub', short: 'Hub', color: '#6440a2', soft: '#e9fa82', ink: '#2d1754' },
  guide: { label: 'Practice Guide', short: 'Guide', color: '#6440a2', soft: '#ffffd4', ink: '#2d1754' },
  data: { label: 'CSV & SQL Lab', short: 'Data', color: '#4c359b', soft: '#ece8fc', ink: '#38237a' },
  mdm: { label: 'MDM Studio', short: 'MDM', color: '#6440a2', soft: '#efe6fa', ink: '#482780' },
  cdgc: { label: 'CDGC Catalog', short: 'CDGC', color: '#4d7c0f', soft: '#eefbc2', ink: '#2d1754' },
  cdi: { label: 'CDI Pipelines', short: 'CDI', color: '#8e4ec6', soft: '#f4e9fc', ink: '#5e288f' },
  cdq: { label: 'CDQ Quality', short: 'CDQ', color: '#c0267a', soft: '#fce6f2', ink: '#8e1858' },
};

const STUDIO_TABS: { id: ModuleId; label: string; to: string; color: string }[] = [
  { id: 'hub', label: 'Hub', to: '/', color: '#ccec1c' },
  { id: 'guide', label: 'Guide', to: '/guide', color: '#ffffd4' },
  { id: 'data', label: 'Data', to: '/data/tables', color: '#c4b5fd' },
  { id: 'mdm', label: 'MDM', to: '/mdm/entities', color: '#d8b4fe' },
  { id: 'cdgc', label: 'CDGC', to: '/cdgc/explorer', color: '#bef264' },
  { id: 'cdi', label: 'CDI', to: '/cdi/mappings', color: '#e879f9' },
  { id: 'cdq', label: 'CDQ', to: '/cdq/rules', color: '#f472b6' },
];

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
  const [collapsed, setCollapsed] = useState(false);
  const [projMenuOpen, setProjMenuOpen] = useState(false);
  const projMenuRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const activeModule = detectModule(location.pathname);
  const meta = MODULE_META[activeModule];

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const quests = useMemo(() => (workspace ? computePlaygroundQuests(workspace) : []), [workspace]);
  const completedQuests = quests.filter((q) => q.done).length;
  const questPct = quests.length ? Math.round((completedQuests / quests.length) * 100) : 0;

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
        section: 'Start Here',
        items: [
          { label: 'Playground Hub', to: '/', icon: Home },
          { label: 'Guide & Manual', to: '/guide', icon: Compass, badge: `${completedQuests}/${quests.length}` },
        ],
      },
      {
        section: 'Data Engine',
        items: [
          { label: 'CSV Tables', to: '/data/tables', icon: Table2, badge: Object.keys(workspace.tables).length },
          { label: 'SQL Workbench', to: '/data/sql', icon: TerminalSquare },
        ],
      },
      {
        section: 'Studios',
        items: [
          { label: 'MDM · Master Data', to: '/mdm/entities', icon: Layers, badge: workspace.mdm.goldenRecords.length || undefined },
          { label: 'CDGC · Governance', to: '/cdgc/explorer', icon: BookOpen, badge: workspace.cdgc.assets.length || undefined },
          { label: 'CDI · Pipelines', to: '/cdi/mappings', icon: Workflow, badge: workspace.cdi.mappings.length || undefined },
          { label: 'CDQ · Quality', to: '/cdq/rules', icon: ShieldCheck, badge: openExceptions || undefined, alert: openExceptions > 0 },
        ],
      },
    ],
    guide: [
      {
        section: 'User Manual',
        items: [
          { label: 'Interactive Guide', to: '/guide', icon: Compass, badge: `${completedQuests}/${quests.length}` },
          { label: 'Playground Hub', to: '/', icon: Home },
        ],
      },
      {
        section: 'Practice Studios',
        items: [
          { label: '1. CSV Tables', to: '/data/tables', icon: Table2 },
          { label: '2. CDQ Rules', to: '/cdq/rules', icon: ShieldCheck },
          { label: '3. CDI Designer', to: '/cdi/mappings', icon: Workflow },
          { label: '4. MDM Entities', to: '/mdm/entities', icon: Layers },
          { label: '5. CDGC Lineage', to: '/cdgc/lineage', icon: Network },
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
        section: 'Next Steps',
        items: [
          { label: 'CDQ Profiling', to: '/cdq/profiling', icon: Activity },
          { label: 'CDI Pipelines', to: '/cdi/mappings', icon: Workflow },
          { label: 'MDM Sources', to: '/mdm/sources', icon: Link2 },
          { label: 'Practice Guide', to: '/guide', icon: Compass },
        ],
      },
    ],
    mdm: [
      {
        section: 'Build Model',
        items: [
          { label: 'Model & Entities', to: '/mdm/entities', icon: Database, badge: workspace.mdm.entities.length || undefined },
          { label: 'Sources & Ingest', to: '/mdm/sources', icon: Link2, badge: workspace.mdm.sourceSystems.length || undefined },
          { label: 'Ranking & Trust', to: '/mdm/survivorship', icon: Scale },
          { label: 'Page Builder', to: '/mdm/page-builder', icon: LayoutTemplate },
        ],
      },
      {
        section: 'Master & Recover',
        items: [
          { label: 'Golden & Unmerge', to: '/mdm/golden', icon: Layers, badge: falseMergeCount > 0 ? `${falseMergeCount}!` : workspace.mdm.goldenRecords.length || undefined, alert: falseMergeCount > 0 },
          { label: 'Match & Merge', to: '/mdm/match-merge', icon: GitMerge, badge: pendingCands || undefined },
          { label: 'Stewardship Log', to: '/mdm/stewardship', icon: ClipboardCheck, badge: openTasks || undefined, alert: openTasks > 0 },
        ],
      },
    ],
    cdgc: [
      {
        section: 'Discover',
        items: [
          { label: 'Asset Explorer', to: '/cdgc/explorer', icon: BookOpen, badge: workspace.cdgc.assets.length || undefined },
          { label: 'Business Glossary', to: '/cdgc/glossary', icon: FolderKanban, badge: workspace.cdgc.glossaryTerms.length || undefined },
          { label: 'Lineage Graph', to: '/cdgc/lineage', icon: Network },
        ],
      },
      {
        section: 'Govern',
        items: [
          { label: 'CDEs & Tags', to: '/cdgc/classifications', icon: Tags },
          { label: 'Scorecards', to: '/cdgc/scorecards', icon: FileBarChart2, badge: workspace.cdgc.scorecards.length || undefined },
          { label: 'Stakeholders', to: '/cdgc/stakeholders', icon: Users },
          { label: 'Change Workflows', to: '/cdgc/workflows', icon: GitBranch, badge: openCrs || undefined },
        ],
      },
    ],
    cdi: [
      {
        section: 'Integration Studio',
        items: [
          { label: 'Mapping Designer', to: '/cdi/mappings', icon: Workflow, badge: workspace.cdi.mappings.length || undefined },
          { label: 'Taskflows & Logs', to: '/cdi/taskflows', icon: Activity, badge: workspace.cdi.taskflows.length || undefined },
          { label: 'Connections', to: '/cdi/connections', icon: PlugZap },
          { label: 'Params & Schedules', to: '/cdi/schedules', icon: CalendarClock },
        ],
      },
    ],
    cdq: [
      {
        section: 'Quality Lab',
        items: [
          { label: 'Rule Specs', to: '/cdq/rules', icon: ShieldCheck, badge: workspace.cdq.rules.length || undefined },
          { label: 'Profiling', to: '/cdq/profiling', icon: Activity },
          { label: 'Rule Sets', to: '/cdq/rulesets', icon: Layers, badge: workspace.cdq.ruleSets.length || undefined },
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
            title="Open Goldiee Studio Launcher"
            aria-label="Open service launcher"
          >
            <Grid3x3 size={17} />
          </button>

          <Link to="/" className="brand-mark">
            <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <rect width="32" height="32" rx="8" fill="#3b1e6e" />
              <path d="M16 5L26 10.75V21.25L16 27L6 21.25V10.75L16 5Z" fill="#ccec1c" fillOpacity="0.28" stroke="#ccec1c" strokeWidth="2.2" strokeLinejoin="round" />
              <path d="M16 9.5L22 13V19L16 22.5L10 19V13L16 9.5Z" fill="#ffffd4" />
              <circle cx="16" cy="16" r="2.2" fill="#2d1754" />
            </svg>
            <span>Goldiee</span>
          </Link>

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
                <div className="project-dropdown-header">Switch Workspace</div>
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
                    <span className="badge badge-amber mono">{p.code}</span>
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
                    <span className="fw-600" style={{ fontSize: 12, color: 'var(--accent-gold)' }}>+ Create Blank Project</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <nav className="topbar-center" aria-label="Quick module navigation">
          {STUDIO_TABS.map((t) => (
            <Link
              key={t.id}
              to={t.to}
              className={`studio-tab${activeModule === t.id ? ' active' : ''}`}
            >
              <span className="studio-tab-dot" style={{ background: t.color }} />
              <span>{t.label}</span>
            </Link>
          ))}
        </nav>

        <div className="topbar-right">
          <button type="button" className="search-trigger" onClick={() => setSearchOpen(true)} title="Search workspace (Ctrl/⌘ + K)">
            <span className="flex-row" style={{ gap: 5 }}>
              <Search size={13} />
              <span className="label-text">Search</span>
            </span>
            <span className="kbd-hint">⌘K</span>
          </button>

          <button
            type="button"
            className="topbar-icon-btn"
            onClick={() => setSnapshotModalOpen(true)}
            title="Snapshots, Export, or Reset"
          >
            <Archive size={15} />
          </button>

          <div className="persist-pill" title="Auto-saved locally">
            <span className={`persist-dot ${savingState}`} />
            <span>{savingState === 'saving' ? 'Saving' : savingState === 'error' ? 'Error' : 'Saved'}</span>
          </div>
        </div>
      </header>

      <div className="app-body">
        <aside className={`left-rail${collapsed ? ' collapsed' : ''}`}>
          <div>
            <div className="rail-module-banner" style={{ background: meta.soft, color: meta.ink }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: meta.color, flexShrink: 0 }} />
              <span className="rail-module-banner-text">{meta.label}</span>
            </div>
          </div>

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
            <Link to="/guide" className="rail-quest-box">
              <div className="flex-between" style={{ fontSize: 11.5, fontWeight: 700 }}>
                <span className="flex-row" style={{ gap: 5 }}>
                  <Sparkles size={13} color="#ccec1c" /> Practice Quests
                </span>
                <span className="mono">{completedQuests}/{quests.length}</span>
              </div>
              <div className="meter-bar" style={{ background: 'rgba(255, 255, 212, 0.22)' }}>
                <div className="meter-fill" style={{ width: `${questPct}%`, background: '#ccec1c' }} />
              </div>
              <div style={{ fontSize: 10.5, color: '#e9fa82' }}>
                {completedQuests === quests.length ? 'All quests mastered!' : 'Open User Manual →'}
              </div>
            </Link>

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

        <main className="app-main" ref={mainRef}>{children}</main>
      </div>

      <LauncherModal />
      <GlobalSearchModal />
      <SnapshotModal />
      <ToastContainer />
    </div>
  );
}
