import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Layers, ShieldAlert } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import { downloadBlob, rowsToCsv } from '../../engine/utils';
import { StatusBadge, severityTone } from '../../components/ui';

export function CdqExceptionsPage() {
  const { workspace, updateExceptionStatus, notify } = useWorkspace();
  const navigate = useNavigate();
  const [sevFilter, setSevFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('open');

  const filtered = useMemo(() => {
    if (!workspace) return [];
    return workspace.cdq.exceptions.filter((e) => {
      if (sevFilter !== 'all' && e.severity !== sevFilter) return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      return true;
    });
  }, [workspace, sevFilter, statusFilter]);

  if (!workspace) return null;

  const exportErrors = () => {
    const cols = ['id', 'ruleName', 'tableName', 'columnName', 'sourceKey', 'severity', 'actualValue', 'reason', 'status'];
    downloadBlob(rowsToCsv(cols, filtered as unknown as Record<string, unknown>[]), 'cdq_exceptions_report.csv', 'text/csv');
    notify('success', 'Exported CDQ error report CSV');
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <ShieldAlert size={19} color="#c0267a" /> Exception Quarantine &amp; MDM Trust Feed
          </h1>
          <p className="page-subtitle">Triage failing rows, export error reports, and inspect active trust-score penalties pushed straight into MDM.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-sm" onClick={() => navigate('/mdm/survivorship')}>
            <Layers size={12} /> View MDM Trust Policies
          </button>
          <button className="btn btn-cdq btn-sm" onClick={exportErrors}>
            <Download size={12} /> Export Error Report (CSV)
          </button>
        </div>
      </div>

      <div className="stack-md">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Quarantine Exceptions ({filtered.length})</span>
            <div className="flex-row">
              <select className="select" style={{ width: 120, height: 26 }} value={sevFilter} onChange={(e) => setSevFilter(e.target.value)}>
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select className="select" style={{ width: 130, height: 26 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="remediated">Remediated</option>
                <option value="false_positive">False Positive</option>
              </select>
            </div>
          </div>
          <div className="panel-body flush" style={{ maxHeight: 420, overflowY: 'auto' }}>
            {filtered.length === 0 ? (
              <div className="empty-state">No quarantined exceptions match the selected filter.</div>
            ) : (
              <table className="data-table">
                <thead><tr><th>Severity</th><th>Source Key</th><th>Rule / Column</th><th>Value</th><th>Status</th><th style={{ textAlign: 'right' }}>Triage</th></tr></thead>
                <tbody>
                  {filtered.map((ex) => (
                    <tr key={ex.id} className={ex.severity === 'critical' && ex.status === 'open' ? 'row-alert' : undefined}>
                      <td><StatusBadge label={ex.severity} tone={severityTone(ex.severity)} /></td>
                      <td className="mono text-xs">{ex.sourceKey ?? '—'}</td>
                      <td>
                        <div className="fw-600">{ex.ruleName}</div>
                        <div className="text-xs muted mono">{ex.tableName}.{ex.columnName}</div>
                      </td>
                      <td className="mono text-xs" style={{ maxWidth: 200 }}>{ex.actualValue ?? 'NULL'}</td>
                      <td><StatusBadge label={ex.status} tone={ex.status === 'open' ? 'error' : ex.status === 'remediated' ? 'success' : 'neutral'} /></td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="flex-row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                          {ex.status === 'open' ? (
                            <>
                              <button className="btn btn-sm" onClick={() => updateExceptionStatus(ex.id, 'remediated')}>Resolve</button>
                              <button className="btn btn-sm btn-ghost" onClick={() => updateExceptionStatus(ex.id, 'false_positive')}>Ignore</button>
                            </>
                          ) : (
                            <button className="btn btn-sm btn-ghost" onClick={() => updateExceptionStatus(ex.id, 'open')}>Reopen</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Active Trust Feed → MDM ({workspace.cdq.trustSignals.length})</span>
            <span className="text-xs muted">Applied automatically to matching source keys</span>
          </div>
          <div className="panel-body">
            {workspace.cdq.trustSignals.length === 0 ? (
              <div className="empty-state">No trust penalties currently active.</div>
            ) : (
              <div className="grid-3">
                {workspace.cdq.trustSignals.map((sig) => (
                  <div key={sig.id} style={{ padding: '9px 11px', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', background: 'var(--bg-surface-subtle)' }}>
                    <div className="flex-row" style={{ gap: 6 }}>
                      <span className="mono fw-600 text-xs">{sig.sourceKey}</span>
                      <StatusBadge label={`−${sig.penaltyPoints} pts`} tone="error" />
                      <StatusBadge label={sig.severity} tone={severityTone(sig.severity)} />
                    </div>
                    <div className="text-xs muted" style={{ marginTop: 4 }}>{sig.reason}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
