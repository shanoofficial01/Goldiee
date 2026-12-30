import { useState } from 'react';
import { CheckCircle2, PlugZap, Plus } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { CdiConnection } from '../../types/goldiee';
import { formatShortTime, makeId, nowIso } from '../../engine/utils';
import { Modal, StatusBadge } from '../../components/ui';

export function CdiConnectionsPage() {
  const { workspace, upsertConnection, notify } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CdiConnection>({
    id: '',
    name: '',
    connectorType: 'CSV_SQLite',
    hostLabel: 'workspace.db',
    databaseName: 'goldiee_local',
    tables: [],
    status: 'connected',
    lastTestedAt: nowIso(),
  });

  if (!workspace) return null;

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <PlugZap size={19} color="#c2410c" /> Connections &amp; Source Profiles
          </h1>
          <p className="page-subtitle">Manage local CSV database connections and enterprise connector profiles feeding CDI mappings.</p>
        </div>
        <button className="btn btn-cdi" onClick={() => setOpen(true)}><Plus size={13} /> New Connection</button>
      </div>

      <div className="grid-2">
        {workspace.cdi.connections.map((c) => (
          <div key={c.id} className="panel">
            <div className="panel-header">
              <div>
                <div className="panel-title">{c.name}</div>
                <div className="text-xs muted mono">{c.hostLabel} / {c.databaseName}</div>
              </div>
              <StatusBadge label={c.status} tone={c.status === 'connected' ? 'success' : 'warn'} />
            </div>
            <div className="panel-body stack-sm">
              <div className="flex-between">
                <StatusBadge label={c.connectorType} tone="orange" />
                <span className="text-xs muted">Tested {formatShortTime(c.lastTestedAt)}</span>
              </div>
              <div className="flex-row flex-wrap" style={{ gap: 4 }}>
                {c.tables.map((t) => <span key={t} className="badge badge-neutral mono">{t}</span>)}
              </div>
              <div style={{ paddingTop: 6 }}>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    upsertConnection({ ...c, lastTestedAt: nowIso(), status: 'connected' });
                    notify('success', `Connection "${c.name}" verified`, `${c.tables.length} object(s) reachable.`);
                  }}
                >
                  <CheckCircle2 size={12} /> Test Connection
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        maxWidth={480}
        title="Add Connector Profile"
        footer={
          <>
            <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
            <button
              className="btn btn-cdi"
              onClick={() => {
                if (!draft.name.trim()) return;
                upsertConnection({ ...draft, id: makeId('conn'), lastTestedAt: nowIso(), tables: Object.keys(workspace.tables) });
                setOpen(false);
              }}
            >
              Save Connection
            </button>
          </>
        }
      >
        <div className="stack-md">
          <div className="field"><label>Connection Name</label><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Snowflake Curated Mart" /></div>
          <div className="field">
            <label>Connector Type</label>
            <select className="select" value={draft.connectorType} onChange={(e) => setDraft({ ...draft, connectorType: e.target.value as CdiConnection['connectorType'] })}>
              <option value="CSV_SQLite">CSV Local SQLite</option>
              <option value="SAP_ERP">SAP ERP</option>
              <option value="Ariba_Network">Ariba Network</option>
              <option value="Salesforce_CRM">Salesforce CRM</option>
              <option value="MDM_Ingress">MDM Ingress</option>
              <option value="Curated_Warehouse">Curated Warehouse</option>
            </select>
          </div>
          <div className="grid-2">
            <div className="field"><label>Host / Endpoint</label><input className="input mono" value={draft.hostLabel} onChange={(e) => setDraft({ ...draft, hostLabel: e.target.value })} /></div>
            <div className="field"><label>Database / Schema</label><input className="input mono" value={draft.databaseName} onChange={(e) => setDraft({ ...draft, databaseName: e.target.value })} /></div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
