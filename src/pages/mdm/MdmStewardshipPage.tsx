import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ClipboardCheck, History, Scissors, X } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import { formatShortTime } from '../../engine/utils';
import { StatusBadge } from '../../components/ui';

export function MdmStewardshipPage() {
  const { workspace, updateStewardshipTask } = useWorkspace();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'tasks' | 'audit'>('tasks');
  const [auditSearch, setAuditSearch] = useState('');

  const filteredLogs = useMemo(() => {
    if (!workspace) return [];
    const q = auditSearch.trim().toLowerCase();
    return workspace.auditLogs.filter((l) => !q || l.summary.toLowerCase().includes(q) || l.module.includes(q) || l.action.toLowerCase().includes(q));
  }, [workspace, auditSearch]);

  if (!workspace) return null;

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <ClipboardCheck size={19} color="#6440a2" /> Workflows, Stewardship &amp; Audit Log
          </h1>
          <p className="page-subtitle">Triage false-merge alerts, match approvals, trust-downgrade reviews, and inspect the unified activity trail.</p>
        </div>
      </div>

      <div className="panel">
        <div className="tabs">
          <button className={`tab-btn${tab === 'tasks' ? ' active' : ''}`} onClick={() => setTab('tasks')}>
            Stewardship Queue ({workspace.mdm.stewardshipTasks.length})
          </button>
          <button className={`tab-btn${tab === 'audit' ? ' active' : ''}`} onClick={() => setTab('audit')}>
            <History size={13} /> Activity &amp; Audit Log ({workspace.auditLogs.length})
          </button>
        </div>

        {tab === 'tasks' ? (
          <div className="panel-body flush">
            {workspace.mdm.stewardshipTasks.length === 0 ? (
              <div className="empty-state">Stewardship queue is clear.</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr><th>Priority</th><th>Type</th><th>Task</th><th>Assignee</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {workspace.mdm.stewardshipTasks.map((t) => (
                    <tr key={t.id} className={t.type === 'false_merge_alert' && t.status === 'open' ? 'row-alert' : undefined}>
                      <td><StatusBadge label={t.priority} tone={t.priority === 'critical' ? 'error' : t.priority === 'high' ? 'orange' : 'warn'} /></td>
                      <td className="mono text-xs">{t.type}</td>
                      <td>
                        <div className="fw-600">{t.title}</div>
                        <div className="text-xs muted">{t.description}</div>
                      </td>
                      <td>{t.assignee}</td>
                      <td>
                        <StatusBadge
                          label={t.status}
                          tone={t.status === 'approved' || t.status === 'resolved' ? 'success' : t.status === 'rejected' ? 'error' : 'info'}
                        />
                      </td>
                      <td>
                        <div className="flex-row">
                          {t.goldenId && (
                            <button className="btn btn-sm" onClick={() => navigate(`/mdm/golden?id=${encodeURIComponent(t.goldenId!)}`)}>
                              <Scissors size={11} /> Inspect
                            </button>
                          )}
                          {(t.status === 'open' || t.status === 'in_review') && (
                            <>
                              <button className="btn btn-sm" title="Approve" onClick={() => updateStewardshipTask(t.id, 'approved', 'Approved by steward')}>
                                <Check size={12} />
                              </button>
                              <button className="btn btn-sm" title="Reject" onClick={() => updateStewardshipTask(t.id, 'rejected', 'Rejected by steward')}>
                                <X size={12} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div className="panel-body stack-sm">
            <input
              className="input"
              style={{ maxWidth: 340 }}
              placeholder="Filter logs by module, action, or summary..."
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
            />
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Time</th><th>Module</th><th>Action</th><th>Actor</th><th>Target</th><th>Summary</th></tr></thead>
                <tbody>
                  {filteredLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="text-xs muted mono">{formatShortTime(l.timestamp)}</td>
                      <td><StatusBadge label={l.module.toUpperCase()} tone={l.module === 'mdm' ? 'info' : l.module === 'cdgc' ? 'teal' : l.module === 'cdi' ? 'orange' : l.module === 'cdq' ? 'rose' : 'neutral'} /></td>
                      <td className="mono text-xs">{l.action}</td>
                      <td>{l.actor}</td>
                      <td className="mono text-xs">{l.targetId}</td>
                      <td style={{ maxWidth: 440, whiteSpace: 'normal' }}>{l.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
