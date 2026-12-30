import { useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { Stakeholder } from '../../types/goldiee';
import { makeId } from '../../engine/utils';
import { Modal, StatusBadge } from '../../components/ui';

export function CdgcStakeholdersPage() {
  const { workspace, upsertStakeholder, updateCatalogAsset } = useWorkspace();
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<Stakeholder>({
    id: '',
    name: '',
    email: '',
    role: 'Business Steward',
    department: '',
  });

  if (!workspace) return null;

  const governedAssets = workspace.cdgc.assets.filter((a) => a.type === 'mdm_entity' || a.type === 'csv_table' || a.type === 'target_table');

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Users size={19} color="#0f766e" /> Stakeholders, Ownership &amp; Stewardship
          </h1>
          <p className="page-subtitle">Manage governance roles and assign Data Owners and Stewards directly to tables and MDM entities.</p>
        </div>
        <button
          className="btn btn-cdgc"
          onClick={() => {
            setDraft({ id: '', name: '', email: '', role: 'Business Steward', department: 'Data Operations' });
            setModalOpen(true);
          }}
        >
          <Plus size={13} /> Add Stakeholder
        </button>
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Stakeholder Directory ({workspace.cdgc.stakeholders.length})</span></div>
        <div className="panel-body flush">
          <table className="data-table">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th></tr></thead>
            <tbody>
              {workspace.cdgc.stakeholders.map((s) => (
                <tr key={s.id}>
                  <td className="fw-600">{s.name}</td>
                  <td className="mono text-xs">{s.email}</td>
                  <td><StatusBadge label={s.role} tone="teal" /></td>
                  <td>{s.department}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Asset Ownership &amp; Stewardship Matrix</span></div>
        <div className="panel-body flush">
          <table className="data-table">
            <thead><tr><th>Asset</th><th>Type</th><th>Data Owner</th><th>Business Steward</th></tr></thead>
            <tbody>
              {governedAssets.map((a) => (
                <tr key={a.id}>
                  <td className="mono fw-600">{a.qualifiedName}</td>
                  <td><StatusBadge label={a.type} tone="neutral" /></td>
                  <td>
                    <select
                      className="select"
                      style={{ width: 200, height: 26 }}
                      value={a.ownerId ?? ''}
                      onChange={(e) => updateCatalogAsset(a.id, { ownerId: e.target.value || undefined })}
                    >
                      <option value="">Unassigned</option>
                      {workspace.cdgc.stakeholders.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
                    </select>
                  </td>
                  <td>
                    <select
                      className="select"
                      style={{ width: 200, height: 26 }}
                      value={a.stewardId ?? ''}
                      onChange={(e) => updateCatalogAsset(a.id, { stewardId: e.target.value || undefined })}
                    >
                      <option value="">Unassigned</option>
                      {workspace.cdgc.stakeholders.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidth={460}
        title="Add Governance Stakeholder"
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button
              className="btn btn-cdgc"
              onClick={() => {
                if (draft.name.trim() && draft.email.trim()) {
                  upsertStakeholder({ ...draft, id: makeId('stk') });
                  setModalOpen(false);
                }
              }}
            >
              Save Stakeholder
            </button>
          </>
        }
      >
        <div className="stack-md">
          <div className="field"><label>Full Name</label><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
          <div className="field"><label>Email</label><input className="input" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></div>
          <div className="grid-2">
            <div className="field">
              <label>Role</label>
              <select className="select" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as Stakeholder['role'] })}>
                <option value="Data Owner">Data Owner</option>
                <option value="Business Steward">Business Steward</option>
                <option value="Technical Steward">Technical Steward</option>
                <option value="Governance Lead">Governance Lead</option>
              </select>
            </div>
            <div className="field"><label>Department</label><input className="input" value={draft.department} onChange={(e) => setDraft({ ...draft, department: e.target.value })} /></div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
