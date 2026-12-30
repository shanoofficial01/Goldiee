import React, { useState } from 'react';
import { History, Link2, Plus } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { SourceSystem, XrefRecord } from '../../types/goldiee';
import { formatShortTime, makeId } from '../../engine/utils';
import { Drawer, Modal, StatusBadge, trustTone } from '../../components/ui';

export function MdmSourcesPage() {
  const { workspace, upsertSourceSystem } = useWorkspace();
  const [selectedXref, setSelectedXref] = useState<XrefRecord | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<SourceSystem>({
    id: '',
    code: '',
    name: '',
    rank: 5,
    baseTrust: 75,
    color: '#334155',
    connectorType: 'CSV_SQLite',
  });

  if (!workspace) return null;

  const srcMap = new Map(workspace.mdm.sourceSystems.map((s) => [s.id, s]));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.code.trim() || !draft.name.trim()) return;
    upsertSourceSystem({ ...draft, id: draft.id || makeId('src'), code: draft.code.toUpperCase() });
    setModalOpen(false);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Link2 size={19} color="#1d4ed8" /> Source Systems &amp; Crosswalks (XREF)
          </h1>
          <p className="page-subtitle">Register contributing systems, inspect source-key-to-golden-ID mappings, and trace crosswalk lifecycle history.</p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => {
            setDraft({ id: '', code: '', name: '', rank: workspace.mdm.sourceSystems.length + 1, baseTrust: 75, color: '#0284c7', connectorType: 'CSV_SQLite' });
            setModalOpen(true);
          }}
        >
          <Plus size={13} /> Register Source System
        </button>
      </div>

      <div className="grid-4">
        {[...workspace.mdm.sourceSystems].sort((a, b) => a.rank - b.rank).map((s) => (
          <div key={s.id} className="panel">
            <div className="panel-body stack-sm">
              <div className="flex-between">
                <span className="badge mono" style={{ background: s.color, color: '#fff' }}>{s.code}</span>
                <span className="text-xs muted fw-600">Rank #{s.rank}</span>
              </div>
              <div className="fw-600">{s.name}</div>
              <div className="text-xs muted">{s.connectorType} · {s.sourceTable ?? 'manual'}</div>
              <div className="flex-between" style={{ paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                <span className="text-xs muted">Base Trust</span>
                <StatusBadge label={`${s.baseTrust}%`} tone={trustTone(s.baseTrust)} />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Crosswalk Registry ({workspace.mdm.xrefs.length} mappings)</span>
          <span className="text-xs muted">Click any row to inspect crosswalk history</span>
        </div>
        <div className="panel-body flush">
          <table className="data-table">
            <thead>
              <tr>
                <th>XREF ID</th>
                <th>Source System</th>
                <th>Source Key</th>
                <th>Golden ID</th>
                <th>Base Trust</th>
                <th>CDQ Penalty</th>
                <th>Effective Trust</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {workspace.mdm.xrefs.map((x) => {
                const src = srcMap.get(x.sourceSystemId);
                return (
                  <tr key={x.xrefId} style={{ cursor: 'pointer' }} onClick={() => setSelectedXref(x)}>
                    <td className="mono fw-600">{x.xrefId}</td>
                    <td>{src?.code ?? x.sourceSystemId} — {src?.name ?? ''}</td>
                    <td className="mono">{x.sourceKey}</td>
                    <td className="mono fw-600" style={{ color: 'var(--accent-mdm)' }}>{x.goldenId}</td>
                    <td className="tabular">{x.baseTrust}%</td>
                    <td className="tabular" style={{ color: x.cdqPenalty > 0 ? '#b91c1c' : 'var(--text-muted)' }}>
                      {x.cdqPenalty > 0 ? `−${x.cdqPenalty}` : '0'}
                    </td>
                    <td><StatusBadge label={`${x.effectiveTrust}%`} tone={trustTone(x.effectiveTrust)} /></td>
                    <td><StatusBadge label={x.status} tone={x.status === 'detached' ? 'warn' : 'success'} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Drawer
        open={Boolean(selectedXref)}
        onClose={() => setSelectedXref(null)}
        title={`Crosswalk History: ${selectedXref?.xrefId ?? ''}`}
        subtitle={selectedXref ? `${selectedXref.sourceKey} → ${selectedXref.goldenId}` : ''}
      >
        {selectedXref && (
          <div className="stack-md">
            <div className="panel" style={{ boxShadow: 'none' }}>
              <div className="panel-header"><span className="panel-title"><History size={13} /> Event Timeline</span></div>
              <div className="panel-body flush">
                {selectedXref.history.map((h, i) => (
                  <div key={i} className="list-row" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                    <div>
                      <div className="flex-row">
                        <StatusBadge label={h.action} tone={h.action === 'detached' || h.action === 'unmerged' ? 'warn' : 'info'} />
                        <span className="text-xs muted">{formatShortTime(h.timestamp)}</span>
                      </div>
                      <div style={{ fontSize: 12, marginTop: 4 }}>{h.note}</div>
                      <div className="text-xs muted">
                        {h.fromGoldenId ? `${h.fromGoldenId} → ` : ''}{h.toGoldenId ?? ''} · {h.actor}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="panel" style={{ boxShadow: 'none' }}>
              <div className="panel-header"><span className="panel-title">Source Payload Snapshot</span></div>
              <div className="panel-body flush">
                <table className="data-table">
                  <tbody>
                    {Object.entries(selectedXref.attributes).map(([k, v]) => (
                      <tr key={k}>
                        <td className="mono fw-600">{k}</td>
                        <td>{v === null || v === undefined ? 'NULL' : String(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidth={480}
        title="Register Source System"
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button className="btn btn-primary" form="src-form" type="submit">Save Source</button>
          </>
        }
      >
        <form id="src-form" onSubmit={handleSave} className="stack-md">
          <div className="grid-2">
            <div className="field"><label>Source Code</label><input className="input mono" required value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} placeholder="COUPA" /></div>
            <div className="field"><label>Source Name</label><input className="input" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Coupa Procurement" /></div>
            <div className="field"><label>Priority Rank (1 = top)</label><input className="input" type="number" min={1} value={draft.rank} onChange={(e) => setDraft({ ...draft, rank: Number(e.target.value) })} /></div>
            <div className="field"><label>Base Trust (0–100)</label><input className="input" type="number" min={10} max={100} value={draft.baseTrust} onChange={(e) => setDraft({ ...draft, baseTrust: Number(e.target.value) })} /></div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
