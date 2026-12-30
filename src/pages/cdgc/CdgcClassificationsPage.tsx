import { useState } from 'react';
import { Plus, ScanSearch, Tags } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { ClassificationPolicy } from '../../types/goldiee';
import { makeId } from '../../engine/utils';
import { Modal, StatusBadge } from '../../components/ui';

export function CdgcClassificationsPage() {
  const { workspace, updateCatalogAsset, upsertClassificationPolicy, runAutoClassificationScan } = useWorkspace();
  const [polOpen, setPolOpen] = useState(false);
  const [draft, setDraft] = useState<ClassificationPolicy>({
    id: '',
    name: '',
    code: '',
    description: '',
    sensitivity: 'confidential',
    columnPattern: '',
    valuePattern: '',
    color: '#be123c',
    enabled: true,
  });

  if (!workspace) return null;

  const cdeAssets = workspace.cdgc.assets.filter((a) => a.isCde);
  const classifiedAssets = workspace.cdgc.assets.filter((a) => a.classifications.length > 0);

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Tags size={19} color="#0f766e" /> CDE Management &amp; Classification Policies
          </h1>
          <p className="page-subtitle">Govern Critical Data Elements and run automated pattern-based sensitivity scans across columns and MDM fields.</p>
        </div>
        <div className="page-actions">
          <button
            className="btn"
            onClick={() => {
              setDraft({ id: '', name: '', code: '', description: '', sensitivity: 'confidential', columnPattern: '', valuePattern: '', color: '#be123c', enabled: true });
              setPolOpen(true);
            }}
          >
            <Plus size={13} /> New Policy
          </button>
          <button className="btn btn-cdgc" onClick={runAutoClassificationScan}>
            <ScanSearch size={13} /> Run Auto-Classification Scan
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Classification Policies ({workspace.cdgc.classificationPolicies.length})</span></div>
        <div className="panel-body flush">
          <table className="data-table">
            <thead><tr><th>Enabled</th><th>Code</th><th>Policy Name</th><th>Sensitivity</th><th>Column Regex</th><th>Value Regex</th></tr></thead>
            <tbody>
              {workspace.cdgc.classificationPolicies.map((p) => (
                <tr key={p.id}>
                  <td>
                    <input type="checkbox" checked={p.enabled} onChange={(e) => upsertClassificationPolicy({ ...p, enabled: e.target.checked })} />
                  </td>
                  <td className="mono fw-600">{p.code}</td>
                  <td>{p.name}</td>
                  <td><StatusBadge label={p.sensitivity} tone={p.sensitivity === 'restricted' ? 'error' : p.sensitivity === 'confidential' ? 'orange' : 'info'} /></td>
                  <td className="mono text-xs">{p.columnPattern}</td>
                  <td className="mono text-xs">{p.valuePattern || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="split-2">
        <div className="panel">
          <div className="panel-header"><span className="panel-title">Critical Data Elements ({cdeAssets.length})</span></div>
          <div className="panel-body flush" style={{ maxHeight: 420, overflowY: 'auto' }}>
            <table className="data-table">
              <thead><tr><th>Asset</th><th>Type</th><th>Classifications</th><th>Action</th></tr></thead>
              <tbody>
                {cdeAssets.map((a) => (
                  <tr key={a.id}>
                    <td className="mono text-xs fw-600">{a.qualifiedName}</td>
                    <td><StatusBadge label={a.type} tone="neutral" /></td>
                    <td>
                      <div className="flex-row flex-wrap" style={{ gap: 3 }}>
                        {a.classifications.map((c) => <StatusBadge key={c} label={c} tone="rose" />)}
                      </div>
                    </td>
                    <td>
                      <button className="btn btn-ghost btn-sm" onClick={() => updateCatalogAsset(a.id, { isCde: false })}>Remove CDE</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header"><span className="panel-title">Classified Technical Assets ({classifiedAssets.length})</span></div>
          <div className="panel-body flush" style={{ maxHeight: 420, overflowY: 'auto' }}>
            <table className="data-table">
              <thead><tr><th>Asset</th><th>Tags</th><th>Promote</th></tr></thead>
              <tbody>
                {classifiedAssets.map((a) => (
                  <tr key={a.id}>
                    <td className="mono text-xs">{a.qualifiedName}</td>
                    <td>
                      <div className="flex-row flex-wrap" style={{ gap: 3 }}>
                        {a.classifications.map((c) => <StatusBadge key={c} label={c} tone="rose" />)}
                      </div>
                    </td>
                    <td>
                      {!a.isCde ? (
                        <button className="btn btn-sm" onClick={() => updateCatalogAsset(a.id, { isCde: true })}>Mark CDE</button>
                      ) : (
                        <StatusBadge label="CDE" tone="teal" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <Modal
        open={polOpen}
        onClose={() => setPolOpen(false)}
        maxWidth={500}
        title="New Classification Policy"
        footer={
          <>
            <button className="btn" onClick={() => setPolOpen(false)}>Cancel</button>
            <button
              className="btn btn-cdgc"
              onClick={() => {
                if (draft.code.trim() && draft.columnPattern.trim()) {
                  upsertClassificationPolicy({ ...draft, id: makeId('pol'), code: draft.code.toUpperCase() });
                  setPolOpen(false);
                }
              }}
            >
              Save Policy
            </button>
          </>
        }
      >
        <div className="stack-md">
          <div className="grid-2">
            <div className="field"><label>Code</label><input className="input mono" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} placeholder="PII_ADDR" /></div>
            <div className="field"><label>Policy Name</label><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Street / City PII" /></div>
          </div>
          <div className="grid-2">
            <div className="field">
              <label>Sensitivity</label>
              <select className="select" value={draft.sensitivity} onChange={(e) => setDraft({ ...draft, sensitivity: e.target.value as ClassificationPolicy['sensitivity'] })}>
                <option value="restricted">Restricted</option>
                <option value="confidential">Confidential</option>
                <option value="internal">Internal</option>
                <option value="public">Public</option>
              </select>
            </div>
            <div className="field"><label>Column Name Regex</label><input className="input mono" value={draft.columnPattern} onChange={(e) => setDraft({ ...draft, columnPattern: e.target.value })} placeholder="postal|city|address" /></div>
          </div>
          <div className="field"><label>Value Regex (optional)</label><input className="input mono" value={draft.valuePattern ?? ''} onChange={(e) => setDraft({ ...draft, valuePattern: e.target.value })} /></div>
        </div>
      </Modal>
    </div>
  );
}
