import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Link2, Plus, Trash2, Upload } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { SourceSystem, XrefRecord } from '../../types/goldiee';
import { formatShortTime, makeId } from '../../engine/utils';
import { Drawer, Modal, StatusBadge, trustTone } from '../../components/ui';

export function MdmSourcesPage() {
  const { workspace, upsertSourceSystem, deleteSourceSystem, ingestCsvTableToMdm } = useWorkspace();
  const [selectedXref, setSelectedXref] = useState<XrefRecord | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [ingestOpen, setIngestOpen] = useState(false);

  const [draft, setDraft] = useState<SourceSystem>({
    id: '',
    code: '',
    name: '',
    rank: 1,
    baseTrust: 90,
    color: '#6440a2',
    connectorType: 'CSV_SQLite',
  });

  const tableNames = workspace ? Object.keys(workspace.tables) : [];
  const [ingTable, setIngTable] = useState('');
  const [ingEntityId, setIngEntityId] = useState('');
  const [ingSourceId, setIngSourceId] = useState('');
  const [ingKeyCol, setIngKeyCol] = useState('');

  if (!workspace) return null;

  const srcMap = new Map(workspace.mdm.sourceSystems.map((s) => [s.id, s]));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.code.trim() || !draft.name.trim()) return;
    upsertSourceSystem({ ...draft, id: draft.id || makeId('src'), code: draft.code.toUpperCase() });
    setModalOpen(false);
  };

  const openIngest = () => {
    const t = tableNames[0] ?? '';
    const cols = t ? workspace.tables[t].columns.map((c) => c.name) : [];
    const pkCol = t ? workspace.tables[t].columns.find((c) => c.isPrimaryKeyHint)?.name ?? cols[0] ?? '' : '';
    setIngTable(t);
    setIngKeyCol(pkCol);
    setIngEntityId(workspace.mdm.entities[0]?.id ?? '');
    setIngSourceId(workspace.mdm.sourceSystems[0]?.id ?? '');
    setIngestOpen(true);
  };

  const handleIngest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingTable || !ingEntityId || !ingSourceId || !ingKeyCol) return;
    ingestCsvTableToMdm(ingTable, ingEntityId, ingSourceId, ingKeyCol);
    setIngestOpen(false);
  };

  const canIngest =
    tableNames.length > 0 && workspace.mdm.entities.length > 0 && workspace.mdm.sourceSystems.length > 0;

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Link2 size={19} color="#6440a2" /> Source Systems &amp; Crosswalks (XREF)
          </h1>
          <p className="page-subtitle">
            Register source systems, ingest CSV table rows straight into MDM golden records, and inspect crosswalk history.
          </p>
        </div>
        <div className="page-actions">
          <button className="btn" disabled={!canIngest} onClick={openIngest} title={!canIngest ? 'Import a CSV table, create an entity, and register a source first' : undefined}>
            <Upload size={13} /> Ingest CSV Table → MDM
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              const colors = ['#6440a2', '#4d7c0f', '#8e4ec6', '#c0267a', '#4c359b'];
              setDraft({
                id: '',
                code: '',
                name: '',
                rank: workspace.mdm.sourceSystems.length + 1,
                baseTrust: workspace.mdm.sourceSystems.length === 0 ? 92 : 78,
                color: colors[workspace.mdm.sourceSystems.length % colors.length],
                connectorType: 'CSV_SQLite',
              });
              setModalOpen(true);
            }}
          >
            <Plus size={13} /> Register Source System
          </button>
        </div>
      </div>

      {workspace.mdm.sourceSystems.length === 0 ? (
        <div className="panel">
          <div className="empty-state">
            <div className="empty-icon-circle" style={{ background: '#efe6fa', color: '#6440a2' }}>
              <Link2 size={24} />
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>
              No Source Systems Registered Yet
            </div>
            <p className="text-xs muted" style={{ maxWidth: 440 }}>
              Add your upstream sources (like <code>ERP</code> with rank 1 / trust 94 and <code>PRT</code> with rank 2 / trust 78) so Goldiee can track crosswalks and survivorship trust.
            </p>
            <div className="flex-row">
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setDraft({ id: '', code: 'ERP', name: 'Primary ERP', rank: 1, baseTrust: 94, color: '#6440a2', connectorType: 'CSV_SQLite' });
                  setModalOpen(true);
                }}
              >
                <Plus size={13} /> Register First Source
              </button>
              <Link to="/guide" className="btn btn-sm">Read MDM Guide</Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid-4">
          {[...workspace.mdm.sourceSystems].sort((a, b) => a.rank - b.rank).map((s) => (
            <div key={s.id} className="panel">
              <div className="panel-body stack-sm">
                <div className="flex-between">
                  <span className="badge mono" style={{ background: s.color, color: '#fff' }}>{s.code}</span>
                  <div className="flex-row" style={{ gap: 4 }}>
                    <span className="text-xs muted fw-600">Rank #{s.rank}</span>
                    <button className="btn btn-ghost btn-sm" style={{ height: 22, padding: '0 4px' }} onClick={() => deleteSourceSystem(s.id)} title="Remove source">
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                <div className="fw-600">{s.name}</div>
                <div className="text-xs muted">{s.connectorType}</div>
                <div className="flex-between" style={{ paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                  <span className="text-xs muted">Base Trust</span>
                  <StatusBadge label={`${s.baseTrust}%`} tone={trustTone(s.baseTrust)} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Crosswalk Registry ({workspace.mdm.xrefs.length} mappings)</span>
          <span className="text-xs muted">Click any row to inspect crosswalk history</span>
        </div>
        <div className="panel-body flush">
          {workspace.mdm.xrefs.length === 0 ? (
            <div className="empty-state">
              <div className="fw-600" style={{ color: 'var(--text-primary)' }}>No Crosswalk Records Loaded</div>
              <p className="text-xs muted">
                {canIngest
                  ? 'Click "Ingest CSV Table → MDM" above to load rows from your CSV tables straight into golden records!'
                  : 'To ingest records: (1) Import a CSV table, (2) Create an MDM Entity, and (3) Register a Source System.'}
              </p>
              {canIngest && (
                <button className="btn btn-primary btn-sm" onClick={openIngest}>
                  <Upload size={12} /> Ingest CSV Table Now
                </button>
              )}
            </div>
          ) : (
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
                      <td className="tabular" style={{ color: x.cdqPenalty > 0 ? '#c0267a' : 'var(--text-muted)' }}>
                        {x.cdqPenalty > 0 ? `−${x.cdqPenalty}` : '0'}
                      </td>
                      <td><StatusBadge label={`${x.effectiveTrust}%`} tone={trustTone(x.effectiveTrust)} /></td>
                      <td><StatusBadge label={x.status} tone={x.status === 'detached' ? 'warn' : 'success'} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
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
            <div className="field"><label>Source Code</label><input className="input mono" required value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} placeholder="ERP" /></div>
            <div className="field"><label>Source Name</label><input className="input" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="SAP ERP" /></div>
            <div className="field"><label>Priority Rank (1 = top)</label><input className="input" type="number" min={1} value={draft.rank} onChange={(e) => setDraft({ ...draft, rank: Number(e.target.value) })} /></div>
            <div className="field"><label>Base Trust (0–100)</label><input className="input" type="number" min={10} max={100} value={draft.baseTrust} onChange={(e) => setDraft({ ...draft, baseTrust: Number(e.target.value) })} /></div>
          </div>
        </form>
      </Modal>

      <Modal
        open={ingestOpen}
        onClose={() => setIngestOpen(false)}
        maxWidth={500}
        title="Ingest CSV Table into MDM"
        subtitle="Creates XREF crosswalks and resolves Golden Records automatically."
        footer={
          <>
            <button className="btn" onClick={() => setIngestOpen(false)}>Cancel</button>
            <button className="btn btn-primary" form="ingest-mdm-form" type="submit">Load Records</button>
          </>
        }
      >
        <form id="ingest-mdm-form" onSubmit={handleIngest} className="stack-md">
          <div className="field">
            <label>Source CSV Table</label>
            <select
              className="select mono"
              value={ingTable}
              onChange={(e) => {
                const t = e.target.value;
                setIngTable(t);
                const pk = workspace.tables[t]?.columns.find((c) => c.isPrimaryKeyHint)?.name ?? workspace.tables[t]?.columns[0]?.name ?? '';
                setIngKeyCol(pk);
              }}
            >
              {tableNames.map((t) => <option key={t} value={t}>{t} ({workspace.tables[t].rowCount} rows)</option>)}
            </select>
          </div>
          <div className="grid-2">
            <div className="field">
              <label>Source Key Column</label>
              <select className="select mono" value={ingKeyCol} onChange={(e) => setIngKeyCol(e.target.value)}>
                {(workspace.tables[ingTable]?.columns ?? []).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Source System</label>
              <select className="select" value={ingSourceId} onChange={(e) => setIngSourceId(e.target.value)}>
                {workspace.mdm.sourceSystems.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
              </select>
            </div>
          </div>
          <div className="field">
            <label>Target MDM Entity</label>
            <select className="select" value={ingEntityId} onChange={(e) => setIngEntityId(e.target.value)}>
              {workspace.mdm.entities.map((ent) => <option key={ent.id} value={ent.id}>{ent.name}</option>)}
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
}
