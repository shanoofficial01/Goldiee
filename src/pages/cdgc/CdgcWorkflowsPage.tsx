import React, { useState } from 'react';
import { GitBranch, Plus } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { GovernanceChangeRequest } from '../../types/goldiee';
import { formatShortTime, makeId, nowIso } from '../../engine/utils';
import { Drawer, Modal, StatusBadge } from '../../components/ui';

export function CdgcWorkflowsPage() {
  const { workspace, upsertChangeRequest, transitionChangeRequest } = useWorkspace();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<GovernanceChangeRequest['type']>('cde_promotion');
  const [desc, setDesc] = useState('');

  if (!workspace) return null;

  const selected = workspace.cdgc.changeRequests.find((c) => c.id === selectedId);
  const stkMap = new Map(workspace.cdgc.stakeholders.map((s) => [s.id, s]));

  const toneFor = (s: GovernanceChangeRequest['status']) =>
    s === 'approved' ? 'success' : s === 'rejected' ? 'error' : s === 'in_review' ? 'info' : 'neutral';

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const ts = nowIso();
    upsertChangeRequest({
      id: makeId('cr'),
      title: title.trim(),
      type,
      description: desc.trim(),
      requestedBy: workspace.meta.owner,
      reviewerId: workspace.cdgc.stakeholders[0]?.id,
      status: 'draft',
      comments: [],
      createdAt: ts,
      updatedAt: ts,
    });
    setTitle('');
    setDesc('');
    setNewOpen(false);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <GitBranch size={19} color="#4d7c0f" /> Governance Change Requests &amp; Workflows
          </h1>
          <p className="page-subtitle">Submit, review, comment on, and approve CDE promotions, glossary updates, and false-merge remediations.</p>
        </div>
        <button className="btn btn-cdgc" onClick={() => setNewOpen(true)}><Plus size={13} /> New Change Request</button>
      </div>

      <div className="panel">
        <div className="panel-body flush">
          {workspace.cdgc.changeRequests.length === 0 ? (
            <div className="empty-state">No governance change requests submitted yet.</div>
          ) : (
            <table className="data-table">
              <thead><tr><th>ID</th><th>Title</th><th>Type</th><th>Requester</th><th>Reviewer</th><th>Status</th><th>Updated</th></tr></thead>
              <tbody>
                {workspace.cdgc.changeRequests.map((c) => (
                  <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedId(c.id)}>
                    <td className="mono text-xs">{c.id}</td>
                    <td className="fw-600">{c.title}</td>
                    <td><StatusBadge label={c.type.replace(/_/g, ' ')} tone="neutral" /></td>
                    <td>{c.requestedBy}</td>
                    <td>{c.reviewerId ? stkMap.get(c.reviewerId)?.name ?? '—' : '—'}</td>
                    <td><StatusBadge label={c.status.replace(/_/g, ' ')} tone={toneFor(c.status)} /></td>
                    <td className="text-xs muted">{formatShortTime(c.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected?.title ?? ''}
        subtitle={selected ? `${selected.id} · ${selected.type.replace(/_/g, ' ')}` : ''}
      >
        {selected && (
          <div className="stack-md">
            <StatusBadge label={selected.status.replace(/_/g, ' ')} tone={toneFor(selected.status)} />
            <p className="text-xs" style={{ lineHeight: 1.5 }}>{selected.description}</p>
            <div className="field">
              <label>Reviewer Comment</label>
              <textarea className="textarea" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add rationale for approval, review, or rejection..." />
            </div>
            <div className="flex-row flex-wrap">
              {selected.status === 'draft' && (
                <button className="btn btn-sm btn-primary" onClick={() => { transitionChangeRequest(selected.id, 'in_review', comment); setComment(''); }}>
                  Submit for Review
                </button>
              )}
              {(selected.status === 'draft' || selected.status === 'in_review') && (
                <>
                  <button className="btn btn-sm btn-cdgc" onClick={() => { transitionChangeRequest(selected.id, 'approved', comment); setComment(''); }}>
                    Approve
                  </button>
                  <button className="btn btn-sm btn-danger-outline" onClick={() => { transitionChangeRequest(selected.id, 'rejected', comment); setComment(''); }}>
                    Reject
                  </button>
                </>
              )}
            </div>
            <div className="panel" style={{ boxShadow: 'none' }}>
              <div className="panel-header"><span className="panel-title">Discussion &amp; Audit ({selected.comments.length})</span></div>
              <div className="panel-body flush">
                {selected.comments.length === 0 ? (
                  <div className="empty-state">No comments yet.</div>
                ) : (
                  selected.comments.map((cm, i) => (
                    <div key={i} className="list-row" style={{ cursor: 'default' }}>
                      <div>
                        <div className="fw-600 text-xs">{cm.author} <span className="muted">· {formatShortTime(cm.timestamp)}</span></div>
                        <div style={{ fontSize: 12, marginTop: 2 }}>{cm.text}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        maxWidth={500}
        title="New Governance Change Request"
        footer={
          <>
            <button className="btn" onClick={() => setNewOpen(false)}>Cancel</button>
            <button className="btn btn-cdgc" form="cr-form" type="submit">Submit Draft</button>
          </>
        }
      >
        <form id="cr-form" onSubmit={handleCreate} className="stack-md">
          <div className="field"><label>Title</label><input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="field">
            <label>Change Type</label>
            <select className="select" value={type} onChange={(e) => setType(e.target.value as GovernanceChangeRequest['type'])}>
              <option value="cde_promotion">CDE Promotion</option>
              <option value="glossary_approval">Glossary Approval</option>
              <option value="classification_exception">Classification Exception</option>
              <option value="lineage_review">Lineage Review</option>
              <option value="false_merge_remediation">False-Merge Remediation</option>
            </select>
          </div>
          <div className="field"><label>Description</label><textarea className="textarea" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
        </form>
      </Modal>
    </div>
  );
}
