import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Database,
  GitMerge,
  Layers,
  Network,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Workflow,
} from 'lucide-react';
import { useWorkspace } from '../state/WorkspaceContext';
import { formatShortTime } from '../engine/utils';
import { StatusBadge } from '../components/ui';

export function HubPage() {
  const { workspace, projects, switchProject, setLauncherOpen } = useWorkspace();
  const navigate = useNavigate();

  if (!workspace) return null;

  const tablesList = Object.values(workspace.tables);
  const totalRows = tablesList.reduce((acc, t) => acc + t.rowCount, 0);
  const falseMergeRecs = workspace.mdm.goldenRecords.filter((g) => g.status === 'false_merge_alert');
  const openExceptions = workspace.cdq.exceptions.filter((e) => e.status === 'open').length;
  const avgScore = workspace.cdq.ruleSets.length
    ? Math.round(
        (workspace.cdq.ruleSets.reduce((a, rs) => a + (rs.overallScore ?? 100), 0) / workspace.cdq.ruleSets.length) * 10
      ) / 10
    : 100;

  const services = [
    {
      code: 'MDM',
      title: 'Master Data Management',
      desc: 'Entity & attribute modeling, source rankings, survivorship, match & merge, unmerge/false-merge recovery, page builder, and stewardship.',
      color: '#1d4ed8',
      icon: Layers,
      to: '/mdm/golden',
      metrics: [
        { label: 'Entities', val: workspace.mdm.entities.length },
        { label: 'Golden Records', val: workspace.mdm.goldenRecords.length },
        { label: 'Pending Matches', val: workspace.mdm.matchCandidates.filter((c) => c.status === 'pending').length },
      ],
    },
    {
      code: 'CDGC',
      title: 'Data Governance & Catalog',
      desc: 'Catalog explorer, domains & business glossary, CDE registry, auto-classification policies, column lineage, scorecards, and workflows.',
      color: '#0f766e',
      icon: BookOpen,
      to: '/cdgc/explorer',
      metrics: [
        { label: 'Catalog Assets', val: workspace.cdgc.assets.length },
        { label: 'Glossary Terms', val: workspace.cdgc.glossaryTerms.length },
        { label: 'CDE Fields', val: workspace.cdgc.assets.filter((a) => a.isCde).length },
      ],
    },
    {
      code: 'CDI',
      title: 'Data Integration',
      desc: 'CSV & connector profiles, visual node mapping designer with live data preview, taskflows, logs, parameterization, and schedules.',
      color: '#c2410c',
      icon: Workflow,
      to: '/cdi/mappings',
      metrics: [
        { label: 'Mappings', val: workspace.cdi.mappings.length },
        { label: 'Taskflows', val: workspace.cdi.taskflows.length },
        { label: 'Parameters', val: workspace.cdi.parameters.length },
      ],
    },
    {
      code: 'CDQ',
      title: 'Data Quality',
      desc: 'Null, regex, range, domain, referential, and SQL rules; profiling & anomaly detection; rule sets; quarantine & MDM trust feed.',
      color: '#be123c',
      icon: ShieldCheck,
      to: '/cdq/rules',
      metrics: [
        { label: 'Quality Score', val: `${avgScore}%` },
        { label: 'Active Rules', val: workspace.cdq.rules.length },
        { label: 'Open Issues', val: openExceptions },
      ],
    },
  ];

  return (
    <div className="page-container">
      <div className="hub-hero">
        <div className="stack-sm" style={{ maxWidth: 680 }}>
          <div className="flex-row" style={{ gap: 8 }}>
            <span className="badge badge-neutral mono">{workspace.meta.code}</span>
            <span className="text-xs muted">{workspace.meta.domain} · Owner: {workspace.meta.owner}</span>
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.025em' }}>{workspace.meta.name}</h1>
          <p className="muted" style={{ fontSize: 13 }}>{workspace.meta.description}</p>
        </div>
        <div className="flex-row flex-wrap">
          <button className="btn" onClick={() => navigate('/data/tables')}>
            <Table2 size={14} /> Manage CSV Tables ({tablesList.length})
          </button>
          <button className="btn" onClick={() => navigate('/data/sql')}>
            <Database size={14} /> SQL Workbench
          </button>
          <button className="btn btn-primary" onClick={() => setLauncherOpen(true)}>
            <Plus size={14} /> Switch / New Project
          </button>
        </div>
      </div>

      {falseMergeRecs.length > 0 && (
        <div className="banner banner-error">
          <AlertTriangle size={16} style={{ marginTop: 1, flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <div className="fw-600">Action Required: Suspected False Merge Detected in {falseMergeRecs[0].goldenId}</div>
            <div className="text-xs" style={{ marginTop: 2 }}>{falseMergeRecs[0].flagReason}</div>
          </div>
          <button
            className="btn btn-sm btn-danger"
            onClick={() => navigate(`/mdm/golden?id=${encodeURIComponent(falseMergeRecs[0].goldenId)}`)}
          >
            Inspect &amp; Unmerge <ArrowRight size={12} />
          </button>
        </div>
      )}

      <div>
        <div className="flex-between" style={{ marginBottom: 8 }}>
          <h2 style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
            Goldiee Core Modules
          </h2>
          <span className="text-xs muted">Shared state synced across all four modules</span>
        </div>
        <div className="grid-2">
          {services.map((s) => {
            const Icon = s.icon;
            return (
              <Link key={s.code} to={s.to} className="service-card">
                <div className="flex-between">
                  <div className="flex-row" style={{ gap: 10 }}>
                    <div className="service-icon-tile" style={{ background: s.color }}>
                      <Icon size={18} />
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{s.code}</div>
                      <div className="text-xs muted">{s.title}</div>
                    </div>
                  </div>
                  <ArrowRight size={15} color="#94a3b8" />
                </div>
                <p className="text-xs muted" style={{ lineHeight: 1.5 }}>{s.desc}</p>
                <div className="flex-row" style={{ gap: 18, paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
                  {s.metrics.map((m) => (
                    <div key={m.label}>
                      <div className="tabular fw-600" style={{ fontSize: 15, color: 'var(--text-primary)' }}>{m.val}</div>
                      <div className="text-xs muted">{m.label}</div>
                    </div>
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      <div className="split-detail">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Guided Cross-Module Workflows</span>
          </div>
          <div className="panel-body flush">
            {[
              {
                title: 'False-Merge Recovery & Selective Detachment',
                desc: 'Open GLD-SUP-1001, preview before/after diffs, detach ARB-2099 with Do-Not-Match guard, then test 1-click rollback.',
                icon: GitMerge,
                to: '/mdm/golden?id=GLD-SUP-1001',
                badge: 'MDM',
                tone: 'info' as const,
              },
              {
                title: 'Column-Level Lineage Trace (tax_id / email)',
                desc: 'Trace fields end-to-end across Source CSVs → CDI Mappings → CDQ Rule Sets → MDM Survivorship → Target Marts.',
                icon: Network,
                to: '/cdgc/lineage',
                badge: 'CDGC',
                tone: 'teal' as const,
              },
              {
                title: 'CDQ Quarantine & Automatic MDM Trust Downgrades',
                desc: 'Re-run Ariba quality rules, inspect malformed emails/invalid countries, and watch trust penalties push straight into MDM.',
                icon: ShieldAlert,
                to: '/cdq/exceptions',
                badge: 'CDQ → MDM',
                tone: 'rose' as const,
              },
              {
                title: 'Visual Mapping Designer & Live Stage Preview',
                desc: 'Inspect node transforms, edit $$ parameters, preview intermediate rows, and load curated target tables.',
                icon: Workflow,
                to: '/cdi/mappings',
                badge: 'CDI',
                tone: 'orange' as const,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.title} to={item.to} className="list-row" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div className="flex-row" style={{ gap: 10, minWidth: 0 }}>
                    <Icon size={16} color="#64748b" />
                    <div style={{ minWidth: 0 }}>
                      <div className="fw-600" style={{ fontSize: 12.5 }}>{item.title}</div>
                      <div className="text-xs muted">{item.desc}</div>
                    </div>
                  </div>
                  <StatusBadge label={item.badge} tone={item.tone} />
                </Link>
              );
            })}
          </div>
        </div>

        <div className="stack-md">
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Recent Projects ({projects.length})</span>
              <span className="text-xs muted">{totalRows} rows in active DB</span>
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
                      <div className="fw-600" style={{ fontSize: 12.5 }}>{p.name}</div>
                      <div className="text-xs muted">{p.code} · {p.domain}</div>
                    </div>
                    {active ? <StatusBadge label="Active" tone="success" /> : <span className="text-xs muted">Switch</span>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Recent Activity</span>
            </div>
            <div className="panel-body flush">
              {workspace.auditLogs.slice(0, 4).map((a) => (
                <div key={a.id} className="list-row" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12 }}>{a.summary}</div>
                    <div className="text-xs muted">{a.actor} · {formatShortTime(a.timestamp)}</div>
                  </div>
                  <StatusBadge label={a.module.toUpperCase()} tone="neutral" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
