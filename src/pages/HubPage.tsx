import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Database,
  Layers,
  Plus,
  Rocket,
  ShieldCheck,
  Sparkles,
  Table2,
  Workflow,
} from 'lucide-react';
import { useWorkspace } from '../state/WorkspaceContext';
import { computePlaygroundQuests } from '../engine/quests';
import { formatShortTime } from '../engine/utils';
import { StatusBadge } from '../components/ui';

export function HubPage() {
  const { workspace, projects, switchProject, setLauncherOpen } = useWorkspace();
  const navigate = useNavigate();

  const quests = useMemo(() => (workspace ? computePlaygroundQuests(workspace) : []), [workspace]);
  const doneCount = quests.filter((q) => q.done).length;
  const pct = quests.length ? Math.round((doneCount / quests.length) * 100) : 0;

  if (!workspace) return null;

  const tablesList = Object.values(workspace.tables);
  const openExceptions = workspace.cdq.exceptions.filter((e) => e.status === 'open').length;

  const flowSteps = [
    { num: 1, title: 'Load CSV Tables', desc: 'Paste or drop files into SQLite', color: '#4c359b', bg: '#ffffd4', to: '/data/tables' },
    { num: 2, title: 'Clean & Transform', desc: 'CDQ rules + visual CDI flows', color: '#8e4ec6', bg: '#eefbc2', to: '/cdi/mappings' },
    { num: 3, title: 'Master & Unmerge', desc: 'Golden records & diff recovery', color: '#6440a2', bg: '#f2e7fb', to: '/mdm/entities' },
    { num: 4, title: 'Govern & Trace', desc: 'Glossary, CDEs & lineage map', color: '#4d7c0f', bg: '#fcffc8', to: '/cdgc/lineage' },
  ];

  const services = [
    {
      code: 'MDM',
      title: 'Master Data Studio',
      desc: 'Model entities, register sources, ingest CSVs, rank trust & survivorship, fuzzy match/merge, and practice safe false-merge unmerge recovery.',
      color: '#6440a2',
      tileBg: '#6440a2',
      tileInk: '#ffffd4',
      icon: Layers,
      to: '/mdm/entities',
      chips: [
        { label: 'Entities', to: '/mdm/entities' },
        { label: 'Sources & Ingest', to: '/mdm/sources' },
        { label: 'Match & Merge', to: '/mdm/match-merge' },
        { label: 'Unmerge Lab', to: '/mdm/golden' },
      ],
      metrics: [
        { label: 'Entities', val: workspace.mdm.entities.length },
        { label: 'Golden Records', val: workspace.mdm.goldenRecords.length },
        { label: 'Match Rules', val: workspace.mdm.matchRules.length },
      ],
    },
    {
      code: 'CDGC',
      title: 'Governance & Catalog',
      desc: 'Auto-catalog CSVs and MDM entities, curate domains & business glossary, tag CDEs, scan classifications, and trace column lineage.',
      color: '#4d7c0f',
      tileBg: '#ccec1c',
      tileInk: '#2d1754',
      icon: BookOpen,
      to: '/cdgc/explorer',
      chips: [
        { label: 'Catalog', to: '/cdgc/explorer' },
        { label: 'Glossary', to: '/cdgc/glossary' },
        { label: 'CDEs', to: '/cdgc/classifications' },
        { label: 'Lineage Map', to: '/cdgc/lineage' },
      ],
      metrics: [
        { label: 'Assets', val: workspace.cdgc.assets.length },
        { label: 'Terms', val: workspace.cdgc.glossaryTerms.length },
        { label: 'CDEs', val: workspace.cdgc.assets.filter((a) => a.isCde).length },
      ],
    },
    {
      code: 'CDI',
      title: 'Integration Studio',
      desc: 'Drag stages on a visual dot-grid canvas, write safe expressions with $$ params, preview intermediate data, and run taskflows.',
      color: '#8e4ec6',
      tileBg: '#8e4ec6',
      tileInk: '#ffffff',
      icon: Workflow,
      to: '/cdi/mappings',
      chips: [
        { label: 'Mapping Canvas', to: '/cdi/mappings' },
        { label: 'Taskflows', to: '/cdi/taskflows' },
        { label: 'Connections', to: '/cdi/connections' },
        { label: 'Parameters', to: '/cdi/schedules' },
      ],
      metrics: [
        { label: 'Mappings', val: workspace.cdi.mappings.length },
        { label: 'Taskflows', val: workspace.cdi.taskflows.length },
        { label: 'Runs', val: workspace.cdi.executionRuns.length },
      ],
    },
    {
      code: 'CDQ',
      title: 'Data Quality Lab',
      desc: 'Author 6 rule types, run column profiling & anomaly detection, execute validation suites, quarantine errors, and feed trust penalties to MDM.',
      color: '#c0267a',
      tileBg: '#c0267a',
      tileInk: '#ffffff',
      icon: ShieldCheck,
      to: '/cdq/rules',
      chips: [
        { label: 'Rules', to: '/cdq/rules' },
        { label: 'Profiler', to: '/cdq/profiling' },
        { label: 'Rule Sets', to: '/cdq/rulesets' },
        { label: 'Exceptions', to: '/cdq/exceptions' },
      ],
      metrics: [
        { label: 'Rules', val: workspace.cdq.rules.length },
        { label: 'Rule Sets', val: workspace.cdq.ruleSets.length },
        { label: 'Open Issues', val: openExceptions },
      ],
    },
  ];

  return (
    <div className="page-container">
      {/* Poster-Pop Royal Grape Hero */}
      <div className="hub-hero">
        <svg className="hub-hero-art" viewBox="0 0 1100 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <path
            d="M-40 215 C 190 40, 420 265, 670 110 S 970 -20, 1140 165"
            fill="none"
            stroke="#fcffc8"
            strokeOpacity="0.16"
            strokeWidth="54"
            strokeLinecap="round"
          />
          <ellipse cx="965" cy="60" rx="88" ry="34" fill="#aa76cb" fillOpacity="0.28" transform="rotate(-12 965 60)" />
          <ellipse cx="975" cy="128" rx="96" ry="34" fill="#aa76cb" fillOpacity="0.22" transform="rotate(8 975 128)" />
          <ellipse cx="960" cy="196" rx="82" ry="30" fill="#ccec1c" fillOpacity="0.14" transform="rotate(-6 960 196)" />
        </svg>

        <div className="stack-sm" style={{ maxWidth: 640 }}>
          <div className="flex-row flex-wrap" style={{ gap: 8 }}>
            <span className="badge badge-amber mono">{workspace.meta.code}</span>
            <span className="text-xs fw-600" style={{ color: '#e9dcf9' }}>Clean-Slate Data Engineering Playground</span>
          </div>
          <h1 style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.12, color: '#ffffd4' }}>
            Build, break, clean &amp; master your data in <span style={{ color: '#ccec1c' }}>{workspace.meta.name}</span>
          </h1>
          <p style={{ fontSize: 13.5, maxWidth: 560, color: '#ebe0fa' }}>
            Start from a completely fresh canvas — upload CSVs, author quality rules, wire visual pipelines, match &amp; unmerge golden records, and trace lineage end-to-end.
          </p>
          <div className="flex-row flex-wrap" style={{ gap: 8, marginTop: 6 }}>
            <button className="btn btn-gold" onClick={() => navigate('/guide')}>
              <Compass size={15} /> Open Practice Guide
            </button>
            <button className="btn btn-hero-cream" onClick={() => navigate('/data/tables')}>
              <Table2 size={15} /> Import First CSV ({tablesList.length})
            </button>
            <button className="btn btn-hero-ghost" onClick={() => setLauncherOpen(true)}>
              <Plus size={14} /> New Project
            </button>
          </div>
        </div>

        {/* Luminous Butter Cream Quest Meter Card */}
        <div
          className="panel"
          style={{
            minWidth: 256,
            padding: '16px 18px',
            background: '#ffffd4',
            borderColor: '#ccec1c',
            color: '#2d1754',
            boxShadow: '0 5px 0 #3f2073',
          }}
        >
          <div className="flex-between" style={{ marginBottom: 8 }}>
            <span className="flex-row fw-600" style={{ fontSize: 12.5, color: '#2d1754' }}>
              <Sparkles size={15} color="#6440a2" /> Playground Quests
            </span>
            <span className="badge mono" style={{ background: '#6440a2', color: '#ffffd4' }}>{doneCount}/{quests.length}</span>
          </div>
          <div className="meter-bar" style={{ height: 9, marginBottom: 8, background: '#e8e4a8' }}>
            <div className="meter-fill" style={{ width: `${pct}%`, background: '#6440a2' }} />
          </div>
          <div className="text-xs" style={{ marginBottom: 10, color: '#503a72' }}>
            {doneCount === 0
              ? 'Fresh start! Complete 8 hands-on quests to tour every module.'
              : doneCount === quests.length
              ? 'Incredible! You practiced every module end-to-end.'
              : `${quests.length - doneCount} quest(s) left to finish the full data loop.`}
          </div>
          <Link to="/guide" className="btn btn-sm btn-primary" style={{ width: '100%' }}>
            <Rocket size={13} /> {doneCount === 0 ? 'Start Quest 1' : 'Continue Quests'}
          </Link>
        </div>
      </div>

      {/* 4-Step Interactive Playground Loop */}
      <div className="flow-strip">
        {flowSteps.map((st) => (
          <Link key={st.num} to={st.to} className="flow-step-card" style={{ background: st.bg }}>
            <div className="flow-step-num" style={{ background: st.color }}>{st.num}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13.5, color: '#2d1754' }}>{st.title}</div>
              <div className="text-xs muted" style={{ marginTop: 2 }}>{st.desc}</div>
            </div>
          </Link>
        ))}
      </div>

      {/* 4 Vibrant Studio Cards */}
      <div>
        <div className="flex-between" style={{ marginBottom: 10 }}>
          <h2 style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
            Explore the Four Studios
          </h2>
          <Link to="/data/sql" className="btn btn-ghost btn-sm">
            <Database size={13} /> Open SQL Workbench <ArrowRight size={12} />
          </Link>
        </div>
        <div className="grid-2">
          {services.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.code} className="service-card" style={{ borderTop: `4px solid ${s.color}` }}>
                <Link to={s.to} style={{ textDecoration: 'none', color: 'inherit', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div className="flex-row" style={{ gap: 12 }}>
                    <div className="service-icon-tile" style={{ background: s.tileBg, color: s.tileInk }}>
                      <Icon size={20} />
                    </div>
                    <div>
                      <div style={{ fontFamily: 'var(--font-display)', fontSize: 16.5, fontWeight: 800 }}>{s.code}</div>
                      <div className="text-xs muted fw-600">{s.title}</div>
                    </div>
                  </div>
                  <ArrowRight size={16} color="#9280ad" />
                </Link>
                <p className="text-xs muted" style={{ lineHeight: 1.55 }}>{s.desc}</p>
                <div className="flex-row flex-wrap" style={{ gap: 6 }}>
                  {s.chips.map((ch) => (
                    <Link key={ch.to} to={ch.to} className="chip-link">
                      {ch.label}
                    </Link>
                  ))}
                </div>
                <div className="flex-row" style={{ gap: 22, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                  {s.metrics.map((m) => (
                    <div key={m.label}>
                      <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 800, color: 'var(--text-primary)' }}>
                        {m.val}
                      </div>
                      <div className="text-xs muted">{m.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Row: Workspaces & Activity */}
      <div className="split-2">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Your Workspaces ({projects.length})</span>
            <button className="btn btn-sm" onClick={() => setLauncherOpen(true)}>
              <Plus size={12} /> Manage
            </button>
          </div>
          <div className="panel-body flush">
            {projects.map((p) => {
              const active = p.id === workspace.meta.id;
              return (
                <div
                  key={p.id}
                  className={`list-row${active ? ' active' : ''}`}
                  onClick={() => !active && void switchProject(p.id)}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="fw-600" style={{ fontSize: 13 }}>{p.name}</div>
                    <div className="text-xs muted">{p.code} · {p.domain}</div>
                  </div>
                  {active ? <StatusBadge label="Active" tone="success" /> : <span className="text-xs muted">Switch →</span>}
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Recent Lab Activity</span>
          </div>
          <div className="panel-body flush">
            {workspace.auditLogs.slice(0, 5).map((a) => (
              <div key={a.id} className="list-row" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5 }}>{a.summary}</div>
                  <div className="text-xs muted">{a.actor} · {formatShortTime(a.timestamp)}</div>
                </div>
                <StatusBadge label={a.module.toUpperCase()} tone="neutral" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
