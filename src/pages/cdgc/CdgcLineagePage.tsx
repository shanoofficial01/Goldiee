import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Network, ZoomIn, ZoomOut } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import { buildLineageGraph, traceColumnLineage } from '../../engine/cdgcEngine';
import type { LineageNode } from '../../types/goldiee';
import { StatusBadge, trustTone } from '../../components/ui';

const STAGE_LABELS = ['Source CSV Tables', 'CDI Mappings', 'CDQ Rule Sets', 'MDM Entities', 'Curated Targets'];
const NODE_W = 156;
const NODE_H = 68;
const STAGE_X = [18, 210, 402, 594, 786];

const TYPE_COLOR: Record<LineageNode['type'], string> = {
  source_table: '#4c359b',
  cdi_mapping: '#8e4ec6',
  cdq_ruleset: '#c0267a',
  mdm_entity: '#6440a2',
  target_table: '#4d7c0f',
};

export function CdgcLineagePage() {
  const { workspace } = useWorkspace();
  const [params] = useSearchParams();
  const [zoom, setZoom] = useState(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [traceCol, setTraceCol] = useState<string>(params.get('col') ?? '');

  const graph = useMemo(() => (workspace ? buildLineageGraph(workspace) : { nodes: [], edges: [], columnMappings: [] }), [workspace]);

  const allColumns = useMemo(() => {
    const set = new Set<string>();
    graph.nodes.forEach((n) => n.columns.forEach((c) => set.add(c)));
    return Array.from(set).sort();
  }, [graph]);

  const trace = useMemo(() => (traceCol ? traceColumnLineage(graph, traceCol) : null), [graph, traceCol]);

  const layout = useMemo(() => {
    const positions = new Map<string, { x: number; y: number }>();
    const byStage = new Map<number, LineageNode[]>();
    for (const n of graph.nodes) {
      const list = byStage.get(n.stage) ?? [];
      list.push(n);
      byStage.set(n.stage, list);
    }
    let maxHeight = 400;
    for (const [stage, nodes] of byStage.entries()) {
      nodes.forEach((n, idx) => {
        const y = 58 + idx * 92;
        positions.set(n.id, { x: STAGE_X[stage] ?? 18, y });
        maxHeight = Math.max(maxHeight, y + NODE_H + 50);
      });
    }
    return { positions, height: maxHeight, width: 966 };
  }, [graph]);

  if (!workspace) return null;

  const selectedNode = graph.nodes.find((n) => n.id === selectedNodeId);

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Network size={19} color="#4d7c0f" /> End-to-End Data Lineage Graph
          </h1>
          <p className="page-subtitle">Trace Source Tables → CDI Mappings → CDQ Rule Sets → MDM Golden Entities → Curated Targets with column-level tracing.</p>
        </div>
        <div className="page-actions">
          <select className="select" style={{ width: 210 }} value={traceCol} onChange={(e) => setTraceCol(e.target.value)}>
            <option value="">Trace column / field…</option>
            {allColumns.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {traceCol && (
            <button className="btn btn-sm" onClick={() => setTraceCol('')}>Clear trace</button>
          )}
          <button className="btn btn-sm" onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.1) * 10) / 10))}><ZoomOut size={13} /></button>
          <span className="text-xs mono">{Math.round(zoom * 100)}%</span>
          <button className="btn btn-sm" onClick={() => setZoom((z) => Math.min(1.4, Math.round((z + 0.1) * 10) / 10))}><ZoomIn size={13} /></button>
        </div>
      </div>

      <div className="dag-viewport" style={{ maxHeight: 540 }}>
        <div className="dag-canvas" style={{ width: layout.width, height: layout.height, transform: `scale(${zoom})` }}>
          {STAGE_LABELS.map((lbl, idx) => (
            <div key={lbl} className="dag-stage-header" style={{ left: STAGE_X[idx], width: NODE_W }}>
              {lbl}
            </div>
          ))}

          <svg className="dag-svg-layer" width={layout.width} height={layout.height}>
            <defs>
              <marker id="lin-arrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                <path d="M0,0 L8,3 L0,6 Z" fill="#9a82c2" />
              </marker>
              <marker id="lin-arrow-hi" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                <path d="M0,0 L8,3 L0,6 Z" fill="#6440a2" />
              </marker>
            </defs>
            {graph.edges.map((e) => {
              const p1 = layout.positions.get(e.sourceId);
              const p2 = layout.positions.get(e.targetId);
              if (!p1 || !p2) return null;
              const x1 = p1.x + NODE_W;
              const y1 = p1.y + NODE_H / 2;
              const x2 = p2.x;
              const y2 = p2.y + NODE_H / 2;
              const cx = (x1 + x2) / 2;
              const highlighted = trace ? trace.highlightedEdgeIds.has(e.id) : false;
              const dimmed = trace ? !highlighted : false;
              return (
                <path
                  key={e.id}
                  d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={highlighted ? '#6440a2' : '#9a82c2'}
                  strokeWidth={highlighted ? 2.5 : 1.5}
                  opacity={dimmed ? 0.18 : 0.9}
                  markerEnd={highlighted ? 'url(#lin-arrow-hi)' : 'url(#lin-arrow)'}
                />
              );
            })}
          </svg>

          {graph.nodes.map((n) => {
            const pos = layout.positions.get(n.id) ?? { x: 0, y: 0 };
            const isHighlighted = trace ? trace.highlightedNodeIds.has(n.id) : false;
            const isDimmed = trace ? !isHighlighted : false;
            return (
              <div
                key={n.id}
                className={`dag-node${selectedNodeId === n.id ? ' selected' : ''}${isHighlighted ? ' highlighted' : ''}${isDimmed ? ' dimmed' : ''}`}
                style={{ left: pos.x, top: pos.y, width: NODE_W, height: NODE_H }}
                onClick={() => setSelectedNodeId(n.id)}
              >
                <div className="dag-node-header" style={{ color: TYPE_COLOR[n.type] }}>
                  <span>{n.type.replace('_', ' ')}</span>
                  {n.qualityScore !== undefined && (
                    <span className="tabular">{n.qualityScore}%</span>
                  )}
                </div>
                <div className="dag-node-body">
                  <div className="dag-node-title" title={n.label}>{n.label}</div>
                  <div className="dag-node-sub">{n.subtitle}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="split-2">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Column Trace Path {traceCol ? `— ${traceCol}` : ''}</span>
          </div>
          <div className="panel-body flush">
            {!traceCol ? (
              <div className="empty-state">Select a column like <span className="mono">tax_id</span>, <span className="mono">email</span>, or <span className="mono">country_code</span> above to trace transformations end-to-end.</div>
            ) : trace && trace.notes.length > 0 ? (
              <table className="data-table">
                <thead><tr><th>From Field</th><th>To Field</th><th>Transformation / Policy</th></tr></thead>
                <tbody>
                  {trace.notes.map((n, idx) => (
                    <tr key={idx}>
                      <td className="mono text-xs">{n.from}</td>
                      <td className="mono text-xs">{n.to}</td>
                      <td className="text-xs">{n.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty-state">Highlighted {trace?.highlightedNodeIds.size ?? 0} node(s) containing "{traceCol}".</div>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Node Inspector {selectedNode ? `— ${selectedNode.label}` : ''}</span>
          </div>
          <div className="panel-body">
            {selectedNode ? (
              <div className="stack-sm">
                <div className="flex-row flex-wrap">
                  <StatusBadge label={selectedNode.type} tone="neutral" />
                  {selectedNode.qualityScore !== undefined && (
                    <StatusBadge label={`Score ${selectedNode.qualityScore}%`} tone={trustTone(selectedNode.qualityScore)} />
                  )}
                  {selectedNode.rowCount !== undefined && (
                    <StatusBadge label={`${selectedNode.rowCount} rows`} tone="info" />
                  )}
                </div>
                <div className="text-xs muted fw-600" style={{ marginTop: 4 }}>Exposed Fields (click to trace)</div>
                <div className="flex-row flex-wrap" style={{ gap: 5 }}>
                  {selectedNode.columns.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`btn btn-sm mono${traceCol === c ? ' btn-cdgc' : ''}`}
                      onClick={() => setTraceCol(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="empty-state">Click any node in the graph to inspect its metadata and trace its columns.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
