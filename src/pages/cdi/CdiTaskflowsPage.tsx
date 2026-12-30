import { useState } from 'react';
import { Activity, Play, Plus } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import { formatShortTime, makeId, nowIso } from '../../engine/utils';
import { StatusBadge } from '../../components/ui';

export function CdiTaskflowsPage() {
  const { workspace, upsertTaskflow, runTaskflow } = useWorkspace();
  const [selectedRunId, setSelectedRunId] = useState<string>(workspace?.cdi.executionRuns[0]?.id ?? '');

  if (!workspace) return null;

  const activeRun = workspace.cdi.executionRuns.find((r) => r.id === selectedRunId) ?? workspace.cdi.executionRuns[0];

  const createQuickTaskflow = () => {
    const firstMap = workspace.cdi.mappings[0];
    if (!firstMap) return;
    upsertTaskflow({
      id: makeId('tf'),
      name: `tf_orchestration_${workspace.cdi.taskflows.length + 1}`,
      description: 'Multi-step pipeline ending with CDGC catalog synchronization.',
      updatedAt: nowIso(),
      steps: [
        { id: makeId('st'), label: `Run ${firstMap.name}`, type: 'mapping', refId: firstMap.id },
        { id: makeId('st'), label: 'Sync CDGC Catalog & Scorecards', type: 'cdgc_sync', refId: 'sync' },
      ],
    });
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Activity size={19} color="#c2410c" /> Taskflows &amp; Execution Logs
          </h1>
          <p className="page-subtitle">Orchestrate mappings, CDQ rule suites, MDM match jobs, and CDGC catalog syncs with full row telemetry.</p>
        </div>
        <button className="btn btn-cdi" onClick={createQuickTaskflow}><Plus size={13} /> New Taskflow</button>
      </div>

      <div className="grid-2">
        {workspace.cdi.taskflows.map((tf) => (
          <div key={tf.id} className="panel">
            <div className="panel-header">
              <div>
                <div className="panel-title mono">{tf.name}</div>
                <div className="text-xs muted">{tf.description}</div>
              </div>
              <button className="btn btn-sm btn-cdi" onClick={() => runTaskflow(tf.id)}>
                <Play size={12} /> Run Now
              </button>
            </div>
            <div className="panel-body stack-sm">
              {tf.steps.map((s, idx) => (
                <div key={s.id} className="flex-row" style={{ fontSize: 12 }}>
                  <span className="badge badge-neutral mono">{idx + 1}</span>
                  <StatusBadge label={s.type} tone={s.type === 'mapping' ? 'orange' : s.type === 'cdq_ruleset' ? 'rose' : s.type === 'mdm_match' ? 'info' : 'teal'} />
                  <span>{s.label}</span>
                </div>
              ))}
              <div className="text-xs muted" style={{ paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                Last Run: {formatShortTime(tf.lastRunAt)} {tf.lastRunStatus ? `· ${tf.lastRunStatus}` : ''}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="split-sidebar">
        <div className="panel">
          <div className="panel-header"><span className="panel-title">Run History ({workspace.cdi.executionRuns.length})</span></div>
          <div className="panel-body flush" style={{ maxHeight: 420, overflowY: 'auto' }}>
            {workspace.cdi.executionRuns.length === 0 ? (
              <div className="empty-state">No executions yet.</div>
            ) : (
              workspace.cdi.executionRuns.map((r) => (
                <div
                  key={r.id}
                  className={`list-row${activeRun?.id === r.id ? ' active' : ''}`}
                  onClick={() => setSelectedRunId(r.id)}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="mono fw-600 text-xs">{r.targetName}</div>
                    <div className="text-xs muted">{formatShortTime(r.startedAt)} · {r.rowsLoaded} loaded</div>
                  </div>
                  <StatusBadge label={r.status} tone={r.status === 'success' ? 'success' : r.status === 'warning' ? 'warn' : 'error'} />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header"><span className="panel-title">Step-by-Step Execution Logs</span></div>
          {activeRun ? (
            <div className="panel-body stack-md">
              <div className="kpi-strip">
                <div className="kpi-box"><span className="kpi-label">Rows Read</span><span className="kpi-value">{activeRun.rowsRead}</span></div>
                <div className="kpi-box"><span className="kpi-label">Filtered</span><span className="kpi-value">{activeRun.rowsFiltered}</span></div>
                <div className="kpi-box"><span className="kpi-label">Errors</span><span className="kpi-value">{activeRun.rowsError}</span></div>
                <div className="kpi-box"><span className="kpi-label">Loaded</span><span className="kpi-value">{activeRun.rowsLoaded}</span></div>
              </div>
              <div className="log-box">
                {activeRun.stepLogs.map((l, i) => (
                  <div key={i} className="log-line">
                    <span className="log-ts">{new Date(l.timestamp).toISOString().slice(11, 19)}</span>
                    <span className="log-stage">[{l.stage}]</span>
                    <span className={`log-${l.level}`}>{l.message}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="empty-state">Run a mapping or taskflow to inspect logs.</div>
          )}
        </div>
      </div>
    </div>
  );
}
