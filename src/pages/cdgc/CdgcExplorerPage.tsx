import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, Network, RefreshCw, Tag } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { CatalogAsset } from '../../types/goldiee';
import { Drawer, ScoreBar, StatusBadge, trustTone } from '../../components/ui';

export function CdgcExplorerPage() {
  const { workspace, updateCatalogAsset, triggerCatalogSync } = useWorkspace();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const [query, setQuery] = useState(params.get('q') ?? '');
  const [typeFilter, setTypeFilter] = useState('all');
  const [domainFilter, setDomainFilter] = useState('all');
  const [cdeOnly, setCdeOnly] = useState(false);
  const [classFilter, setClassFilter] = useState('all');
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (!workspace) return [];
    const q = query.trim().toLowerCase();
    return workspace.cdgc.assets.filter((a) => {
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (domainFilter !== 'all' && a.domainId !== domainFilter) return false;
      if (cdeOnly && !a.isCde) return false;
      if (classFilter !== 'all' && !a.classifications.includes(classFilter)) return false;
      if (!q) return true;
      return `${a.name} ${a.qualifiedName} ${a.description}`.toLowerCase().includes(q);
    });
  }, [workspace, query, typeFilter, domainFilter, cdeOnly, classFilter]);

  if (!workspace) return null;

  const selectedAsset: CatalogAsset | undefined = workspace.cdgc.assets.find((a) => a.id === selectedAssetId);
  const domainMap = new Map(workspace.cdgc.domains.map((d) => [d.id, d]));
  const stkMap = new Map(workspace.cdgc.stakeholders.map((s) => [s.id, s]));

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <BookOpen size={19} color="#0f766e" /> Catalog &amp; Asset Explorer
          </h1>
          <p className="page-subtitle">Browse synchronized CSV tables, columns, MDM entities, CDI mappings, and CDQ rule sets with governance tags.</p>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={() => navigate('/cdgc/lineage')}>
            <Network size={13} /> Open Lineage Graph
          </button>
          <button className="btn btn-cdgc" onClick={triggerCatalogSync}>
            <RefreshCw size={13} /> Sync Metadata from Modules
          </button>
        </div>
      </div>

      <div className="split-sidebar">
        <div className="panel">
          <div className="panel-header"><span className="panel-title">Catalog Facets</span></div>
          <div className="panel-body stack-md">
            <div className="field">
              <label>Search Assets</label>
              <input className="input" placeholder="table, column, entity..." value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <div className="field">
              <label>Asset Type</label>
              <select className="select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="all">All Types ({workspace.cdgc.assets.length})</option>
                <option value="csv_table">CSV Tables</option>
                <option value="target_table">Curated Targets</option>
                <option value="column">Columns</option>
                <option value="mdm_entity">MDM Entities</option>
                <option value="mdm_attribute">MDM Attributes</option>
                <option value="cdi_mapping">CDI Mappings</option>
                <option value="cdq_ruleset">CDQ Rule Sets</option>
              </select>
            </div>
            <div className="field">
              <label>Governance Domain</label>
              <select className="select" value={domainFilter} onChange={(e) => setDomainFilter(e.target.value)}>
                <option value="all">All Domains</option>
                {workspace.cdgc.domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Classification Policy</label>
              <select className="select" value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
                <option value="all">All Classifications</option>
                {workspace.cdgc.classificationPolicies.map((p) => <option key={p.id} value={p.code}>{p.code} — {p.name}</option>)}
              </select>
            </div>
            <label className="flex-row text-xs fw-600" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={cdeOnly} onChange={(e) => setCdeOnly(e.target.checked)} />
              Show Critical Data Elements (CDE) only
            </label>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Indexed Assets ({filtered.length})</span>
          </div>
          <div className="panel-body flush" style={{ maxHeight: 620, overflowY: 'auto' }}>
            {filtered.length === 0 ? (
              <div className="empty-state">No catalog assets match your filters.</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr><th>Asset</th><th>Type</th><th>Domain</th><th>Tags</th><th>Quality / Trust</th><th>Owner</th></tr>
                </thead>
                <tbody>
                  {filtered.map((a) => (
                    <tr key={a.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedAssetId(a.id)}>
                      <td>
                        <div className="fw-600">{a.name}</div>
                        <div className="text-xs muted mono">{a.qualifiedName}</div>
                      </td>
                      <td><StatusBadge label={a.type} tone={a.type.startsWith('mdm') ? 'info' : a.type.startsWith('cdi') ? 'orange' : a.type.startsWith('cdq') ? 'rose' : 'teal'} /></td>
                      <td className="text-xs">{a.domainId ? domainMap.get(a.domainId)?.name ?? a.domainId : '—'}</td>
                      <td>
                        <div className="flex-row flex-wrap" style={{ gap: 3 }}>
                          {a.isCde && <StatusBadge label="CDE" tone="teal" />}
                          {a.classifications.map((c) => <StatusBadge key={c} label={c} tone="rose" />)}
                        </div>
                      </td>
                      <td style={{ width: 130 }}>
                        {a.qualityScore !== undefined ? <ScoreBar value={a.qualityScore} /> : <span className="muted text-xs">—</span>}
                      </td>
                      <td className="text-xs">{a.ownerId ? stkMap.get(a.ownerId)?.name ?? '—' : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <Drawer
        open={Boolean(selectedAsset)}
        onClose={() => setSelectedAssetId(null)}
        title={selectedAsset?.name ?? ''}
        subtitle={selectedAsset?.qualifiedName}
        footer={
          selectedAsset && (
            <button
              className="btn btn-cdgc btn-sm"
              onClick={() => navigate(`/cdgc/lineage?col=${encodeURIComponent(selectedAsset.name)}`)}
            >
              <Network size={12} /> Trace in Lineage
            </button>
          )
        }
      >
        {selectedAsset && (
          <div className="stack-md">
            <div className="flex-row flex-wrap">
              <StatusBadge label={selectedAsset.type} tone="teal" />
              {selectedAsset.isCde && <StatusBadge label="Critical Data Element" tone="info" />}
              {selectedAsset.qualityScore !== undefined && (
                <StatusBadge label={`Score ${selectedAsset.qualityScore}%`} tone={trustTone(selectedAsset.qualityScore)} />
              )}
            </div>
            <div className="field">
              <label>Description</label>
              <textarea
                className="textarea"
                rows={3}
                value={selectedAsset.description}
                onChange={(e) => updateCatalogAsset(selectedAsset.id, { description: e.target.value })}
              />
            </div>
            <div className="grid-2">
              <div className="field">
                <label>Domain</label>
                <select
                  className="select"
                  value={selectedAsset.domainId ?? ''}
                  onChange={(e) => updateCatalogAsset(selectedAsset.id, { domainId: e.target.value || undefined })}
                >
                  <option value="">Unassigned</option>
                  {workspace.cdgc.domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Data Owner</label>
                <select
                  className="select"
                  value={selectedAsset.ownerId ?? ''}
                  onChange={(e) => updateCatalogAsset(selectedAsset.id, { ownerId: e.target.value || undefined })}
                >
                  <option value="">Unassigned</option>
                  {workspace.cdgc.stakeholders.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            </div>
            <label className="flex-row text-xs fw-600" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={selectedAsset.isCde}
                onChange={(e) => updateCatalogAsset(selectedAsset.id, { isCde: e.target.checked })}
              />
              Tag as Critical Data Element (CDE)
            </label>
            <div className="panel" style={{ boxShadow: 'none' }}>
              <div className="panel-header"><span className="panel-title"><Tag size={12} /> Classifications &amp; Metadata</span></div>
              <div className="panel-body stack-sm">
                <div className="flex-row flex-wrap">
                  {selectedAsset.classifications.length === 0 ? (
                    <span className="text-xs muted">No classification tags applied yet.</span>
                  ) : (
                    selectedAsset.classifications.map((c) => <StatusBadge key={c} label={c} tone="rose" />)
                  )}
                </div>
                <table className="data-table">
                  <tbody>
                    {Object.entries(selectedAsset.metadata).map(([k, v]) => (
                      <tr key={k}>
                        <td className="mono fw-600">{k}</td>
                        <td className="mono text-xs">{String(v ?? '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
