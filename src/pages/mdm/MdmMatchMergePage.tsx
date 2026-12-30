import { useMemo, useState } from 'react';
import { GitMerge, Play, Plus, ShieldCheck, X } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { MatchCandidate, MatchMethod, MatchRule } from '../../types/goldiee';
import { makeId } from '../../engine/utils';
import { Modal, ScoreBar, StatusBadge } from '../../components/ui';

export function MdmMatchMergePage() {
  const { workspace, upsertMatchRule, runMatchJob, mergePair, autoMergeAboveThreshold, rejectCandidate } = useWorkspace();
  const [selectedRuleId, setSelectedRuleId] = useState<string>(workspace?.mdm.matchRules[0]?.id ?? '');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [draftRule, setDraftRule] = useState<MatchRule | null>(null);

  const pendingCandidates = useMemo(() => {
    if (!workspace) return [];
    return workspace.mdm.matchCandidates.filter((c) => c.status === 'pending');
  }, [workspace]);

  const activeCand: MatchCandidate | undefined =
    pendingCandidates.find((c) => c.id === selectedCandidateId) ?? pendingCandidates[0];

  if (!workspace) return null;

  const activeRule = workspace.mdm.matchRules.find((r) => r.id === selectedRuleId) ?? workspace.mdm.matchRules[0];
  const grMap = new Map(workspace.mdm.goldenRecords.map((g) => [g.goldenId, g]));

  const recA = activeCand ? grMap.get(activeCand.goldenIdA) : undefined;
  const recB = activeCand ? grMap.get(activeCand.goldenIdB) : undefined;
  const activeEntity = activeCand ? workspace.mdm.entities.find((e) => e.id === activeCand.entityId) : undefined;

  const openNewRule = () => {
    const ent = workspace.mdm.entities[0];
    if (!ent) return;
    setDraftRule({
      id: makeId('mr'),
      entityId: ent.id,
      name: 'New Match Rule',
      description: 'Custom weighted matching rule.',
      enabled: true,
      autoMergeThreshold: 90,
      reviewThreshold: 70,
      fieldWeights: [{ attribute: ent.businessKeyAttribute, method: 'exact', weight: 100 }],
    });
    setRuleModalOpen(true);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <GitMerge size={19} color="#1d4ed8" /> Match &amp; Merge Engine
          </h1>
          <p className="page-subtitle">
            Configure fuzzy/exact match rules, review candidate pairs side-by-side, merge manually or automatically, and respect Do-Not-Match guards.
          </p>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={openNewRule}>
            <Plus size={13} /> New Match Rule
          </button>
          {activeRule && (
            <>
              <button className="btn" onClick={() => autoMergeAboveThreshold(activeRule.id)}>
                Auto-Merge ≥ {activeRule.autoMergeThreshold}%
              </button>
              <button className="btn btn-primary" onClick={() => runMatchJob(activeRule.id)}>
                <Play size={13} /> Run Match Engine
              </button>
            </>
          )}
        </div>
      </div>

      {/* Match Rules Strip */}
      {workspace.mdm.matchRules.length === 0 ? (
        <div className="panel">
          <div className="empty-state">
            <div className="empty-icon-circle" style={{ background: '#dbeafe', color: '#2563eb' }}>
              <GitMerge size={24} />
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16, color: 'var(--text-primary)' }}>
              No Match Rules Yet
            </div>
            <p className="text-xs muted" style={{ maxWidth: 460 }}>
              {workspace.mdm.entities.length === 0
                ? 'First create an MDM Entity and load records, then build a weighted fuzzy/exact match rule here to catch duplicates!'
                : 'Create a weighted match rule (e.g., exact tax_id + fuzzy supplier_name) to detect duplicate golden records.'}
            </p>
            <button className="btn btn-primary btn-sm" disabled={workspace.mdm.entities.length === 0} onClick={openNewRule}>
              <Plus size={13} /> Create First Match Rule
            </button>
          </div>
        </div>
      ) : (
      <div className="grid-2">
        {workspace.mdm.matchRules.map((rule) => (
          <div
            key={rule.id}
            className="panel"
            style={{
              cursor: 'pointer',
              borderColor: activeRule?.id === rule.id ? 'var(--accent-mdm)' : 'var(--border-subtle)',
            }}
            onClick={() => setSelectedRuleId(rule.id)}
          >
            <div className="panel-header">
              <div>
                <div className="panel-title">{rule.name}</div>
                <div className="text-xs muted">{rule.description}</div>
              </div>
              <button
                className="btn btn-sm"
                onClick={(e) => {
                  e.stopPropagation();
                  setDraftRule(JSON.parse(JSON.stringify(rule)) as MatchRule);
                  setRuleModalOpen(true);
                }}
              >
                Edit Rule
              </button>
            </div>
            <div className="panel-body flex-row flex-wrap" style={{ gap: 10 }}>
              <StatusBadge label={`Auto ≥ ${rule.autoMergeThreshold}%`} tone="success" />
              <StatusBadge label={`Review ≥ ${rule.reviewThreshold}%`} tone="warn" />
              {rule.fieldWeights.map((fw, i) => (
                <span key={i} className="badge badge-neutral mono">
                  {fw.attribute}: {fw.method} ({fw.weight}w)
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      )}

      {workspace.mdm.doNotMatchPairs.length > 0 && (
        <div className="banner banner-info">
          <ShieldCheck size={16} />
          <div>
            <strong>{workspace.mdm.doNotMatchPairs.length} active Do-Not-Match exclusion(s)</strong> from prior unmerges prevent false re-merging during match jobs.
          </div>
        </div>
      )}

      <div className="split-wide-right">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Candidate Pairs ({pendingCandidates.length})</span>
          </div>
          <div className="panel-body flush">
            {pendingCandidates.length === 0 ? (
              <div className="empty-state">No pending match candidates. Click Run Match Engine to scan golden records.</div>
            ) : (
              pendingCandidates.map((c) => {
                const a = grMap.get(c.goldenIdA);
                const b = grMap.get(c.goldenIdB);
                const labelA = String(a?.resolvedAttributes.supplier_name ?? a?.resolvedAttributes.company_name ?? c.goldenIdA);
                const labelB = String(b?.resolvedAttributes.supplier_name ?? b?.resolvedAttributes.company_name ?? c.goldenIdB);
                return (
                  <div
                    key={c.id}
                    className={`list-row${activeCand?.id === c.id ? ' active' : ''}`}
                    onClick={() => setSelectedCandidateId(c.id)}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="flex-between">
                        <span className="mono text-xs fw-600">{c.goldenIdA} ↔ {c.goldenIdB}</span>
                        <StatusBadge
                          label={c.recommendation === 'auto_merge' ? 'Auto Ready' : 'Review'}
                          tone={c.recommendation === 'auto_merge' ? 'success' : 'warn'}
                        />
                      </div>
                      <div className="text-xs muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                        {labelA} / {labelB}
                      </div>
                      <div style={{ marginTop: 5 }}>
                        <ScoreBar value={c.score} />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Side-by-Side Merge Preview</span>
            {activeCand && recA && recB && (
              <div className="flex-row">
                <button className="btn btn-sm" onClick={() => rejectCandidate(activeCand.id)}>
                  <X size={12} /> Not a Match
                </button>
                <button
                  className="btn btn-sm btn-primary"
                  onClick={() =>
                    mergePair(
                      activeCand.id,
                      activeCand.entityId,
                      recA.goldenId,
                      recB.goldenId,
                      activeCand.score,
                      `Manual steward merge (${activeCand.score}% score)`
                    )
                  }
                >
                  <GitMerge size={12} /> Merge into {recA.goldenId}
                </button>
              </div>
            )}
          </div>
          {activeCand && recA && recB && activeEntity ? (
            <div className="panel-body stack-md">
              <div className="grid-3">
                {activeCand.fieldScores.map((fs) => (
                  <div key={fs.attribute} className="kpi-box">
                    <span className="kpi-label">{fs.attribute} ({fs.method})</span>
                    <span className="kpi-value" style={{ fontSize: 16 }}>{Math.round(fs.similarity * 100)}%</span>
                    <span className="kpi-meta">Weight {fs.weight} → +{fs.weightedScore} pts</span>
                  </div>
                ))}
              </div>
              <table className="diff-table">
                <thead>
                  <tr>
                    <th>Attribute</th>
                    <th>Survivor ({recA.goldenId})</th>
                    <th>Candidate ({recB.goldenId})</th>
                    <th>Projected Winner</th>
                  </tr>
                </thead>
                <tbody>
                  {activeEntity.attributes.filter((a) => !a.isSurrogateKey).map((a) => {
                    const va = recA.resolvedAttributes[a.name];
                    const vb = recB.resolvedAttributes[a.name];
                    const differs = String(va ?? '') !== String(vb ?? '');
                    return (
                      <tr key={a.name}>
                        <td className="fw-600">{a.name}</td>
                        <td>{String(va ?? '—')}</td>
                        <td className={differs ? 'diff-changed-before' : undefined}>{String(vb ?? '—')}</td>
                        <td className={differs ? 'diff-changed-after' : undefined}>{String(va ?? vb ?? '—')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">Select a candidate pair to inspect field similarities and projected golden values.</div>
          )}
        </div>
      </div>

      {/* Rule Editor Modal */}
      <Modal
        open={ruleModalOpen && Boolean(draftRule)}
        onClose={() => setRuleModalOpen(false)}
        maxWidth={660}
        title="Configure Match Rule"
        footer={
          <>
            <button className="btn" onClick={() => setRuleModalOpen(false)}>Cancel</button>
            <button
              className="btn btn-primary"
              onClick={() => {
                if (draftRule) upsertMatchRule(draftRule);
                setRuleModalOpen(false);
              }}
            >
              Save Match Rule
            </button>
          </>
        }
      >
        {draftRule && (
          <div className="stack-md">
            <div className="grid-2">
              <div className="field">
                <label>Rule Name</label>
                <input className="input" value={draftRule.name} onChange={(e) => setDraftRule({ ...draftRule, name: e.target.value })} />
              </div>
              <div className="field">
                <label>Target Entity</label>
                <select className="select" value={draftRule.entityId} onChange={(e) => setDraftRule({ ...draftRule, entityId: e.target.value })}>
                  {workspace.mdm.entities.map((ent) => (
                    <option key={ent.id} value={ent.id}>{ent.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Auto-Merge Threshold (%)</label>
                <input className="input" type="number" min={50} max={100} value={draftRule.autoMergeThreshold} onChange={(e) => setDraftRule({ ...draftRule, autoMergeThreshold: Number(e.target.value) })} />
              </div>
              <div className="field">
                <label>Manual Review Threshold (%)</label>
                <input className="input" type="number" min={20} max={100} value={draftRule.reviewThreshold} onChange={(e) => setDraftRule({ ...draftRule, reviewThreshold: Number(e.target.value) })} />
              </div>
            </div>
            <div className="field">
              <div className="flex-between">
                <label>Weighted Field Matchers</label>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    setDraftRule({
                      ...draftRule,
                      fieldWeights: [...draftRule.fieldWeights, { attribute: 'supplier_name', method: 'jaro_winkler', weight: 20 }],
                    })
                  }
                >
                  + Add Field
                </button>
              </div>
              {draftRule.fieldWeights.map((fw, idx) => (
                <div key={idx} className="grid-4" style={{ gap: 6, marginTop: 6, gridTemplateColumns: '1fr 1fr 80px auto' }}>
                  <input
                    className="input mono"
                    value={fw.attribute}
                    onChange={(e) => {
                      const next = [...draftRule.fieldWeights];
                      next[idx] = { ...fw, attribute: e.target.value };
                      setDraftRule({ ...draftRule, fieldWeights: next });
                    }}
                  />
                  <select
                    className="select"
                    value={fw.method}
                    onChange={(e) => {
                      const next = [...draftRule.fieldWeights];
                      next[idx] = { ...fw, method: e.target.value as MatchMethod };
                      setDraftRule({ ...draftRule, fieldWeights: next });
                    }}
                  >
                    <option value="exact">Exact</option>
                    <option value="jaro_winkler">Jaro-Winkler</option>
                    <option value="levenshtein">Levenshtein</option>
                    <option value="token_jaccard">Token Jaccard</option>
                    <option value="digits_only">Digits Only</option>
                  </select>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    value={fw.weight}
                    onChange={(e) => {
                      const next = [...draftRule.fieldWeights];
                      next[idx] = { ...fw, weight: Number(e.target.value) };
                      setDraftRule({ ...draftRule, fieldWeights: next });
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setDraftRule({ ...draftRule, fieldWeights: draftRule.fieldWeights.filter((_, i) => i !== idx) })}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
