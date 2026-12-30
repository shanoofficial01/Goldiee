import { useState } from 'react';
import { ArrowDown, ArrowUp, RefreshCw, Scale } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { SurvivorshipStrategy } from '../../types/goldiee';
import { makeId } from '../../engine/utils';
import { StatusBadge, trustTone } from '../../components/ui';

export function MdmSurvivorshipPage() {
  const {
    workspace,
    reorderSourceSystems,
    upsertSourceSystem,
    upsertSurvivorshipRule,
    updateTrustDowngradeBinding,
    recalculateMdmTrustAndGolden,
  } = useWorkspace();

  const [entityId, setEntityId] = useState(workspace?.mdm.entities[0]?.id ?? '');

  if (!workspace) return null;

  const sortedSources = [...workspace.mdm.sourceSystems].sort((a, b) => a.rank - b.rank);
  const entity = workspace.mdm.entities.find((e) => e.id === entityId) ?? workspace.mdm.entities[0];

  const moveSource = (idx: number, dir: -1 | 1) => {
    const next = [...sortedSources];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    reorderSourceSystems(next.map((s) => s.id));
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Scale size={19} color="#1d4ed8" /> Source Ranking, Survivorship &amp; Trust Policy
          </h1>
          <p className="page-subtitle">Rank authoritative systems, choose attribute-level survivorship rules, and tune CDQ-driven trust downgrades.</p>
        </div>
        <button className="btn btn-primary" onClick={recalculateMdmTrustAndGolden}>
          <RefreshCw size={13} /> Recalculate All Golden Records
        </button>
      </div>

      <div className="split-2">
        <div className="panel">
          <div className="panel-header"><span className="panel-title">Source System Ranking &amp; Base Trust</span></div>
          <div className="panel-body flush">
            <table className="data-table">
              <thead><tr><th>Rank</th><th>Source</th><th>Base Trust</th><th>Order</th></tr></thead>
              <tbody>
                {sortedSources.map((s, idx) => (
                  <tr key={s.id}>
                    <td className="mono fw-600">#{s.rank}</td>
                    <td>
                      <span className="badge mono" style={{ background: s.color, color: '#fff', marginRight: 6 }}>{s.code}</span>
                      {s.name}
                    </td>
                    <td>
                      <div className="flex-row">
                        <input
                          type="number"
                          className="input tabular"
                          style={{ width: 68, height: 26 }}
                          min={10}
                          max={100}
                          value={s.baseTrust}
                          onChange={(e) => upsertSourceSystem({ ...s, baseTrust: Number(e.target.value) })}
                        />
                        <StatusBadge label={`${s.baseTrust}%`} tone={trustTone(s.baseTrust)} />
                      </div>
                    </td>
                    <td>
                      <div className="flex-row" style={{ gap: 2 }}>
                        <button className="btn btn-ghost btn-sm" disabled={idx === 0} onClick={() => moveSource(idx, -1)} aria-label="Move up"><ArrowUp size={13} /></button>
                        <button className="btn btn-ghost btn-sm" disabled={idx === sortedSources.length - 1} onClick={() => moveSource(idx, 1)} aria-label="Move down"><ArrowDown size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header"><span className="panel-title">CDQ → MDM Trust Downgrade Rules</span></div>
          <div className="panel-body flush">
            <table className="data-table">
              <thead><tr><th>Active</th><th>CDQ Severity</th><th>Penalty (pts)</th><th>Effect</th></tr></thead>
              <tbody>
                {workspace.mdm.trustDowngradeBindings.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={b.enabled}
                        onChange={(e) => updateTrustDowngradeBinding({ ...b, enabled: e.target.checked })}
                      />
                    </td>
                    <td><StatusBadge label={b.cdqSeverity.toUpperCase()} tone={b.cdqSeverity === 'critical' ? 'error' : b.cdqSeverity === 'high' ? 'orange' : 'warn'} /></td>
                    <td>
                      <input
                        type="number"
                        className="input tabular"
                        style={{ width: 72, height: 26 }}
                        min={0}
                        max={60}
                        value={b.penaltyPoints}
                        onChange={(e) => updateTrustDowngradeBinding({ ...b, penaltyPoints: Number(e.target.value) })}
                      />
                    </td>
                    <td className="text-xs muted">{b.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {entity && (
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Field-Level Survivorship Matrix</span>
            <select className="select" style={{ width: 180 }} value={entity.id} onChange={(e) => setEntityId(e.target.value)}>
              {workspace.mdm.entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </div>
          <div className="panel-body flush">
            <table className="data-table">
              <thead><tr><th>Attribute</th><th>Type</th><th>Survivorship Strategy</th><th>Preferred Source</th><th>Description</th></tr></thead>
              <tbody>
                {entity.attributes.filter((a) => !a.isSurrogateKey).map((a) => {
                  const rule = workspace.mdm.survivorshipRules.find((r) => r.entityId === entity.id && r.attributeName === a.name);
                  const strategy: SurvivorshipStrategy = rule?.strategy ?? 'source_ranking';
                  return (
                    <tr key={a.name}>
                      <td className="mono fw-600">{a.name}</td>
                      <td><StatusBadge label={a.dataType} tone="neutral" /></td>
                      <td>
                        <select
                          className="select"
                          style={{ width: 190, height: 26 }}
                          value={strategy}
                          onChange={(e) =>
                            upsertSurvivorshipRule({
                              id: rule?.id ?? makeId('sv'),
                              entityId: entity.id,
                              attributeName: a.name,
                              strategy: e.target.value as SurvivorshipStrategy,
                              preferredSourceId: rule?.preferredSourceId ?? sortedSources[0]?.id,
                              description: rule?.description,
                            })
                          }
                        >
                          <option value="source_ranking">Source Ranking</option>
                          <option value="highest_trust">Highest Effective Trust</option>
                          <option value="most_recent">Most Recent Update</option>
                          <option value="most_complete">Most Complete Record</option>
                          <option value="longest_value">Longest Non-Blank Value</option>
                          <option value="specific_source">Specific Source</option>
                        </select>
                      </td>
                      <td>
                        {strategy === 'specific_source' ? (
                          <select
                            className="select"
                            style={{ width: 140, height: 26 }}
                            value={rule?.preferredSourceId ?? sortedSources[0]?.id ?? ''}
                            onChange={(e) =>
                              upsertSurvivorshipRule({
                                id: rule?.id ?? makeId('sv'),
                                entityId: entity.id,
                                attributeName: a.name,
                                strategy,
                                preferredSourceId: e.target.value,
                              })
                            }
                          >
                            {sortedSources.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}
                          </select>
                        ) : (
                          <span className="muted text-xs">—</span>
                        )}
                      </td>
                      <td className="text-xs muted">{rule?.description ?? 'Applies dynamically across merged XREF clusters.'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
