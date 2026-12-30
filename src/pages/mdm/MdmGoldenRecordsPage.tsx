import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, History, Layers, RotateCcw, Scissors, ShieldCheck, Split } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import { previewUnmerge } from '../../engine/mdmEngine';
import { formatShortTime } from '../../engine/utils';
import type { GoldenRecord } from '../../types/goldiee';
import { Modal, ScoreBar, StatusBadge, trustTone } from '../../components/ui';

export function MdmGoldenRecordsPage() {
  const { workspace, executeUnmerge, rollbackUnmerge } = useWorkspace();
  const [params, setParams] = useSearchParams();

  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(params.get('id') ?? '');
  const [detailTab, setDetailTab] = useState<'record' | 'crosswalks' | 'history'>('record');

  // Unmerge modal state
  const [unmergeOpen, setUnmergeOpen] = useState(false);
  const [unmergeMode, setUnmergeMode] = useState<'selective' | 'full'>('selective');
  const [detachIds, setDetachIds] = useState<string[]>([]);
  const [unmergeReason, setUnmergeReason] = useState('');
  const [addDoNotMatch, setAddDoNotMatch] = useState(true);

  const goldenList = useMemo(() => {
    if (!workspace) return [];
    const q = search.trim().toLowerCase();
    return workspace.mdm.goldenRecords.filter((g) => {
      if (entityFilter !== 'all' && g.entityId !== entityFilter) return false;
      if (statusFilter !== 'all' && g.status !== statusFilter) return false;
      if (!q) return true;
      const blob = `${g.goldenId} ${Object.values(g.resolvedAttributes).join(' ')}`.toLowerCase();
      return blob.includes(q);
    });
  }, [workspace, entityFilter, statusFilter, search]);

  useEffect(() => {
    const qId = params.get('id');
    if (qId && workspace?.mdm.goldenRecords.some((g) => g.goldenId === qId)) {
      setSelectedId(qId);
    } else if (!selectedId && goldenList.length > 0) {
      const flagged = goldenList.find((g) => g.status === 'false_merge_alert');
      setSelectedId(flagged?.goldenId ?? goldenList[0].goldenId);
    }
  }, [params, workspace, goldenList, selectedId]);

  const activeRecord: GoldenRecord | undefined = workspace?.mdm.goldenRecords.find((g) => g.goldenId === selectedId);
  const activeEntity = workspace?.mdm.entities.find((e) => e.id === activeRecord?.entityId);

  const clusterXrefs = useMemo(() => {
    if (!workspace || !activeRecord) return [];
    return activeRecord.xrefIds
      .map((id) => workspace.mdm.xrefs.find((x) => x.xrefId === id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [workspace, activeRecord]);

  const mergeEvents = useMemo(() => {
    if (!workspace || !activeRecord) return [];
    return workspace.mdm.mergeEvents.filter(
      (m) => m.survivorGoldenId === activeRecord.goldenId || m.victimGoldenId === activeRecord.goldenId
    );
  }, [workspace, activeRecord]);

  const unmergeEvents = useMemo(() => {
    if (!workspace) return [];
    if (!activeRecord) return workspace.mdm.unmergeEvents;
    return workspace.mdm.unmergeEvents.filter(
      (u) => u.originalGoldenId === activeRecord.goldenId || u.resultingGoldenIds.includes(activeRecord.goldenId)
    );
  }, [workspace, activeRecord]);

  const relatedExceptions = useMemo(() => {
    if (!workspace || !activeRecord) return [];
    const keys = new Set(clusterXrefs.map((x) => x.sourceKey));
    return workspace.cdq.exceptions.filter((e) => e.sourceKey && keys.has(e.sourceKey));
  }, [workspace, activeRecord, clusterXrefs]);

  const livePreview = useMemo(() => {
    if (!unmergeOpen || !workspace || !activeRecord || clusterXrefs.length <= 1) return null;
    try {
      const chosen = unmergeMode === 'full' ? clusterXrefs.slice(1).map((x) => x.xrefId) : detachIds;
      if (unmergeMode === 'selective' && (chosen.length === 0 || chosen.length >= clusterXrefs.length)) {
        return null;
      }
      return previewUnmerge(workspace.mdm, activeRecord.goldenId, unmergeMode, chosen);
    } catch {
      return null;
    }
  }, [unmergeOpen, workspace, activeRecord, clusterXrefs, unmergeMode, detachIds]);

  if (!workspace) return null;

  const srcMap = new Map(workspace.mdm.sourceSystems.map((s) => [s.id, s]));

  const displayName = (g: GoldenRecord) =>
    String(g.resolvedAttributes.supplier_name ?? g.resolvedAttributes.company_name ?? g.resolvedAttributes.product_name ?? g.goldenId);

  const openUnmergeDialog = (mode: 'selective' | 'full', preselectXref?: string) => {
    setUnmergeMode(mode);
    if (preselectXref) {
      setDetachIds([preselectXref]);
    } else if (clusterXrefs.length > 1) {
      const suspect = clusterXrefs.find((x) => x.sourceKey === 'ARB-2099') ?? clusterXrefs[clusterXrefs.length - 1];
      setDetachIds([suspect.xrefId]);
    }
    setUnmergeReason(
      activeRecord?.status === 'false_merge_alert'
        ? 'Distinct legal subsidiary (separate EIN/tax ID) mistakenly consolidated by fuzzy match.'
        : 'Steward-initiated false-merge recovery split.'
    );
    setAddDoNotMatch(true);
    setUnmergeOpen(true);
  };

  const confirmUnmerge = () => {
    if (!activeRecord) return;
    const ids = executeUnmerge(activeRecord.goldenId, unmergeMode, detachIds, {
      reason: unmergeReason,
      addDoNotMatch,
    });
    setUnmergeOpen(false);
    if (ids[0]) {
      setSelectedId(ids[0]);
      setParams({ id: ids[0] });
      setDetailTab('history');
    }
  };

  const toggleDetach = (xrefId: string) => {
    setDetachIds((prev) => (prev.includes(xrefId) ? prev.filter((id) => id !== xrefId) : [...prev, xrefId]));
  };

  const statusToneFor = (s: GoldenRecord['status']) => {
    if (s === 'false_merge_alert') return 'error' as const;
    if (s === 'review_flagged') return 'warn' as const;
    if (s === 'unmerged') return 'info' as const;
    return 'success' as const;
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Layers size={19} color="#6440a2" /> Golden Records &amp; Unmerge Recovery
          </h1>
          <p className="page-subtitle">
            Browse consolidated master records rendered by your Page Builder layout, inspect field provenance, and safely recover from false merges.
          </p>
        </div>
        <div className="page-actions">
          <span className="badge badge-info">
            {workspace.mdm.doNotMatchPairs.length} Do-Not-Match guard(s)
          </span>
          <span className="badge badge-neutral">
            {workspace.mdm.unmergeEvents.length} unmerge event(s)
          </span>
        </div>
      </div>

      {workspace.mdm.goldenRecords.length === 0 ? (
        <div className="panel">
          <div className="empty-state">
            <div className="empty-icon-circle" style={{ background: '#efe6fa', color: '#6440a2' }}>
              <Layers size={24} />
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16, color: 'var(--text-primary)' }}>
              No Golden Records Yet — Let&apos;s Build Some!
            </div>
            <p className="text-xs muted" style={{ maxWidth: 480 }}>
              Start by creating an MDM Entity (like <code>Supplier</code>), registering a Source System, and clicking <strong>Ingest CSV Table → MDM</strong> in Sources &amp; Ingest. Then match, merge, and practice safe unmerge recovery right here!
            </p>
            <div className="flex-row flex-wrap" style={{ justifyContent: 'center' }}>
              <Link to="/mdm/entities" className="btn btn-primary btn-sm">
                1. Create Entity
              </Link>
              <Link to="/mdm/sources" className="btn btn-sm">
                2. Register Source &amp; Ingest
              </Link>
              <Link to="/guide" className="btn btn-sm">
                Read MDM Guide
              </Link>
            </div>
          </div>
        </div>
      ) : (
      <div className="split-wide-right">
        {/* Left List Pane */}
        <div className="panel">
          <div className="panel-header" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <input
              className="input"
              placeholder="Search golden ID, name, tax ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="grid-2" style={{ gap: 6 }}>
              <select className="select" value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)}>
                <option value="all">All Entities</option>
                {workspace.mdm.entities.map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
              <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">All Statuses</option>
                <option value="false_merge_alert">False Merge Alert</option>
                <option value="active">Active</option>
                <option value="unmerged">Unmerged</option>
              </select>
            </div>
          </div>
          <div className="panel-body flush" style={{ maxHeight: 620, overflowY: 'auto' }}>
            {goldenList.length === 0 ? (
              <div className="empty-state">No matching golden records.</div>
            ) : (
              goldenList.map((g) => (
                <div
                  key={g.goldenId}
                  className={`list-row${selectedId === g.goldenId ? ' active' : ''}`}
                  style={g.status === 'false_merge_alert' ? { boxShadow: selectedId === g.goldenId ? 'inset 3px 0 0 #9d174d' : 'inset 3px 0 0 #c0267a' } : undefined}
                  onClick={() => {
                    setSelectedId(g.goldenId);
                    setParams({ id: g.goldenId });
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="flex-row" style={{ gap: 6 }}>
                      <span className="mono text-xs fw-600" style={{ color: 'var(--accent-mdm)' }}>{g.goldenId}</span>
                      {g.status === 'false_merge_alert' && <StatusBadge label="False Merge" tone="error" />}
                      {g.status === 'unmerged' && <StatusBadge label="Unmerged" tone="info" />}
                    </div>
                    <div className="fw-600" style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {displayName(g)}
                    </div>
                    <div className="text-xs muted">
                      {g.xrefIds.length} XREF(s) · Trust {g.overallTrust}% · v{g.version}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Detail & Unmerge Workbench */}
        {activeRecord && activeEntity ? (
          <div className="stack-md">
            {activeRecord.status === 'false_merge_alert' && (
              <div className="banner banner-error">
                <AlertTriangle size={18} style={{ marginTop: 1, flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <div className="fw-600">Suspected False Merge Alert on {activeRecord.goldenId}</div>
                  <div className="text-xs" style={{ marginTop: 2 }}>{activeRecord.flagReason}</div>
                </div>
                <button
                  className="btn btn-sm btn-danger"
                  onClick={() => openUnmergeDialog('selective', 'XRF-ARB-2099')}
                >
                  <Scissors size={12} /> Detach Suspect Record
                </button>
              </div>
            )}

            <div className="panel">
              <div className="panel-header">
                <div>
                  <div className="flex-row flex-wrap" style={{ gap: 8 }}>
                    <span className="mono text-xs badge badge-neutral">{activeRecord.goldenId}</span>
                    <span style={{ fontSize: 15, fontWeight: 700 }}>{displayName(activeRecord)}</span>
                    <StatusBadge label={activeRecord.status.replace(/_/g, ' ')} tone={statusToneFor(activeRecord.status)} />
                    <StatusBadge label={`Trust ${activeRecord.overallTrust}%`} tone={trustTone(activeRecord.overallTrust)} />
                  </div>
                  <div className="text-xs muted" style={{ marginTop: 3 }}>
                    Entity: {activeEntity.name} · {clusterXrefs.length} contributing source record(s) · Version {activeRecord.version} · Updated {formatShortTime(activeRecord.updatedAt)}
                  </div>
                </div>
                <div className="flex-row flex-wrap">
                  <button
                    className="btn btn-sm"
                    disabled={clusterXrefs.length <= 1}
                    onClick={() => openUnmergeDialog('selective')}
                  >
                    <Scissors size={12} /> Selective Unmerge
                  </button>
                  <button
                    className="btn btn-sm btn-danger-outline"
                    disabled={clusterXrefs.length <= 1}
                    onClick={() => openUnmergeDialog('full')}
                  >
                    <Split size={12} /> Full Unmerge
                  </button>
                </div>
              </div>

              <div className="tabs">
                <button className={`tab-btn${detailTab === 'record' ? ' active' : ''}`} onClick={() => setDetailTab('record')}>
                  Golden Record
                </button>
                <button className={`tab-btn${detailTab === 'crosswalks' ? ' active' : ''}`} onClick={() => setDetailTab('crosswalks')}>
                  Crosswalks ({clusterXrefs.length})
                </button>
                <button className={`tab-btn${detailTab === 'history' ? ' active' : ''}`} onClick={() => setDetailTab('history')}>
                  <History size={13} /> Audit &amp; Unmerge ({mergeEvents.length + unmergeEvents.length})
                </button>
              </div>

              {detailTab === 'record' && (
                <div className="panel-body stack-md">
                  {activeEntity.layout.sections.map((sec) => (
                    <div key={sec.id} className="panel" style={{ boxShadow: 'none' }}>
                      <div className="panel-header" style={{ padding: '7px 12px' }}>
                        <span className="panel-title" style={{ fontSize: 12 }}>{sec.title}</span>
                      </div>
                      <div
                        className="panel-body"
                        style={{
                          display: 'grid',
                          gridTemplateColumns: sec.columns === 2 ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
                          gap: 12,
                        }}
                      >
                        {sec.fields.map((fname) => {
                          const attr = activeEntity.attributes.find((a) => a.name === fname);
                          const val = activeRecord.resolvedAttributes[fname];
                          const prov = activeRecord.fieldProvenance[fname];
                          return (
                            <div key={fname} style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: 6 }}>
                              <div className="flex-between">
                                <span className="text-xs muted fw-600">{attr?.label ?? fname}</span>
                                {activeEntity.layout.showTrustBadges && prov && (
                                  <div className="flex-row" style={{ gap: 4 }}>
                                    <span className="badge badge-neutral mono" style={{ fontSize: 9.5 }}>{prov.winningSourceCode}</span>
                                    <StatusBadge label={`${prov.effectiveTrust}%`} tone={trustTone(prov.effectiveTrust)} />
                                  </div>
                                )}
                              </div>
                              <div className="fw-600" style={{ marginTop: 3, fontSize: 13 }}>
                                {val === null || val === undefined ? <span className="muted">—</span> : String(val)}
                              </div>
                              {activeEntity.layout.showProvenance && prov && (
                                <div className="text-xs muted" style={{ marginTop: 2 }}>
                                  Rule: <span className="mono">{prov.strategyUsed}</span> · from {prov.winningXrefId}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {activeEntity.layout.relatedPanels.quality_exceptions && relatedExceptions.length > 0 && (
                    <div className="panel" style={{ boxShadow: 'none' }}>
                      <div className="panel-header" style={{ padding: '7px 12px' }}>
                        <span className="panel-title">Related CDQ Quality Exceptions ({relatedExceptions.length})</span>
                      </div>
                      <div className="panel-body flush">
                        <table className="data-table">
                          <thead>
                            <tr><th>Source Key</th><th>Rule</th><th>Column</th><th>Value</th><th>Severity</th></tr>
                          </thead>
                          <tbody>
                            {relatedExceptions.map((ex) => (
                              <tr key={ex.id}>
                                <td className="mono">{ex.sourceKey}</td>
                                <td>{ex.ruleName}</td>
                                <td className="mono">{ex.columnName}</td>
                                <td className="mono">{ex.actualValue ?? 'NULL'}</td>
                                <td><StatusBadge label={ex.severity} tone={ex.severity === 'critical' ? 'error' : 'warn'} /></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {detailTab === 'crosswalks' && (
                <div className="panel-body stack-md">
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>XREF ID</th>
                          <th>Source</th>
                          <th>Source Key</th>
                          <th>Name</th>
                          <th>Tax ID</th>
                          <th>Email</th>
                          <th>Trust (Base → Eff.)</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clusterXrefs.map((x) => {
                          const src = srcMap.get(x.sourceSystemId);
                          const isSuspect = x.sourceKey === 'ARB-2099';
                          return (
                            <tr key={x.xrefId} className={isSuspect ? 'row-alert' : undefined}>
                              <td className="mono fw-600">{x.xrefId}</td>
                              <td><StatusBadge label={src?.code ?? x.sourceSystemId} tone="neutral" /></td>
                              <td className="mono">{x.sourceKey}</td>
                              <td>{String(x.attributes.supplier_name ?? x.attributes.company_name ?? x.attributes.product_name ?? '—')}</td>
                              <td className="mono">{String(x.attributes.tax_id ?? '—')}</td>
                              <td className="mono">{String(x.attributes.email ?? x.attributes.contact_email ?? '—')}</td>
                              <td className="tabular">
                                <span className="muted">{x.baseTrust}%</span>
                                {x.cdqPenalty > 0 && <span style={{ color: '#9d174d' }}> −{x.cdqPenalty}</span>}
                                {' → '}
                                <span className="fw-600">{x.effectiveTrust}%</span>
                              </td>
                              <td>
                                {clusterXrefs.length > 1 && (
                                  <button
                                    className="btn btn-sm btn-danger-outline"
                                    onClick={() => openUnmergeDialog('selective', x.xrefId)}
                                  >
                                    Detach
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {detailTab === 'history' && (
                <div className="panel-body stack-md">
                  {unmergeEvents.length > 0 && (
                    <div>
                      <div className="text-xs fw-600 muted" style={{ textTransform: 'uppercase', marginBottom: 6 }}>
                        Unmerge Recovery Events &amp; Rollback Controls
                      </div>
                      <div className="panel" style={{ boxShadow: 'none' }}>
                        {unmergeEvents.map((u) => (
                          <div key={u.id} className="list-row" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                            <div style={{ flex: 1 }}>
                              <div className="flex-row flex-wrap">
                                <StatusBadge label={u.mode === 'full' ? 'Full Unmerge' : 'Selective Detach'} tone="info" />
                                <span className="mono fw-600 text-xs">{u.originalGoldenId}</span>
                                <span className="text-xs muted">→ {u.resultingGoldenIds.join(', ')}</span>
                                {u.rolledBack && <StatusBadge label="Rolled Back" tone="warn" />}
                                {u.addedDoNotMatchPairIds.length > 0 && (
                                  <span className="badge badge-teal">
                                    <ShieldCheck size={10} /> +{u.addedDoNotMatchPairIds.length} Do-Not-Match
                                  </span>
                                )}
                              </div>
                              <div className="text-xs" style={{ marginTop: 4 }}>{u.reason}</div>
                              <div className="text-xs muted" style={{ marginTop: 2 }}>
                                Detached: {u.detachedXrefIds.join(', ')} · {u.actor} · {formatShortTime(u.timestamp)}
                              </div>
                            </div>
                            {!u.rolledBack && (
                              <button
                                className="btn btn-sm"
                                onClick={() => rollbackUnmerge(u.id)}
                              >
                                <RotateCcw size={12} /> Rollback Unmerge
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="text-xs fw-600 muted" style={{ textTransform: 'uppercase', marginBottom: 6 }}>
                      Prior Merge Audit Trail
                    </div>
                    {mergeEvents.length === 0 ? (
                      <div className="panel"><div className="empty-state">No prior merges recorded on this golden record.</div></div>
                    ) : (
                      <div className="panel" style={{ boxShadow: 'none' }}>
                        {mergeEvents.map((m) => (
                          <div key={m.id} className="list-row" style={{ cursor: 'default' }}>
                            <div>
                              <div className="flex-row">
                                <span className="mono fw-600 text-xs">{m.victimGoldenId} → {m.survivorGoldenId}</span>
                                <StatusBadge label={`${m.method.toUpperCase()} · ${m.score}%`} tone={m.isSuspectedFalseMerge ? 'error' : 'neutral'} />
                                {m.isSuspectedFalseMerge && <StatusBadge label="Suspected False Merge" tone="error" />}
                              </div>
                              <div className="text-xs" style={{ marginTop: 3 }}>{m.reason}</div>
                              <div className="text-xs muted">{m.actor} · {formatShortTime(m.timestamp)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="panel"><div className="empty-state">Select a golden record to inspect.</div></div>
        )}
      </div>
      )}

      {/* First-Class Unmerge & False-Merge Recovery Modal */}
      <Modal
        open={unmergeOpen}
        onClose={() => setUnmergeOpen(false)}
        maxWidth={840}
        title={`Unmerge & False-Merge Recovery — ${activeRecord?.goldenId ?? ''}`}
        subtitle="Preview exact before/after survivorship diffs before splitting. Every unmerge stores a snapshot for 1-click rollback."
        footer={
          <>
            <button className="btn" onClick={() => setUnmergeOpen(false)}>Cancel</button>
            <button
              className="btn btn-danger"
              disabled={!livePreview}
              onClick={confirmUnmerge}
            >
              <Scissors size={13} /> Execute {unmergeMode === 'full' ? 'Full Unmerge' : 'Selective Detachment'}
            </button>
          </>
        }
      >
        <div className="stack-md">
          <div className="flex-between flex-wrap">
            <div className="flex-row">
              <button
                type="button"
                className={`btn btn-sm${unmergeMode === 'selective' ? ' btn-primary' : ''}`}
                onClick={() => setUnmergeMode('selective')}
              >
                Selective Record Detachment
              </button>
              <button
                type="button"
                className={`btn btn-sm${unmergeMode === 'full' ? ' btn-primary' : ''}`}
                onClick={() => setUnmergeMode('full')}
              >
                Full Unmerge (Split All {clusterXrefs.length} XREFs)
              </button>
            </div>
            <label className="flex-row text-xs fw-600" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={addDoNotMatch}
                onChange={(e) => setAddDoNotMatch(e.target.checked)}
              />
              Add Do-Not-Match guard (prevents auto re-merge)
            </label>
          </div>

          {unmergeMode === 'selective' && (
            <div className="panel" style={{ boxShadow: 'none' }}>
              <div className="panel-header" style={{ padding: '7px 12px' }}>
                <span className="panel-title">Select Source Record(s) to Detach into New Golden Record(s)</span>
              </div>
              <div className="panel-body flush">
                <table className="data-table">
                  <thead>
                    <tr><th>Detach?</th><th>XREF</th><th>Source</th><th>Name</th><th>Tax ID</th><th>City</th></tr>
                  </thead>
                  <tbody>
                    {clusterXrefs.map((x) => {
                      const checked = detachIds.includes(x.xrefId);
                      return (
                        <tr key={x.xrefId} className={checked ? 'row-alert' : undefined}>
                          <td>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleDetach(x.xrefId)}
                            />
                          </td>
                          <td className="mono fw-600">{x.xrefId}</td>
                          <td><StatusBadge label={srcMap.get(x.sourceSystemId)?.code ?? x.sourceSystemId} tone="neutral" /></td>
                          <td>{String(x.attributes.supplier_name ?? x.attributes.company_name ?? '—')}</td>
                          <td className="mono">{String(x.attributes.tax_id ?? '—')}</td>
                          <td>{String(x.attributes.city ?? '—')}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="unmerge-reason-in">Audit Reason / Remediation Note</label>
            <input
              id="unmerge-reason-in"
              className="input"
              value={unmergeReason}
              onChange={(e) => setUnmergeReason(e.target.value)}
            />
          </div>

          {livePreview ? (
            <div className="stack-sm">
              <div className="flex-between">
                <span className="fw-600" style={{ fontSize: 12.5 }}>
                  Live Re-Evaluation Diff ({livePreview.resultingRecords.length} resulting golden records)
                </span>
                <StatusBadge
                  label={`Primary trust delta: ${livePreview.trustDelta >= 0 ? '+' : ''}${livePreview.trustDelta}%`}
                  tone={livePreview.trustDelta >= 0 ? 'success' : 'warn'}
                />
              </div>
              <div className="grid-2">
                {livePreview.resultingRecords.map((rec, i) => (
                  <div key={rec.goldenId} className="panel" style={{ boxShadow: 'none', padding: 10 }}>
                    <div className="flex-between">
                      <span className="mono fw-600" style={{ color: i === 0 ? 'var(--accent-mdm)' : '#8e4ec6' }}>
                        {rec.goldenId} {i === 0 ? '(Remaining)' : '(Detached New)'}
                      </span>
                      <StatusBadge label={`${rec.xrefIds.length} XREF`} tone={i === 0 ? 'info' : 'warn'} />
                    </div>
                    <div className="fw-600" style={{ marginTop: 4 }}>{displayName(rec)}</div>
                    <div className="text-xs muted mono">EIN: {String(rec.resolvedAttributes.tax_id ?? '—')} · {String(rec.resolvedAttributes.city ?? '')}</div>
                    <div style={{ marginTop: 6 }}><ScoreBar value={rec.overallTrust} /></div>
                  </div>
                ))}
              </div>
              <div className="panel" style={{ boxShadow: 'none' }}>
                <table className="diff-table">
                  <thead>
                    <tr><th>Attribute</th><th>Before ({activeRecord?.goldenId})</th><th>After (Remaining)</th><th>Winning Source</th></tr>
                  </thead>
                  <tbody>
                    {livePreview.remainingRecordDiffs.map((d) => (
                      <tr key={d.attributeName}>
                        <td className="fw-600">{d.attributeName}</td>
                        <td className={d.changed ? 'diff-changed-before' : undefined}>{String(d.beforeValue ?? '—')}</td>
                        <td className={d.changed ? 'diff-changed-after' : undefined}>{String(d.afterValue ?? '—')}</td>
                        <td>{d.changed ? `${d.beforeSource ?? '?'} → ${d.afterSource ?? '?'}` : d.afterSource ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="banner banner-warn">Select at least one record to detach while leaving at least one record in the original cluster.</div>
          )}
        </div>
      </Modal>
    </div>
  );
}
