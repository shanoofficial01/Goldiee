import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, AlertTriangle, RefreshCw } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import { ScoreBar, StatusBadge, severityTone } from '../../components/ui';

export function CdqProfilingPage() {
  const { workspace, runTableProfile } = useWorkspace();
  const [params] = useSearchParams();
  const tableNames = workspace ? Object.keys(workspace.tables) : [];
  const [selectedTable, setSelectedTable] = useState(
    params.get('table') ?? (tableNames.includes('raw_ariba_suppliers') ? 'raw_ariba_suppliers' : tableNames[0] ?? '')
  );

  if (!workspace) return null;

  const profile = workspace.cdq.profiles[selectedTable];

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Activity size={19} color="#c0267a" /> Profiling &amp; Anomaly Detection
          </h1>
          <p className="page-subtitle">Inspect column completeness, uniqueness, value distributions, patterns, and suspicious outlier/placeholder rows.</p>
        </div>
        <div className="page-actions">
          <select className="select mono" style={{ width: 220 }} value={selectedTable} onChange={(e) => setSelectedTable(e.target.value)}>
            {tableNames.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button className="btn btn-cdq" onClick={() => selectedTable && runTableProfile(selectedTable)}>
            <RefreshCw size={13} /> Run Profile
          </button>
        </div>
      </div>

      {!profile ? (
        <div className="panel"><div className="empty-state">Select a table and click <strong>Run Profile</strong> to compute distributions and detect anomalies.</div></div>
      ) : (
        <div className="stack-md">
          <div className="kpi-strip">
            <div className="kpi-box"><span className="kpi-label">Total Rows</span><span className="kpi-value">{profile.rowCount}</span></div>
            <div className="kpi-box"><span className="kpi-label">Columns</span><span className="kpi-value">{profile.columnCount}</span></div>
            <div className="kpi-box"><span className="kpi-label">Avg Completeness</span><span className="kpi-value">{profile.overallCompleteness}%</span></div>
            <div className="kpi-box"><span className="kpi-label">Suspicious Rows</span><span className="kpi-value" style={{ color: profile.anomalies.length > 0 ? '#9d174d' : '#4d7c0f' }}>{profile.anomalies.length}</span></div>
          </div>

          <div className="panel">
            <div className="panel-header"><span className="panel-title">Column Profile Summary — {profile.tableName}</span></div>
            <div className="panel-body flush">
              <table className="data-table">
                <thead>
                  <tr><th>Column</th><th>Type</th><th>Completeness</th><th>Nulls</th><th>Distinct</th><th>Uniqueness</th><th>Min / Max</th><th>Top Pattern</th><th>Anomalies</th></tr>
                </thead>
                <tbody>
                  {profile.columns.map((c) => (
                    <tr key={c.columnName}>
                      <td className="mono fw-600">{c.columnName}</td>
                      <td><StatusBadge label={c.sqlType} tone="neutral" /></td>
                      <td style={{ width: 120 }}><ScoreBar value={c.completenessPct} /></td>
                      <td className="tabular">{c.nullCount}</td>
                      <td className="tabular">{c.distinctCount}</td>
                      <td className="tabular">{c.uniquenessPct}%</td>
                      <td className="mono text-xs">{String(c.min ?? '—')} … {String(c.max ?? '—')}</td>
                      <td className="mono text-xs">{c.topPatterns[0]?.pattern ?? '—'}</td>
                      <td>{c.anomalyCount > 0 ? <StatusBadge label={`${c.anomalyCount} flag(s)`} tone="warn" /> : <StatusBadge label="Clean" tone="success" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title"><AlertTriangle size={14} color="#9d174d" /> Suspicious &amp; Anomalous Rows ({profile.anomalies.length})</span>
            </div>
            <div className="panel-body flush">
              {profile.anomalies.length === 0 ? (
                <div className="empty-state">No anomalies detected in {profile.tableName}.</div>
              ) : (
                <table className="data-table">
                  <thead><tr><th>Row #</th><th>Severity</th><th>Record Snippet</th><th>Detected Anomaly Reasons</th></tr></thead>
                  <tbody>
                    {profile.anomalies.map((a) => (
                      <tr key={a.rowIndex} className="row-alert">
                        <td className="mono tabular">{a.rowIndex + 1}</td>
                        <td><StatusBadge label={a.severity} tone={severityTone(a.severity)} /></td>
                        <td className="mono text-xs" style={{ maxWidth: 280 }}>
                          {Object.entries(a.rowData).slice(0, 3).map(([k, v]) => `${k}=${v ?? 'NULL'}`).join(', ')}
                        </td>
                        <td style={{ maxWidth: 420, whiteSpace: 'normal' }} className="text-xs">
                          {a.reasons.join(' · ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
