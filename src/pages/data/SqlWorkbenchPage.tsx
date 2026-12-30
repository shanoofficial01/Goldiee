import { useMemo, useState } from 'react';
import { Download, KeyRound, Play, TerminalSquare } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import { downloadBlob, rowsToCsv } from '../../engine/utils';
import type { SqlQueryResult } from '../../types/goldiee';
import { DataTable, type DataTableColumn } from '../../components/DataTable';
import { StatusBadge } from '../../components/ui';

export function SqlWorkbenchPage() {
  const { workspace, executeSql, notify } = useWorkspace();
  const tableNames = useMemo(() => (workspace ? Object.keys(workspace.tables) : []), [workspace]);

  const defaultSql = useMemo(() => {
    if (!workspace) return 'SELECT 1 AS ok;';
    if (workspace.tables.raw_ariba_suppliers && workspace.tables.ref_countries) {
      return `SELECT a.source_id, a.supplier_name, a.tax_id, a.country_code,\n       COALESCE(r.country_name, 'INVALID COUNTRY') AS country_label,\n       a.annual_spend\nFROM raw_ariba_suppliers a\nLEFT JOIN ref_countries r ON a.country_code = r.country_code\nORDER BY a.annual_spend DESC;`;
    }
    return tableNames[0] ? `SELECT * FROM "${tableNames[0]}" LIMIT 50;` : 'SELECT 1 AS ok;';
  }, [workspace, tableNames]);

  const [sql, setSql] = useState(defaultSql);
  const [result, setResult] = useState<SqlQueryResult | null>(() => null);
  const [history, setHistory] = useState<string[]>([]);

  if (!workspace) return null;

  const run = (overrideSql?: string) => {
    const query = (overrideSql ?? sql).trim();
    if (!query) return;
    const res = executeSql(query);
    setResult(res);
    setHistory((prev) => [query, ...prev.filter((h) => h !== query)].slice(0, 8));
  };

  const snippets = [
    {
      label: 'Join Ariba + Country Ref',
      sql: `SELECT a.source_id, a.supplier_name, a.country_code, r.country_name\nFROM raw_ariba_suppliers a\nLEFT JOIN ref_countries r ON a.country_code = r.country_code;`,
      show: Boolean(workspace.tables.raw_ariba_suppliers && workspace.tables.ref_countries),
    },
    {
      label: 'Find Duplicate Tax IDs',
      sql: `SELECT tax_id, COUNT(*) AS cnt, GROUP_CONCAT(supplier_name, ' | ') AS names\nFROM (\n  SELECT tax_id, supplier_name FROM raw_erp_suppliers\n  UNION ALL\n  SELECT tax_id, supplier_name FROM raw_ariba_suppliers\n)\nGROUP BY tax_id HAVING COUNT(*) > 1;`,
      show: Boolean(workspace.tables.raw_erp_suppliers && workspace.tables.raw_ariba_suppliers),
    },
    {
      label: 'Flag Legacy Placeholders',
      sql: `SELECT source_id, supplier_name, tax_id, email, country_code\nFROM raw_legacy_vendors\nWHERE UPPER(email) IN ('TBD','UNKNOWN','N/A') OR UPPER(tax_id) IN ('TBD','UNKNOWN','N/A');`,
      show: Boolean(workspace.tables.raw_legacy_vendors),
    },
    {
      label: 'Preview First Table',
      sql: tableNames[0] ? `SELECT * FROM "${tableNames[0]}" LIMIT 25;` : 'SELECT 1;',
      show: tableNames.length > 0,
    },
  ].filter((s) => s.show);

  const columns: DataTableColumn<Record<string, unknown>>[] = (result?.columns ?? []).map((c) => ({
    key: c,
    label: c,
    sortable: true,
  }));

  const exportCsv = () => {
    if (!result || result.columns.length === 0) return;
    downloadBlob(rowsToCsv(result.columns, result.rows), 'goldiee_query_result.csv', 'text/csv');
    notify('success', 'Exported query results to CSV');
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <TerminalSquare size={19} color="#52318e" /> SQL Query Workbench
          </h1>
          <p className="page-subtitle">Run live relational SQL joins, aggregations, and anomaly checks directly across all workspace tables.</p>
        </div>
        <div className="page-actions">
          {result && !result.error && result.rows.length > 0 && (
            <button className="btn btn-sm" onClick={exportCsv}>
              <Download size={13} /> Export CSV
            </button>
          )}
          <button className="btn btn-dark" onClick={() => run()}>
            <Play size={13} /> Run Query
          </button>
        </div>
      </div>

      <div className="split-sidebar">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Database Schema ({tableNames.length})</span>
          </div>
          <div className="panel-body stack-sm" style={{ maxHeight: 560, overflowY: 'auto' }}>
            {tableNames.map((tn) => {
              const meta = workspace.tables[tn];
              return (
                <div key={tn} style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: 8 }}>
                  <div className="flex-between">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm mono"
                      style={{ padding: '0 4px', fontWeight: 700, height: 22 }}
                      onClick={() => {
                        const q = `SELECT * FROM "${tn}" LIMIT 100;`;
                        setSql(q);
                        run(q);
                      }}
                    >
                      {tn}
                    </button>
                    <span className="text-xs muted tabular">{meta.rowCount}r</span>
                  </div>
                  <div className="stack-sm" style={{ gap: 2, marginTop: 4, paddingLeft: 8 }}>
                    {meta.columns.map((c) => (
                      <div key={c.name} className="flex-between text-xs">
                        <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                          {c.isPrimaryKeyHint && <KeyRound size={9} style={{ marginRight: 3, verticalAlign: -1 }} />}
                          {c.name}
                        </span>
                        <span className="muted mono" style={{ fontSize: 10 }}>{c.inferredType}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="stack-md">
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">SQL Editor</span>
              <div className="flex-row flex-wrap">
                {snippets.map((s) => (
                  <button
                    key={s.label}
                    className="btn btn-sm"
                    onClick={() => {
                      setSql(s.sql);
                      run(s.sql);
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="panel-body stack-sm">
              <textarea
                aria-label="SQL query editor"
                className="textarea mono"
                rows={7}
                value={sql}
                onChange={(e) => setSql(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    run();
                  }
                }}
              />
              <div className="flex-between">
                <span className="text-xs muted">Tip: Press Ctrl/⌘ + Enter to execute. Click any table name to inspect rows.</span>
                {result && !result.error && (
                  <div className="flex-row">
                    <StatusBadge label={`${result.rowCount} row(s)`} tone="success" />
                    <StatusBadge label={`${result.elapsedMs} ms`} tone="neutral" />
                    {result.truncated && <StatusBadge label="Showing first 500" tone="warn" />}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Results</span>
            </div>
            <div className="panel-body flush">
              {!result ? (
                <div className="empty-state">Execute a query above or click a starter snippet to inspect results.</div>
              ) : result.error ? (
                <div style={{ padding: 14 }}>
                  <div className="banner banner-error mono">{result.error}</div>
                </div>
              ) : (
                <DataTable
                  columns={columns}
                  rows={result.rows as Record<string, unknown>[]}
                  rowKey={(_r, i) => `sql-${i}`}
                  maxHeight={380}
                />
              )}
            </div>
          </div>

          {history.length > 0 && (
            <div className="panel">
              <div className="panel-header"><span className="panel-title">Query History</span></div>
              <div className="panel-body flush">
                {history.map((h, i) => (
                  <div
                    key={i}
                    className="list-row"
                    onClick={() => {
                      setSql(h);
                      run(h);
                    }}
                  >
                    <span className="mono text-xs" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h}</span>
                    <span className="text-xs muted">Re-run</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
