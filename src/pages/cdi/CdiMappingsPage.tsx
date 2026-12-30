import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, Play, Plus, Save, Trash2, Workflow } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { CdiMapping, MappingNode, MappingNodeType } from '../../types/goldiee';
import type { MappingExecutionOutput } from '../../engine/cdiEngine';
import { makeId, nowIso } from '../../engine/utils';
import { StatusBadge } from '../../components/ui';
import { DataTable, type DataTableColumn } from '../../components/DataTable';

const NODE_COLORS: Record<MappingNodeType, string> = {
  source: '#4c359b',
  expression: '#8e4ec6',
  filter: '#6440a2',
  lookup: '#4d7c0f',
  joiner: '#7e3af2',
  router: '#a855f7',
  cdq_check: '#c0267a',
  target: '#3f6212',
};

const NODE_W = 162;
const NODE_H = 68;

export function CdiMappingsPage() {
  const { workspace, upsertMapping, deleteMapping, previewMapping, runMapping } = useWorkspace();
  const [params] = useSearchParams();

  const [selectedMapId, setSelectedMapId] = useState(params.get('id') ?? workspace?.cdi.mappings[0]?.id ?? '');
  const [draft, setDraft] = useState<CdiMapping | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [lastOutput, setLastOutput] = useState<MappingExecutionOutput | null>(null);
  const [bottomTab, setBottomTab] = useState<'config' | 'preview' | 'logs'>('config');
  const [dragging, setDragging] = useState<{ id: string; ox: number; oy: number } | null>(null);

  useEffect(() => {
    if (!workspace) return;
    const found = workspace.cdi.mappings.find((m) => m.id === selectedMapId) ?? workspace.cdi.mappings[0];
    if (found && (!draft || draft.id !== found.id)) {
      setDraft(JSON.parse(JSON.stringify(found)) as CdiMapping);
      setSelectedNodeId(found.nodes[0]?.id ?? null);
      setLastOutput(null);
    }
  }, [workspace, selectedMapId, draft]);

  if (!workspace) return null;

  const selectMapping = (id: string) => {
    setSelectedMapId(id);
    const found = workspace.cdi.mappings.find((m) => m.id === id);
    if (found) {
      setDraft(JSON.parse(JSON.stringify(found)) as CdiMapping);
      setSelectedNodeId(found.nodes[0]?.id ?? null);
      setLastOutput(null);
    }
  };

  const createNewMapping = () => {
    const firstTbl = Object.keys(workspace.tables)[0] ?? '';
    const m: CdiMapping = {
      id: makeId('map'),
      name: `m_pipeline_${workspace.cdi.mappings.length + 1}`,
      description: 'Custom data integration pipeline.',
      updatedAt: nowIso(),
      nodes: [
        { id: 's1', type: 'source', label: 'SOURCE_TABLE', x: 40, y: 120, config: { tableName: firstTbl } },
        { id: 't1', type: 'target', label: 'TARGET_CURATED', x: 320, y: 120, config: { targetMode: 'sqlite_table', tableName: 'curated_output' } },
      ],
      edges: [{ id: makeId('e'), sourceNodeId: 's1', targetNodeId: 't1' }],
    };
    upsertMapping(m);
    selectMapping(m.id);
  };

  const activeNode = draft?.nodes.find((n) => n.id === selectedNodeId);

  const addStage = (type: MappingNodeType) => {
    if (!draft) return;
    const maxX = Math.max(40, ...draft.nodes.map((n) => n.x));
    const newNode: MappingNode = {
      id: makeId('nd'),
      type,
      label: `${type.toUpperCase()}_${draft.nodes.length + 1}`,
      x: maxX + 195,
      y: 120,
      config:
        type === 'source'
          ? { tableName: Object.keys(workspace.tables)[0] }
          : type === 'expression'
          ? { expressions: [{ outputColumn: 'clean_col', expression: 'TRIM(supplier_name)' }] }
          : type === 'filter'
          ? { filterCondition: 'annual_spend >= 0' }
          : type === 'lookup'
          ? { lookupTable: Object.keys(workspace.tables)[0], lookupSourceKey: 'country_code', lookupTargetKey: 'country_code', lookupReturnColumns: ['country_name'] }
          : type === 'cdq_check'
          ? { ruleSetId: workspace.cdq.ruleSets[0]?.id, rejectInvalidRows: false }
          : type === 'router'
          ? { routerGroups: [{ name: 'High_Value', condition: 'annual_spend > 1000000' }, { name: 'Standard', condition: 'annual_spend <= 1000000' }], routerActiveGroup: 'High_Value' }
          : { targetMode: 'sqlite_table', tableName: 'curated_out' },
    };
    const nextEdges = [...draft.edges];
    if (selectedNodeId) {
      nextEdges.push({ id: makeId('e'), sourceNodeId: selectedNodeId, targetNodeId: newNode.id });
    }
    setDraft({ ...draft, nodes: [...draft.nodes, newNode], edges: nextEdges });
    setSelectedNodeId(newNode.id);
    setBottomTab('config');
  };

  const updateNode = (patch: Partial<MappingNode>) => {
    if (!draft || !activeNode) return;
    setDraft({
      ...draft,
      nodes: draft.nodes.map((n) => (n.id === activeNode.id ? { ...n, ...patch } : n)),
    });
  };

  const removeActiveNode = () => {
    if (!draft || !activeNode) return;
    setDraft({
      ...draft,
      nodes: draft.nodes.filter((n) => n.id !== activeNode.id),
      edges: draft.edges.filter((e) => e.sourceNodeId !== activeNode.id && e.targetNodeId !== activeNode.id),
    });
    setSelectedNodeId(null);
  };

  const handlePreview = () => {
    if (!draft) return;
    const out = previewMapping(draft, selectedNodeId ?? undefined);
    if (out) {
      setLastOutput(out);
      setBottomTab('preview');
    }
  };

  const handleRun = () => {
    if (!draft) return;
    upsertMapping(draft);
    const out = runMapping(draft.id);
    if (out) {
      setLastOutput(out);
      setBottomTab('logs');
    }
  };

  const snapForNode = lastOutput && selectedNodeId ? lastOutput.nodeSnapshots[selectedNodeId] : undefined;
  const previewCols: DataTableColumn<Record<string, unknown>>[] = (snapForNode?.columns ?? []).map((c) => ({ key: c, label: c }));
  const canvasW = Math.max(960, ...(draft?.nodes.map((n) => n.x + NODE_W + 80) ?? [960]));

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Workflow size={19} color="#8e4ec6" /> Visual Mapping Designer
          </h1>
          <p className="page-subtitle">Drag stages, configure field expressions with $$ parameters, preview intermediate rows, and load curated targets or MDM XREFs.</p>
        </div>
        <div className="page-actions">
          <select className="select" style={{ width: 230 }} value={draft?.id ?? ''} onChange={(e) => selectMapping(e.target.value)}>
            {workspace.cdi.mappings.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <button className="btn" onClick={createNewMapping}><Plus size={13} /> New Mapping</button>
          {draft && (
            <>
              <button className="btn" onClick={() => upsertMapping(draft)}><Save size={13} /> Save</button>
              <button className="btn" onClick={handlePreview}><Eye size={13} /> Preview Stage</button>
              <button className="btn btn-cdi" onClick={handleRun}><Play size={13} /> Run Mapping</button>
            </>
          )}
        </div>
      </div>

      {draft ? (
        <>
          <div className="flex-between flex-wrap">
            <div className="flex-row flex-wrap" style={{ gap: 6 }}>
              <span className="text-xs muted fw-600">Add Stage:</span>
              {(['source', 'expression', 'filter', 'lookup', 'joiner', 'router', 'cdq_check', 'target'] as MappingNodeType[]).map((t) => (
                <button key={t} className="btn btn-sm" onClick={() => addStage(t)}>
                  + {t.replace('_', ' ')}
                </button>
              ))}
            </div>
            <div className="flex-row">
              {draft.lastRunStatus && (
                <StatusBadge label={`Last: ${draft.lastRunStatus}`} tone={draft.lastRunStatus === 'success' ? 'success' : draft.lastRunStatus === 'warning' ? 'warn' : 'error'} />
              )}
              {workspace.cdi.mappings.length > 1 && (
                <button className="btn btn-sm btn-ghost" onClick={() => deleteMapping(draft.id)} title="Delete mapping"><Trash2 size={13} /></button>
              )}
            </div>
          </div>

          <div
            className="dag-viewport"
            style={{ height: 300, minHeight: 280 }}
            onMouseMove={(e) => {
              if (!dragging || !draft) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const x = Math.max(12, Math.round(e.clientX - rect.left + e.currentTarget.scrollLeft - dragging.ox));
              const y = Math.max(16, Math.round(e.clientY - rect.top + e.currentTarget.scrollTop - dragging.oy));
              setDraft({
                ...draft,
                nodes: draft.nodes.map((n) => (n.id === dragging.id ? { ...n, x, y } : n)),
              });
            }}
            onMouseUp={() => setDragging(null)}
            onMouseLeave={() => setDragging(null)}
          >
            <div className="dag-canvas" style={{ width: canvasW, height: 280 }}>
              <svg className="dag-svg-layer" width={canvasW} height={280}>
                <defs>
                  <marker id="cdi-arrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                    <path d="M0,0 L8,3 L0,6 Z" fill="#8c6db8" />
                  </marker>
                </defs>
                {draft.edges.map((e) => {
                  const s = draft.nodes.find((n) => n.id === e.sourceNodeId);
                  const t = draft.nodes.find((n) => n.id === e.targetNodeId);
                  if (!s || !t) return null;
                  const x1 = s.x + NODE_W;
                  const y1 = s.y + NODE_H / 2;
                  const x2 = t.x;
                  const y2 = t.y + NODE_H / 2;
                  const cx = (x1 + x2) / 2;
                  return (
                    <path
                      key={e.id}
                      d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke="#8c6db8"
                      strokeWidth="2"
                      markerEnd="url(#cdi-arrow)"
                    />
                  );
                })}
              </svg>

              {draft.nodes.map((n) => {
                const snap = lastOutput?.nodeSnapshots[n.id];
                return (
                  <div
                    key={n.id}
                    className={`dag-node${selectedNodeId === n.id ? ' selected' : ''}`}
                    style={{ left: n.x, top: n.y, width: NODE_W, height: NODE_H }}
                    onMouseDown={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setSelectedNodeId(n.id);
                      setDragging({ id: n.id, ox: e.clientX - rect.left, oy: e.clientY - rect.top });
                    }}
                  >
                    {n.type !== 'source' && <span className="port-dot in" />}
                    {n.type !== 'target' && <span className="port-dot out" />}
                    <div className="dag-node-header" style={{ color: NODE_COLORS[n.type] }}>
                      <span>{n.type.replace('_', ' ')}</span>
                      {snap && <span className="tabular">{snap.totalRows}r</span>}
                    </div>
                    <div className="dag-node-body">
                      <div className="dag-node-title" title={n.label}>{n.label}</div>
                      <div className="dag-node-sub mono">
                        {n.config.tableName ?? n.config.lookupTable ?? n.config.filterCondition ?? (n.config.targetMode === 'mdm_staging' ? 'MDM XREF' : n.config.ruleSetId ? 'CDQ Suite' : 'Stage')}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="panel">
            <div className="tabs">
              <button className={`tab-btn${bottomTab === 'config' ? ' active' : ''}`} onClick={() => setBottomTab('config')}>
                Stage Properties {activeNode ? `(${activeNode.label})` : ''}
              </button>
              <button className={`tab-btn${bottomTab === 'preview' ? ' active' : ''}`} onClick={() => setBottomTab('preview')}>
                Stage Data Preview {snapForNode ? `(${snapForNode.totalRows} rows)` : ''}
              </button>
              <button className={`tab-btn${bottomTab === 'logs' ? ' active' : ''}`} onClick={() => setBottomTab('logs')}>
                Execution Summary &amp; Logs
              </button>
            </div>

            {bottomTab === 'config' && (
              <div className="panel-body">
                {activeNode ? (
                  <div className="stack-md">
                    <div className="flex-between">
                      <div className="flex-row" style={{ gap: 10 }}>
                        <StatusBadge label={activeNode.type.toUpperCase()} tone="orange" />
                        <input
                          className="input mono"
                          style={{ width: 240, fontWeight: 600 }}
                          value={activeNode.label}
                          onChange={(e) => updateNode({ label: e.target.value })}
                        />
                      </div>
                      <button className="btn btn-sm btn-danger-outline" onClick={removeActiveNode}>
                        <Trash2 size={12} /> Remove Stage
                      </button>
                    </div>

                    {/* Edge Wiring Controls for From-Scratch Pipelines */}
                    <div className="flex-row flex-wrap" style={{ gap: 8, padding: '8px 10px', background: 'var(--bg-surface-subtle)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)' }}>
                      <span className="text-xs fw-600 muted">Connect Output →</span>
                      <select
                        className="select"
                        style={{ width: 210, height: 26 }}
                        defaultValue=""
                        onChange={(e) => {
                          const targetId = e.target.value;
                          if (!targetId || !draft || !activeNode) return;
                          const exists = draft.edges.some((ed) => ed.sourceNodeId === activeNode.id && ed.targetNodeId === targetId);
                          if (!exists) {
                            setDraft({ ...draft, edges: [...draft.edges, { id: makeId('e'), sourceNodeId: activeNode.id, targetNodeId: targetId }] });
                          }
                          e.target.value = '';
                        }}
                      >
                        <option value="">Choose target stage…</option>
                        {draft.nodes
                          .filter((n) => n.id !== activeNode.id && !draft.edges.some((ed) => ed.sourceNodeId === activeNode.id && ed.targetNodeId === n.id))
                          .map((n) => (
                            <option key={n.id} value={n.id}>{n.label} ({n.type})</option>
                          ))}
                      </select>
                      {draft.edges
                        .filter((ed) => ed.sourceNodeId === activeNode.id)
                        .map((ed) => {
                          const tgt = draft.nodes.find((n) => n.id === ed.targetNodeId);
                          return (
                            <button
                              key={ed.id}
                              type="button"
                              className="badge badge-orange"
                              style={{ cursor: 'pointer' }}
                              title="Click to remove connection"
                              onClick={() => setDraft({ ...draft, edges: draft.edges.filter((x) => x.id !== ed.id) })}
                            >
                              → {tgt?.label ?? ed.targetNodeId} ×
                            </button>
                          );
                        })}
                    </div>

                    {activeNode.type === 'source' && (
                      <div className="field" style={{ maxWidth: 320 }}>
                        <label>Source CSV Table</label>
                        <select
                          className="select mono"
                          value={activeNode.config.tableName ?? ''}
                          onChange={(e) => updateNode({ config: { ...activeNode.config, tableName: e.target.value } })}
                        >
                          {Object.keys(workspace.tables).map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                      </div>
                    )}

                    {activeNode.type === 'expression' && (
                      <div className="stack-sm">
                        <div className="flex-between">
                          <span className="text-xs fw-600 muted">Field Expressions (available params: {workspace.cdi.parameters.map((p) => p.name).join(', ') || 'none'})</span>
                          <button
                            className="btn btn-sm"
                            onClick={() =>
                              updateNode({
                                config: {
                                  ...activeNode.config,
                                  expressions: [...(activeNode.config.expressions ?? []), { outputColumn: 'new_col', expression: "TRIM(supplier_name)" }],
                                },
                              })
                            }
                          >
                            + Add Expression
                          </button>
                        </div>
                        {(activeNode.config.expressions ?? []).map((ex, idx) => (
                          <div key={idx} className="grid-3" style={{ gap: 8, gridTemplateColumns: '200px 1fr auto' }}>
                            <input
                              className="input mono"
                              value={ex.outputColumn}
                              onChange={(e) => {
                                const next = [...(activeNode.config.expressions ?? [])];
                                next[idx] = { ...ex, outputColumn: e.target.value };
                                updateNode({ config: { ...activeNode.config, expressions: next } });
                              }}
                            />
                            <input
                              className="input mono"
                              value={ex.expression}
                              onChange={(e) => {
                                const next = [...(activeNode.config.expressions ?? [])];
                                next[idx] = { ...ex, expression: e.target.value };
                                updateNode({ config: { ...activeNode.config, expressions: next } });
                              }}
                            />
                            <button
                              className="btn btn-sm btn-ghost"
                              onClick={() =>
                                updateNode({
                                  config: {
                                    ...activeNode.config,
                                    expressions: (activeNode.config.expressions ?? []).filter((_, i) => i !== idx),
                                  },
                                })
                              }
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {activeNode.type === 'filter' && (
                      <div className="field" style={{ maxWidth: 520 }}>
                        <label>Filter Predicate (supports $$PARAM, AND, OR, =, !=, &gt;=, &lt;=, CONTAINS)</label>
                        <input
                          className="input mono"
                          value={activeNode.config.filterCondition ?? ''}
                          onChange={(e) => updateNode({ config: { ...activeNode.config, filterCondition: e.target.value } })}
                        />
                      </div>
                    )}

                    {activeNode.type === 'lookup' && (
                      <div className="grid-3">
                        <div className="field">
                          <label>Lookup Table</label>
                          <select className="select mono" value={activeNode.config.lookupTable ?? ''} onChange={(e) => updateNode({ config: { ...activeNode.config, lookupTable: e.target.value } })}>
                            {Object.keys(workspace.tables).map((t) => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </div>
                        <div className="field"><label>Source Key</label><input className="input mono" value={activeNode.config.lookupSourceKey ?? ''} onChange={(e) => updateNode({ config: { ...activeNode.config, lookupSourceKey: e.target.value } })} /></div>
                        <div className="field"><label>Lookup Key</label><input className="input mono" value={activeNode.config.lookupTargetKey ?? ''} onChange={(e) => updateNode({ config: { ...activeNode.config, lookupTargetKey: e.target.value } })} /></div>
                      </div>
                    )}

                    {activeNode.type === 'cdq_check' && (
                      <div className="grid-2" style={{ maxWidth: 580 }}>
                        <div className="field">
                          <label>CDQ Rule Set</label>
                          <select className="select" value={activeNode.config.ruleSetId ?? ''} onChange={(e) => updateNode({ config: { ...activeNode.config, ruleSetId: e.target.value } })}>
                            {workspace.cdq.ruleSets.map((rs) => <option key={rs.id} value={rs.id}>{rs.name}</option>)}
                          </select>
                        </div>
                        <label className="flex-row text-xs fw-600" style={{ alignSelf: 'end', height: 30, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(activeNode.config.rejectInvalidRows)}
                            onChange={(e) => updateNode({ config: { ...activeNode.config, rejectInvalidRows: e.target.checked } })}
                          />
                          Quarantine / reject failing rows from target
                        </label>
                      </div>
                    )}

                    {activeNode.type === 'target' && (
                      <div className="grid-3">
                        <div className="field">
                          <label>Target Mode</label>
                          <select className="select" value={activeNode.config.targetMode ?? 'sqlite_table'} onChange={(e) => updateNode({ config: { ...activeNode.config, targetMode: e.target.value as 'sqlite_table' | 'mdm_staging' } })}>
                            <option value="sqlite_table">Curated SQLite Table</option>
                            <option value="mdm_staging">MDM Entity Staging (XREF)</option>
                          </select>
                        </div>
                        {activeNode.config.targetMode === 'mdm_staging' ? (
                          <div className="field">
                            <label>MDM Entity</label>
                            <select className="select" value={activeNode.config.targetEntityId ?? ''} onChange={(e) => updateNode({ config: { ...activeNode.config, targetEntityId: e.target.value } })}>
                              {workspace.mdm.entities.map((ent) => <option key={ent.id} value={ent.id}>{ent.name}</option>)}
                            </select>
                          </div>
                        ) : (
                          <div className="field">
                            <label>Target Table Name</label>
                            <input className="input mono" value={activeNode.config.tableName ?? ''} onChange={(e) => updateNode({ config: { ...activeNode.config, tableName: e.target.value } })} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="empty-state">Select a stage node on the canvas to configure it.</div>
                )}
              </div>
            )}

            {bottomTab === 'preview' && (
              <div className="panel-body flush">
                {snapForNode ? (
                  <DataTable
                    columns={previewCols}
                    rows={snapForNode.rows as Record<string, unknown>[]}
                    rowKey={(_r, i) => `prev-${i}`}
                    maxHeight={260}
                  />
                ) : (
                  <div className="empty-state">Click <strong>Preview Stage</strong> to run the pipeline up to the selected node and inspect live rows.</div>
                )}
              </div>
            )}

            {bottomTab === 'logs' && (
              <div className="panel-body stack-sm">
                {lastOutput ? (
                  <>
                    <div className="flex-row flex-wrap">
                      <StatusBadge label={`Read: ${lastOutput.run.rowsRead}`} tone="neutral" />
                      <StatusBadge label={`Filtered: ${lastOutput.run.rowsFiltered}`} tone="info" />
                      <StatusBadge label={`Errors/Rejected: ${lastOutput.run.rowsError}`} tone={lastOutput.run.rowsError > 0 ? 'warn' : 'neutral'} />
                      <StatusBadge label={`Loaded: ${lastOutput.run.rowsLoaded}`} tone="success" />
                    </div>
                    <div className="log-box">
                      {lastOutput.run.stepLogs.map((l, i) => (
                        <div key={i} className="log-line">
                          <span className="log-ts">{new Date(l.timestamp).toISOString().slice(11, 19)}</span>
                          <span className="log-stage">[{l.stage}]</span>
                          <span className={`log-${l.level}`}>{l.message}</span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="empty-state">Click <strong>Run Mapping</strong> to execute the pipeline and capture step-by-step logs.</div>
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="panel">
          <div className="empty-state">
            <div className="empty-icon-circle" style={{ background: '#f4e9fc', color: '#8e4ec6' }}>
              <Workflow size={24} />
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16, color: 'var(--text-primary)' }}>
              No Pipelines Yet — Build Your First Mapping!
            </div>
            <p className="text-xs muted" style={{ maxWidth: 460 }}>
              Create a visual pipeline to wire CSV sources through Expressions, Filters, Lookups, Joiners, Routers, and CDQ checks into curated tables or MDM XREFs.
            </p>
            <button className="btn btn-cdi btn-sm" onClick={createNewMapping}>
              <Plus size={13} /> Create First Mapping
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
