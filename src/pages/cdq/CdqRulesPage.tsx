import { useState } from 'react';
import { Play, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import { evaluateCdqRule } from '../../engine/cdqEngine';
import type { CdqDimension, CdqRule, CdqRuleEvalResult, CdqRuleType, CdqSeverity } from '../../types/goldiee';
import { makeId } from '../../engine/utils';
import { Modal, ScoreBar, StatusBadge, severityTone } from '../../components/ui';

export function CdqRulesPage() {
  const { workspace, upsertCdqRule, deleteCdqRule, getDbRef } = useWorkspace();
  const [testResult, setTestResult] = useState<CdqRuleEvalResult | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<CdqRule | null>(null);

  if (!workspace) return null;

  const tables = Object.keys(workspace.tables);

  const openNew = () => {
    const t = tables[0] ?? '';
    const col = workspace.tables[t]?.columns[0]?.name ?? '';
    setDraft({
      id: makeId('rule'),
      name: '',
      description: '',
      tableName: t,
      columnName: col,
      ruleType: 'not_null',
      dimension: 'completeness',
      severity: 'high',
      params: {},
      enabled: true,
    });
    setModalOpen(true);
  };

  const runTest = (rule: CdqRule) => {
    const db = getDbRef();
    if (!db) return;
    setTestResult(evaluateCdqRule(db, rule));
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <ShieldCheck size={19} color="#c0267a" /> Rule Specifications
          </h1>
          <p className="page-subtitle">Define null, regex, range, domain, referential, and custom SQL rules tested live against workspace tables.</p>
        </div>
        <button className="btn btn-cdq" onClick={openNew}><Plus size={13} /> New Rule Spec</button>
      </div>

      <div className="panel">
        <div className="panel-body flush">
          {workspace.cdq.rules.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon-circle" style={{ background: '#fce6f2', color: '#c0267a' }}>
                <ShieldCheck size={24} />
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16, color: 'var(--text-primary)' }}>
                No Quality Rules Yet
              </div>
              <p className="text-xs muted" style={{ maxWidth: 440 }}>
                {tables.length === 0
                  ? 'Import a CSV table first, then author regex, null, range, domain, referential, or SQL rules right here to catch bad data.'
                  : 'Create your first validation rule to check emails, tax IDs, country codes, or numeric ranges across your tables!'}
              </p>
              <button className="btn btn-cdq btn-sm" onClick={openNew}>
                <Plus size={13} /> Create First Rule
              </button>
            </div>
          ) : (
          <table className="data-table">
            <thead>
              <tr><th>Rule Name</th><th>Target</th><th>Type</th><th>Dimension</th><th>Severity</th><th>Last Score</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {workspace.cdq.rules.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="fw-600">{r.name}</div>
                    <div className="text-xs muted">{r.description}</div>
                  </td>
                  <td className="mono text-xs">{r.tableName}.{r.columnName}</td>
                  <td><StatusBadge label={r.ruleType} tone="neutral" /></td>
                  <td>{r.dimension}</td>
                  <td><StatusBadge label={r.severity} tone={severityTone(r.severity)} /></td>
                  <td style={{ width: 120 }}>{r.lastScore !== undefined ? <ScoreBar value={r.lastScore} /> : <span className="muted text-xs">—</span>}</td>
                  <td>
                    <div className="flex-row">
                      <button className="btn btn-sm" onClick={() => runTest(r)}><Play size={11} /> Test</button>
                      <button className="btn btn-sm btn-ghost" onClick={() => { setDraft({ ...r, params: { ...r.params } }); setModalOpen(true); }}>Edit</button>
                      <button className="btn btn-sm btn-ghost" onClick={() => deleteCdqRule(r.id)}><Trash2 size={12} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          )}
        </div>
      </div>

      {testResult && (
        <div className="panel">
          <div className="panel-header">
            <div className="flex-row">
              <span className="panel-title">Live Test Result: {testResult.ruleName}</span>
              <StatusBadge label={`${testResult.scorePct}% pass`} tone={testResult.failCount === 0 ? 'success' : 'error'} />
              <StatusBadge label={`${testResult.passCount} passed / ${testResult.failCount} failed`} tone="neutral" />
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setTestResult(null)}>Dismiss</button>
          </div>
          <div className="panel-body flush">
            {testResult.error ? (
              <div style={{ padding: 12 }}><div className="banner banner-error">{testResult.error}</div></div>
            ) : testResult.failingRows.length === 0 ? (
              <div className="empty-state">All {testResult.totalRows} rows passed this rule check.</div>
            ) : (
              <table className="data-table">
                <thead><tr><th>Row #</th><th>Actual Value</th><th>Failure Reason</th></tr></thead>
                <tbody>
                  {testResult.failingRows.slice(0, 25).map((f) => (
                    <tr key={f.rowIndex} className="row-alert">
                      <td className="mono tabular">{f.rowIndex + 1}</td>
                      <td className="mono fw-600">{f.actualValue === null ? 'NULL' : String(f.actualValue)}</td>
                      <td>{f.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      <Modal
        open={modalOpen && Boolean(draft)}
        onClose={() => setModalOpen(false)}
        maxWidth={580}
        title="Rule Specification Editor"
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button
              className="btn btn-cdq"
              onClick={() => {
                if (draft && draft.name.trim()) {
                  upsertCdqRule(draft);
                  setModalOpen(false);
                }
              }}
            >
              Save Rule
            </button>
          </>
        }
      >
        {draft && (
          <div className="stack-md">
            <div className="grid-2">
              <div className="field"><label>Rule Name</label><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
              <div className="field">
                <label>Rule Type</label>
                <select className="select" value={draft.ruleType} onChange={(e) => setDraft({ ...draft, ruleType: e.target.value as CdqRuleType, params: {} })}>
                  <option value="not_null">Not Null / No Placeholder</option>
                  <option value="regex">Regex / Format Pattern</option>
                  <option value="range">Numeric Range</option>
                  <option value="domain">Allowed Domain Set</option>
                  <option value="referential">Referential Lookup</option>
                  <option value="custom_expr">Custom SQL Expression</option>
                </select>
              </div>
              <div className="field">
                <label>Target Table</label>
                <select className="select mono" value={draft.tableName} onChange={(e) => setDraft({ ...draft, tableName: e.target.value, columnName: workspace.tables[e.target.value]?.columns[0]?.name ?? '' })}>
                  {tables.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Target Column</label>
                <select className="select mono" value={draft.columnName} onChange={(e) => setDraft({ ...draft, columnName: e.target.value })}>
                  {(workspace.tables[draft.tableName]?.columns ?? []).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Dimension</label>
                <select className="select" value={draft.dimension} onChange={(e) => setDraft({ ...draft, dimension: e.target.value as CdqDimension })}>
                  <option value="completeness">Completeness</option>
                  <option value="validity">Validity</option>
                  <option value="consistency">Consistency</option>
                  <option value="uniqueness">Uniqueness</option>
                  <option value="accuracy">Accuracy</option>
                </select>
              </div>
              <div className="field">
                <label>Severity (controls MDM penalty)</label>
                <select className="select" value={draft.severity} onChange={(e) => setDraft({ ...draft, severity: e.target.value as CdqSeverity })}>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            {draft.ruleType === 'regex' && (
              <div className="field"><label>Regex Pattern</label><input className="input mono" value={draft.params.pattern ?? ''} onChange={(e) => setDraft({ ...draft, params: { pattern: e.target.value } })} placeholder="^[^\s@]+@[^\s@]+\.[^\s@]{2,}$" /></div>
            )}
            {draft.ruleType === 'range' && (
              <div className="grid-2">
                <div className="field"><label>Min</label><input className="input" type="number" value={draft.params.min ?? 0} onChange={(e) => setDraft({ ...draft, params: { ...draft.params, min: Number(e.target.value) } })} /></div>
                <div className="field"><label>Max</label><input className="input" type="number" value={draft.params.max ?? 1000000} onChange={(e) => setDraft({ ...draft, params: { ...draft.params, max: Number(e.target.value) } })} /></div>
              </div>
            )}
            {draft.ruleType === 'domain' && (
              <div className="field"><label>Allowed Values (comma-separated)</label><input className="input mono" value={(draft.params.allowedValues ?? []).join(', ')} onChange={(e) => setDraft({ ...draft, params: { allowedValues: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) } })} placeholder="ACTIVE, INACTIVE, ON_HOLD" /></div>
            )}
            {draft.ruleType === 'referential' && (
              <div className="grid-2">
                <div className="field">
                  <label>Reference Table</label>
                  <select className="select mono" value={draft.params.refTable ?? ''} onChange={(e) => setDraft({ ...draft, params: { ...draft.params, refTable: e.target.value, refColumn: workspace.tables[e.target.value]?.columns[0]?.name } })}>
                    <option value="">Select…</option>
                    {tables.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="field"><label>Reference Column</label><input className="input mono" value={draft.params.refColumn ?? ''} onChange={(e) => setDraft({ ...draft, params: { ...draft.params, refColumn: e.target.value } })} /></div>
              </div>
            )}
            {draft.ruleType === 'custom_expr' && (
              <div className="field"><label>Valid Row SQL Expression (read-only)</label><input className="input mono" value={draft.params.expression ?? ''} onChange={(e) => setDraft({ ...draft, params: { expression: e.target.value } })} placeholder="annual_spend >= 0 AND supplier_name = TRIM(supplier_name)" /></div>
            )}
            <div className="field"><label>Description</label><textarea className="textarea" rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
