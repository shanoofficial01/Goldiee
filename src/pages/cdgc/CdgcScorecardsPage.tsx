import { useNavigate } from 'react-router-dom';
import { FileBarChart2, ShieldAlert } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import { formatShortTime } from '../../engine/utils';
import { ScoreBar, StatusBadge, trustTone } from '../../components/ui';

export function CdgcScorecardsPage() {
  const { workspace } = useWorkspace();
  const navigate = useNavigate();

  if (!workspace) return null;

  const scorecards = workspace.cdgc.scorecards;
  const profiles = Object.values(workspace.cdq.profiles);
  const overallAvg = scorecards.length
    ? Math.round((scorecards.reduce((a, s) => a + s.overallScore, 0) / scorecards.length) * 10) / 10
    : 100;

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <FileBarChart2 size={19} color="#4d7c0f" /> Quality Scorecards &amp; Profiling Summaries
          </h1>
          <p className="page-subtitle">Published quality metrics fed live from CDQ rule suites and MDM entity trust calculations.</p>
        </div>
        <button className="btn btn-cdq" onClick={() => navigate('/cdq/exceptions')}>
          <ShieldAlert size={13} /> Inspect CDQ Quarantine
        </button>
      </div>

      <div className="kpi-strip">
        <div className="kpi-box"><span className="kpi-label">Avg Published Score</span><span className="kpi-value">{overallAvg}%</span><span className="kpi-meta">{scorecards.length} active scorecard(s)</span></div>
        <div className="kpi-box"><span className="kpi-label">Profiled Tables</span><span className="kpi-value">{profiles.length}</span><span className="kpi-meta">Completeness &amp; anomaly telemetry</span></div>
        <div className="kpi-box"><span className="kpi-label">Open Exceptions</span><span className="kpi-value">{workspace.cdq.exceptions.filter((e) => e.status === 'open').length}</span><span className="kpi-meta">Propagated to MDM trust</span></div>
        <div className="kpi-box"><span className="kpi-label">Active Trust Signals</span><span className="kpi-value">{workspace.cdq.trustSignals.length}</span><span className="kpi-meta">Live downgrade bindings</span></div>
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Asset Quality Scorecards</span></div>
        <div className="panel-body flush">
          {scorecards.length === 0 ? (
            <div className="empty-state">Execute a CDQ Rule Set to publish scorecards into CDGC.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Type</th>
                  <th>Overall</th>
                  <th>Completeness</th>
                  <th>Validity</th>
                  <th>Consistency</th>
                  <th>Accuracy</th>
                  <th>Failing / Total</th>
                  <th>Evaluated</th>
                </tr>
              </thead>
              <tbody>
                {scorecards.map((sc) => (
                  <tr key={sc.assetId}>
                    <td className="fw-600">{sc.assetName}</td>
                    <td><StatusBadge label={sc.assetType} tone="neutral" /></td>
                    <td style={{ width: 120 }}><ScoreBar value={sc.overallScore} /></td>
                    <td className="tabular">{sc.dimensions.completeness}%</td>
                    <td className="tabular">{sc.dimensions.validity}%</td>
                    <td className="tabular">{sc.dimensions.consistency}%</td>
                    <td className="tabular">{sc.dimensions.accuracy}%</td>
                    <td className="tabular">{sc.failingRows} / {sc.totalRows}</td>
                    <td className="text-xs muted">{formatShortTime(sc.lastEvaluatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header"><span className="panel-title">Table Profiling Summaries</span></div>
        <div className="panel-body flush">
          {profiles.length === 0 ? (
            <div className="empty-state">No tables profiled yet. Visit CDQ Profiling to scan tables.</div>
          ) : (
            <table className="data-table">
              <thead><tr><th>Table</th><th>Rows</th><th>Columns</th><th>Completeness</th><th>Uniqueness</th><th>Anomalous Rows</th><th>Last Profiled</th></tr></thead>
              <tbody>
                {profiles.map((p) => (
                  <tr key={p.tableName}>
                    <td className="mono fw-600">{p.tableName}</td>
                    <td className="tabular">{p.rowCount}</td>
                    <td className="tabular">{p.columnCount}</td>
                    <td><StatusBadge label={`${p.overallCompleteness}%`} tone={trustTone(p.overallCompleteness)} /></td>
                    <td className="tabular">{p.overallUniqueness}%</td>
                    <td>
                      <StatusBadge label={`${p.anomalies.length} suspicious`} tone={p.anomalies.length > 0 ? 'warn' : 'success'} />
                    </td>
                    <td className="text-xs muted">{formatShortTime(p.profiledAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
