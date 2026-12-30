import { useState } from 'react';
import { CalendarClock, Play, Plus, Trash2 } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import { formatShortTime, makeId, nowIso } from '../../engine/utils';
import { StatusBadge } from '../../components/ui';

export function CdiSchedulesPage() {
  const { workspace, upsertParameter, deleteParameter, upsertSchedule, runTaskflow } = useWorkspace();
  const [pName, setPName] = useState('$$REGION_FILTER');
  const [pVal, setPVal] = useState("'US'");
  const [pDesc, setPDesc] = useState('');

  if (!workspace) return null;

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <CalendarClock size={19} color="#c2410c" /> Parameterization &amp; Schedules
          </h1>
          <p className="page-subtitle">Define reusable $$ parameters consumed by CDI expressions/filters and manage taskflow trigger schedules.</p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Mapping Parameters ({workspace.cdi.parameters.length})</span></div>
        <div className="panel-body stack-md">
          <table className="data-table">
            <thead><tr><th>Parameter</th><th>Type</th><th>Value</th><th>Description</th><th></th></tr></thead>
            <tbody>
              {workspace.cdi.parameters.map((p) => (
                <tr key={p.id}>
                  <td className="mono fw-600" style={{ color: 'var(--accent-cdi)' }}>{p.name}</td>
                  <td><StatusBadge label={p.dataType} tone="neutral" /></td>
                  <td>
                    <input
                      className="input mono"
                      style={{ width: 160, height: 26 }}
                      value={p.defaultValue}
                      onChange={(e) => upsertParameter({ ...p, defaultValue: e.target.value })}
                    />
                  </td>
                  <td className="text-xs muted">{p.description}</td>
                  <td><button className="btn btn-ghost btn-sm" onClick={() => deleteParameter(p.id)}><Trash2 size={12} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex-row flex-wrap" style={{ gap: 8, paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
            <input className="input mono" style={{ width: 190 }} value={pName} onChange={(e) => setPName(e.target.value)} placeholder="$$PARAM_NAME" />
            <input className="input mono" style={{ width: 140 }} value={pVal} onChange={(e) => setPVal(e.target.value)} placeholder="default value" />
            <input className="input" style={{ flex: 1, minWidth: 180 }} value={pDesc} onChange={(e) => setPDesc(e.target.value)} placeholder="Description" />
            <button
              className="btn btn-cdi btn-sm"
              onClick={() => {
                if (!pName.trim()) return;
                upsertParameter({ id: makeId('prm'), name: pName.startsWith('$$') ? pName : `$$${pName}`, dataType: 'string', defaultValue: pVal, description: pDesc || 'Reusable pipeline parameter.' });
                setPName('$$');
                setPVal('');
                setPDesc('');
              }}
            >
              <Plus size={12} /> Add Parameter
            </button>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Pipeline Schedules &amp; Triggers ({workspace.cdi.schedules.length})</span></div>
        <div className="panel-body flush">
          {workspace.cdi.schedules.length === 0 ? (
            <div className="empty-state">No schedules configured.</div>
          ) : (
            <table className="data-table">
              <thead><tr><th>Enabled</th><th>Schedule</th><th>Taskflow</th><th>Cron</th><th>Last Triggered</th><th>Action</th></tr></thead>
              <tbody>
                {workspace.cdi.schedules.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <input type="checkbox" checked={s.enabled} onChange={(e) => upsertSchedule({ ...s, enabled: e.target.checked, nextRunLabel: e.target.checked ? 'Active schedule' : 'Paused' })} />
                    </td>
                    <td className="fw-600">{s.name}</td>
                    <td className="mono text-xs">{workspace.cdi.taskflows.find((t) => t.id === s.taskflowId)?.name ?? s.taskflowId}</td>
                    <td className="mono text-xs">{s.cronExpression}</td>
                    <td className="text-xs muted">{formatShortTime(s.lastTriggeredAt)}</td>
                    <td>
                      <button
                        className="btn btn-sm btn-cdi"
                        onClick={() => {
                          upsertSchedule({ ...s, lastTriggeredAt: nowIso() });
                          runTaskflow(s.taskflowId);
                        }}
                      >
                        <Play size={11} /> Trigger Now
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
