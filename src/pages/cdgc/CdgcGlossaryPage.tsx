import { useState } from 'react';
import { FolderKanban, Plus } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { GlossaryTerm, GovernanceDomain } from '../../types/goldiee';
import { makeId, nowIso } from '../../engine/utils';
import { Drawer, Modal, StatusBadge } from '../../components/ui';

export function CdgcGlossaryPage() {
  const { workspace, upsertDomain, upsertGlossaryTerm } = useWorkspace();
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [editingTerm, setEditingTerm] = useState<GlossaryTerm | null>(null);
  const [domOpen, setDomOpen] = useState(false);
  const [newDom, setNewDom] = useState<GovernanceDomain>({ id: '', name: '', code: '', description: '', color: '#0f766e' });

  if (!workspace) return null;

  const domainMap = new Map(workspace.cdgc.domains.map((d) => [d.id, d]));
  const terms = workspace.cdgc.glossaryTerms.filter((t) => domainFilter === 'all' || t.domainId === domainFilter);

  const openNewTerm = () => {
    setEditingTerm({
      id: makeId('trm'),
      name: '',
      domainId: workspace.cdgc.domains[0]?.id ?? '',
      definition: '',
      synonyms: [],
      status: 'draft',
      stewardId: workspace.cdgc.stakeholders[0]?.id,
      linkedAssetIds: [],
      updatedAt: nowIso(),
    });
  };

  const linkableAssets = workspace.cdgc.assets.filter(
    (a) => a.type === 'mdm_entity' || a.type === 'mdm_attribute' || a.type === 'csv_table' || a.isCde
  );

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <FolderKanban size={19} color="#0f766e" /> Business Glossary &amp; Domains
          </h1>
          <p className="page-subtitle">Define authoritative business terminology, synonyms, and bind terms to cataloged tables and MDM attributes.</p>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={() => setDomOpen(true)}><Plus size={13} /> New Domain</button>
          <button className="btn btn-cdgc" onClick={openNewTerm}><Plus size={13} /> New Glossary Term</button>
        </div>
      </div>

      <div className="split-sidebar">
        <div className="panel">
          <div className="panel-header"><span className="panel-title">Domains ({workspace.cdgc.domains.length})</span></div>
          <div className="panel-body flush">
            <div className={`list-row${domainFilter === 'all' ? ' active' : ''}`} onClick={() => setDomainFilter('all')}>
              <span className="fw-600">All Domains</span>
              <span className="rail-badge">{workspace.cdgc.glossaryTerms.length}</span>
            </div>
            {workspace.cdgc.domains.map((d) => (
              <div key={d.id} className={`list-row${domainFilter === d.id ? ' active' : ''}`} onClick={() => setDomainFilter(d.id)}>
                <div>
                  <div className="flex-row" style={{ gap: 6 }}>
                    <span className="module-dot" style={{ background: d.color }} />
                    <span className="fw-600">{d.name}</span>
                  </div>
                  <div className="text-xs muted">{d.code} · {d.description.slice(0, 40)}…</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header"><span className="panel-title">Glossary Terms ({terms.length})</span></div>
          <div className="panel-body flush">
            <table className="data-table">
              <thead><tr><th>Term</th><th>Domain</th><th>Definition</th><th>Linked Assets</th><th>Status</th></tr></thead>
              <tbody>
                {terms.map((t) => (
                  <tr key={t.id} style={{ cursor: 'pointer' }} onClick={() => setEditingTerm({ ...t })}>
                    <td className="fw-600">{t.name}</td>
                    <td><StatusBadge label={domainMap.get(t.domainId)?.code ?? '—'} tone="teal" /></td>
                    <td style={{ maxWidth: 340, whiteSpace: 'normal' }} className="text-xs">{t.definition}</td>
                    <td className="tabular">{t.linkedAssetIds.length}</td>
                    <td><StatusBadge label={t.status} tone={t.status === 'approved' ? 'success' : t.status === 'deprecated' ? 'error' : 'warn'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <Drawer
        open={Boolean(editingTerm)}
        onClose={() => setEditingTerm(null)}
        title={editingTerm?.name || 'New Glossary Term'}
        footer={
          <>
            <button className="btn" onClick={() => setEditingTerm(null)}>Cancel</button>
            <button
              className="btn btn-cdgc"
              onClick={() => {
                if (editingTerm && editingTerm.name.trim()) {
                  upsertGlossaryTerm({ ...editingTerm, updatedAt: nowIso() });
                  setEditingTerm(null);
                }
              }}
            >
              Save Term
            </button>
          </>
        }
      >
        {editingTerm && (
          <div className="stack-md">
            <div className="field"><label>Term Name</label><input className="input" value={editingTerm.name} onChange={(e) => setEditingTerm({ ...editingTerm, name: e.target.value })} /></div>
            <div className="grid-2">
              <div className="field">
                <label>Domain</label>
                <select className="select" value={editingTerm.domainId} onChange={(e) => setEditingTerm({ ...editingTerm, domainId: e.target.value })}>
                  {workspace.cdgc.domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Status</label>
                <select className="select" value={editingTerm.status} onChange={(e) => setEditingTerm({ ...editingTerm, status: e.target.value as GlossaryTerm['status'] })}>
                  <option value="draft">Draft</option>
                  <option value="approved">Approved</option>
                  <option value="deprecated">Deprecated</option>
                </select>
              </div>
            </div>
            <div className="field"><label>Definition</label><textarea className="textarea" rows={3} value={editingTerm.definition} onChange={(e) => setEditingTerm({ ...editingTerm, definition: e.target.value })} /></div>
            <div className="field">
              <label>Synonyms (comma-separated)</label>
              <input className="input" value={editingTerm.synonyms.join(', ')} onChange={(e) => setEditingTerm({ ...editingTerm, synonyms: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} />
            </div>
            <div className="field">
              <label>Bound Technical Assets ({editingTerm.linkedAssetIds.length})</label>
              <div className="panel" style={{ maxHeight: 200, overflowY: 'auto', boxShadow: 'none', padding: 8 }}>
                {linkableAssets.map((a) => {
                  const checked = editingTerm.linkedAssetIds.includes(a.id);
                  return (
                    <label key={a.id} className="flex-row text-xs" style={{ padding: '4px 0', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setEditingTerm({
                            ...editingTerm,
                            linkedAssetIds: checked
                              ? editingTerm.linkedAssetIds.filter((id) => id !== a.id)
                              : [...editingTerm.linkedAssetIds, a.id],
                          })
                        }
                      />
                      <span className="mono">{a.qualifiedName}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <Modal
        open={domOpen}
        onClose={() => setDomOpen(false)}
        maxWidth={440}
        title="Create Governance Domain"
        footer={
          <>
            <button className="btn" onClick={() => setDomOpen(false)}>Cancel</button>
            <button
              className="btn btn-cdgc"
              onClick={() => {
                if (newDom.name.trim()) {
                  upsertDomain({ ...newDom, id: makeId('dom'), code: (newDom.code || newDom.name.slice(0, 3)).toUpperCase() });
                  setNewDom({ id: '', name: '', code: '', description: '', color: '#0f766e' });
                  setDomOpen(false);
                }
              }}
            >
              Create Domain
            </button>
          </>
        }
      >
        <div className="stack-md">
          <div className="field"><label>Domain Name</label><input className="input" value={newDom.name} onChange={(e) => setNewDom({ ...newDom, name: e.target.value })} /></div>
          <div className="field"><label>Code</label><input className="input mono" value={newDom.code} onChange={(e) => setNewDom({ ...newDom, code: e.target.value })} maxLength={6} /></div>
          <div className="field"><label>Description</label><textarea className="textarea" rows={2} value={newDom.description} onChange={(e) => setNewDom({ ...newDom, description: e.target.value })} /></div>
        </div>
      </Modal>
    </div>
  );
}
