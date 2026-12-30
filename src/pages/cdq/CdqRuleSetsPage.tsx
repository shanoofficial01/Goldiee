import { useState } from 'react';
import { Layers, Play, Plus } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import { formatShortTime, makeId } from '../../engine/utils';
import { Modal, ScoreBar, StatusBadge } from '../../components/ui';

export function CdqRuleSetsPage() {
  const { workspace, upsertRuleSet, executeRuleSet } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [tableName, setTableName] = useState('');
  const [selectedRuleIds, setSelectedRuleIds] = useState<string[]>([]);

  if (!workspace) return null;

  const tables = Object.keys(workspace.tables);

  const openNew = () => {
    setName('');
    setTableName(tables[0] ?? '');
    setSelectedRuleIds([]);
    setOpen(true);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Layers size={19} color="#c0267a" /> Rule Sets &amp; Mapplets
          </h1>
          <p className="page-subtitle">Execute reusable validation suites to populate quarantine, push trust downgrades to MDM, and refresh CDGC scorecards.</p>
        </div>
        <button className="btn btn-cdq" onClick={openNew}><Plus size={13} /> New Rule Set</button>
      </div>

      <div className="grid-2">
        {workspace.cdq.ruleSets.map((rs) => (
          <div key={rs.id} className="panel">
            <div className="panel-header">
              <div>
                <div className="panel-title">{rs.name}</div>
                <div className="text-xs muted mono">Table: {rs.tableName} · {rs.ruleIds.length} rule(s)</div>
              </div>
              <button className="btn btn-sm btn-cdq" onClick={() => executeRuleSet(rs.id)}>
                <Play size={12} /> Execute Suite
              </button>
            </div>
            <div className="panel-body stack-md">
              <p className="text-xs muted">{rs.description}</p>
              {rs.overallScore !== undefined && (
                <div>
                  <div className="flex-between text-xs muted" style={{ marginBottom: 4 }}>
                    <span>Overall Quality Score</span>
                    <span>{rs.failingRows ?? 0} failing / {rs.totalRows ?? 0} rows</span>
                  </div>
                  <ScoreBar value={rs.overallScore} />
                </div>
              )}
              <div className="flex-row flex-wrap" style={{ gap: 5 }}>
                {rs.ruleIds.map((id) => {
                  const r = workspace.cdq.rules.find((x) => x.id === id);
                  return r ? <StatusBadge key={id} label={r.name} tone="neutral" /> : null;
                })}
              </div>
              <div className="text-xs muted">Last executed: {formatShortTime(rs.lastRunAt)}</div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        maxWidth={540}
        title="Create Rule Set / Mapplet"
        footer={
          <>
            <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
            <button
              className="btn btn-cdq"
              onClick={() => {
                if (!name.trim() || !tableName) return;
                upsertRuleSet({
                  id: makeId('rs'),
                  name: name.trim(),
                  description: `Reusable validation suite for ${tableName}.`,
                  tableName,
                  ruleIds: selectedRuleIds,
                  dimensionScores: { completeness: 100, validity: 100, consistency: 100, uniqueness: 100, accuracy: 100 },
                });
                setOpen(false);
              }}
            >
              Save Suite
            </button>
          </>
        }
      >
        <div className="stack-md">
          <div className="field"><label>Suite Name</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="ERP Pre-Publish Suite" /></div>
          <div className="field">
            <label>Target Table</label>
            <select className="select mono" value={tableName} onChange={(e) => setTableName(e.target.value)}>
              {tables.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Included Rules</label>
            <div className="panel" style={{ maxHeight: 200, overflowY: 'auto', padding: 8, boxShadow: 'none' }}>
              {workspace.cdq.rules.map((r) => (
                <label key={r.id} className="flex-row text-xs" style={{ padding: '4px 0', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={selectedRuleIds.includes(r.id)}
                    onChange={() =>
                      setSelectedRuleIds((prev) =>
                        prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                      )
                    }
                  />
                  <span>{r.name} <span className="muted mono">({r.tableName}.{r.columnName})</span></span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
