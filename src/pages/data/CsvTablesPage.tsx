import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  History,
  KeyRound,
  Link2,
  Plus,
  RotateCcw,
  Table2,
  TerminalSquare,
  Trash2,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { TableFilterCondition } from '../../types/goldiee';
import { formatShortTime, makeId } from '../../engine/utils';
import { Modal, StatusBadge } from '../../components/ui';
import { DataTable, type DataTableColumn } from '../../components/DataTable';

export function CsvTablesPage() {
  const { workspace, dbVersion, uploadCsvTable, restoreTableVersion, deleteTable, queryTable } = useWorkspace();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const reloadFileRef = useRef<HTMLInputElement | null>(null);

  const tablesList = useMemo(() => (workspace ? Object.values(workspace.tables) : []), [workspace]);
  const [selectedName, setSelectedName] = useState<string>(params.get('table') ?? tablesList[0]?.name ?? '');
  const [tab, setTab] = useState<'data' | 'schema' | 'versions'>('data');
  const [filters, setFilters] = useState<TableFilterCondition[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [reloadMode, setReloadMode] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [newTableNote, setNewTableNote] = useState('');
  const [csvPaste, setCsvPaste] = useState('');
  const [sourceFileName, setSourceFileName] = useState<string | undefined>(undefined);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    const qTable = params.get('table');
    if (qTable && workspace?.tables[qTable]) {
      setSelectedName(qTable);
    } else if (!selectedName && tablesList.length > 0) {
      setSelectedName(tablesList[0].name);
    } else if (selectedName && workspace && !workspace.tables[selectedName]) {
      setSelectedName(tablesList[0]?.name ?? '');
    }
  }, [params, workspace, tablesList, selectedName]);

  const activeTable = workspace && selectedName ? workspace.tables[selectedName] : null;

  const queryRes = useMemo(() => {
    if (!activeTable || !workspace) return { columns: [], rows: [], rowCount: 0, truncated: false, elapsedMs: 0 };
    return queryTable(activeTable.name, filters, undefined, 'asc', 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTable, filters, queryTable, dbVersion]);

  if (!workspace) return null;

  const handleFileLoad = async (file: File, targetExisting?: string) => {
    const text = await file.text();
    const base = targetExisting ?? file.name.replace(/\.csv$/i, '').replace(/[^a-zA-Z0-9_]+/g, '_').toLowerCase();
    setNewTableName(base);
    setSourceFileName(file.name);
    setCsvPaste(text);
    setReloadMode(Boolean(targetExisting));
    setImportOpen(true);
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTableName.trim() || !csvPaste.trim()) return;
    uploadCsvTable(newTableName, csvPaste, {
      sourceFileName,
      note: newTableNote || (reloadMode ? 'Versioned CSV reload' : 'Initial CSV upload'),
    });
    const sanitized = newTableName.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
    setSelectedName(sanitized);
    setImportOpen(false);
    setCsvPaste('');
    setNewTableNote('');
    setSourceFileName(undefined);
    setReloadMode(false);
  };

  const dataColumns: DataTableColumn<Record<string, unknown>>[] = queryRes.columns.map((c) => ({
    key: c,
    label: c,
    sortable: true,
    render: (row) => {
      const val = row[c];
      if (val === null || val === undefined) return <span className="muted">NULL</span>;
      const str = String(val);
      return <span title={str}>{str}</span>;
    },
  }));

  const addFilter = () => {
    if (!activeTable || activeTable.columns.length === 0) return;
    setFilters((prev) => [
      ...prev,
      { id: makeId('flt'), column: activeTable.columns[0].name, operator: 'contains', value: '' },
    ]);
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Table2 size={19} color="#52318e" /> CSV Tables &amp; Database Engine
          </h1>
          <p className="page-subtitle">
            Upload CSV files as relational database tables with automatic schema inference, PK/FK hints, filtering, and versioned snapshots.
          </p>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={() => navigate('/data/sql')}>
            <TerminalSquare size={14} /> Open SQL Workbench
          </button>
          <button
            className="btn btn-dark"
            onClick={() => {
              setReloadMode(false);
              setNewTableName('');
              setCsvPaste('');
              setImportOpen(true);
            }}
          >
            <Upload size={14} /> Import CSV Table
          </button>
        </div>
      </div>

      <div
        className="split-sidebar"
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFileLoad(f);
        }}
      >
        <div className="panel" style={dragActive ? { borderColor: 'var(--accent-mdm)', borderStyle: 'dashed' } : undefined}>
          <div className="panel-header">
            <span className="panel-title">Workspace Tables ({tablesList.length})</span>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => fileRef.current?.click()}
              title="Upload CSV file"
            >
              <Plus size={13} />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileLoad(f);
                e.target.value = '';
              }}
            />
          </div>
          <div className="panel-body flush">
            {tablesList.length === 0 ? (
              <div className="empty-state">Drop a CSV file here or click Import CSV Table.</div>
            ) : (
              tablesList.map((t) => (
                <div
                  key={t.name}
                  className={`list-row${selectedName === t.name ? ' active' : ''}`}
                  onClick={() => {
                    setSelectedName(t.name);
                    setFilters([]);
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="fw-600 mono" style={{ fontSize: 12 }}>{t.name}</div>
                    <div className="text-xs muted">
                      {t.rowCount} rows · {t.columns.length} cols · v{t.currentVersion}
                    </div>
                  </div>
                  {t.isCuratedTarget ? (
                    <StatusBadge label="TARGET" tone="success" />
                  ) : t.name.startsWith('ref_') ? (
                    <StatusBadge label="REF" tone="warn" />
                  ) : (
                    <StatusBadge label="CSV" tone="neutral" />
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {activeTable ? (
          <div className="panel">
            <div className="panel-header">
              <div>
                <div className="flex-row" style={{ gap: 8 }}>
                  <span className="panel-title mono">{activeTable.name}</span>
                  <StatusBadge label={`v${activeTable.currentVersion}`} tone="info" />
                  <StatusBadge label={`${activeTable.rowCount} rows`} tone="neutral" />
                </div>
                {activeTable.description && <div className="text-xs muted" style={{ marginTop: 2 }}>{activeTable.description}</div>}
              </div>
              <div className="flex-row flex-wrap">
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setReloadMode(true);
                    setNewTableName(activeTable.name);
                    setCsvPaste('');
                    setNewTableNote(`Versioned reload of ${activeTable.name}`);
                    setImportOpen(true);
                  }}
                >
                  <Upload size={12} /> Versioned Reload
                </button>
                <input
                  ref={reloadFileRef}
                  type="file"
                  accept=".csv,text/csv"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileLoad(f, activeTable.name);
                    e.target.value = '';
                  }}
                />
                <button className="btn btn-sm" onClick={() => navigate(`/cdq/profiling?table=${encodeURIComponent(activeTable.name)}`)}>
                  <Activity size={12} /> Profile in CDQ
                </button>
                <button className="btn btn-sm" onClick={() => navigate(`/cdgc/explorer?q=${encodeURIComponent(activeTable.name)}`)}>
                  <BookOpen size={12} /> CDGC Asset
                </button>
                <button
                  className="btn btn-sm btn-danger-outline"
                  onClick={() => deleteTable(activeTable.name)}
                  title="Delete table"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>

            <div className="tabs">
              <button className={`tab-btn${tab === 'data' ? ' active' : ''}`} onClick={() => setTab('data')}>
                Data Preview ({queryRes.rowCount})
              </button>
              <button className={`tab-btn${tab === 'schema' ? ' active' : ''}`} onClick={() => setTab('schema')}>
                Schema &amp; Key Hints ({activeTable.columns.length})
              </button>
              <button className={`tab-btn${tab === 'versions' ? ' active' : ''}`} onClick={() => setTab('versions')}>
                <History size={13} /> Snapshot History ({activeTable.versions.length})
              </button>
            </div>

            {tab === 'data' && (
              <div className="panel-body stack-sm">
                <div className="flex-between flex-wrap">
                  <div className="flex-row flex-wrap">
                    <button className="btn btn-sm" onClick={addFilter}>+ Add Filter</button>
                    {filters.length > 0 && (
                      <button className="btn btn-ghost btn-sm" onClick={() => setFilters([])}>Clear filters</button>
                    )}
                  </div>
                  <span className="text-xs muted tabular">
                    {queryRes.rowCount} matching row(s) · {queryRes.elapsedMs}ms
                  </span>
                </div>

                {filters.map((f) => (
                  <div key={f.id} className="flex-row flex-wrap" style={{ gap: 6 }}>
                    <select
                      className="select"
                      style={{ width: 170 }}
                      value={f.column}
                      onChange={(e) => setFilters((prev) => prev.map((x) => (x.id === f.id ? { ...x, column: e.target.value } : x)))}
                    >
                      {activeTable.columns.map((c) => (
                        <option key={c.name} value={c.name}>{c.name}</option>
                      ))}
                    </select>
                    <select
                      className="select"
                      style={{ width: 120 }}
                      value={f.operator}
                      onChange={(e) => setFilters((prev) => prev.map((x) => (x.id === f.id ? { ...x, operator: e.target.value as TableFilterCondition['operator'] } : x)))}
                    >
                      <option value="contains">contains</option>
                      <option value="=">=</option>
                      <option value="!=">!=</option>
                      <option value=">">&gt;</option>
                      <option value="<">&lt;</option>
                      <option value="is_null">is null</option>
                      <option value="not_null">not null</option>
                    </select>
                    {f.operator !== 'is_null' && f.operator !== 'not_null' && (
                      <input
                        className="input"
                        style={{ width: 200 }}
                        value={f.value}
                        placeholder="Filter value..."
                        onChange={(e) => setFilters((prev) => prev.map((x) => (x.id === f.id ? { ...x, value: e.target.value } : x)))}
                      />
                    )}
                    <button className="btn btn-ghost btn-sm" onClick={() => setFilters((prev) => prev.filter((x) => x.id !== f.id))}>
                      Remove
                    </button>
                  </div>
                ))}

                {queryRes.error && <div className="banner banner-error">{queryRes.error}</div>}
                <DataTable
                  columns={dataColumns}
                  rows={queryRes.rows as Record<string, unknown>[]}
                  rowKey={(_r, i) => `${activeTable.name}-${i}`}
                  maxHeight={460}
                />
              </div>
            )}

            {tab === 'schema' && (
              <div className="panel-body flush">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Column</th>
                      <th>Inferred Type</th>
                      <th>Key Hints</th>
                      <th>Nulls</th>
                      <th>Uniqueness</th>
                      <th>Sample Values</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeTable.columns.map((c) => (
                      <tr key={c.name}>
                        <td className="mono fw-600">{c.name}</td>
                        <td><StatusBadge label={c.inferredType} tone="neutral" /></td>
                        <td>
                          {c.isPrimaryKeyHint && (
                            <span className="badge badge-info">
                              <KeyRound size={10} /> PK Hint
                            </span>
                          )}
                          {c.foreignKeyHint && (
                            <span className="badge badge-teal" style={{ marginLeft: 4 }}>
                              <Link2 size={10} /> FK → {c.foreignKeyHint.table}.{c.foreignKeyHint.column} ({Math.round(c.foreignKeyHint.matchRatio * 100)}%)
                            </span>
                          )}
                          {!c.isPrimaryKeyHint && !c.foreignKeyHint && <span className="muted">—</span>}
                        </td>
                        <td className="tabular">{c.nullCount}</td>
                        <td className="tabular">{Math.round(c.uniqueRatio * 100)}%</td>
                        <td className="text-xs muted mono">{c.sampleValues.slice(0, 3).join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'versions' && (
              <div className="panel-body flush">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Version</th>
                      <th>Timestamp</th>
                      <th>Rows</th>
                      <th>Delta</th>
                      <th>Note</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...activeTable.versions].reverse().map((v) => (
                      <tr key={v.version} className={v.version === activeTable.currentVersion ? 'selected' : undefined}>
                        <td className="mono fw-600">
                          v{v.version} {v.version === activeTable.currentVersion && <StatusBadge label="Live" tone="success" />}
                        </td>
                        <td className="text-xs muted">{formatShortTime(v.createdAt)}</td>
                        <td className="tabular">{v.rowCount}</td>
                        <td className="tabular">
                          {v.rowDelta > 0 ? `+${v.rowDelta}` : v.rowDelta < 0 ? `${v.rowDelta}` : '0'}
                        </td>
                        <td className="text-xs">{v.note}</td>
                        <td>
                          {v.version !== activeTable.currentVersion && (
                            <button
                              className="btn btn-sm"
                              onClick={() => restoreTableVersion(activeTable.name, v.version)}
                            >
                              <RotateCcw size={12} /> Restore
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="panel"><div className="empty-state">Select or import a CSV table to begin.</div></div>
        )}
      </div>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        maxWidth={680}
        title={reloadMode ? `Versioned Reload: ${newTableName}` : 'Import CSV as Relational Table'}
        subtitle="Leading zeros (e.g. postal codes and GTIN barcodes) are preserved automatically, and existing versions are snapshotted."
        footer={
          <>
            <button className="btn" onClick={() => setImportOpen(false)}>Cancel</button>
            <button className="btn btn-dark" form="csv-import-form" type="submit">
              {reloadMode ? 'Commit New Version' : 'Create Table'}
            </button>
          </>
        }
      >
        <form id="csv-import-form" onSubmit={handleImportSubmit} className="stack-md">
          <div className="grid-2">
            <div className="field">
              <label htmlFor="csv-table-name">Table Name (SQL identifier)</label>
              <input
                id="csv-table-name"
                className="input mono"
                required
                disabled={reloadMode}
                value={newTableName}
                onChange={(e) => setNewTableName(e.target.value)}
                placeholder="e.g. raw_new_suppliers"
              />
            </div>
            <div className="field">
              <label htmlFor="csv-table-note">Snapshot Note</label>
              <input
                id="csv-table-note"
                className="input"
                value={newTableNote}
                onChange={(e) => setNewTableNote(e.target.value)}
                placeholder="e.g. Q4 vendor refresh extract"
              />
            </div>
          </div>
          <div className="flex-row">
            <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>
              <Upload size={12} /> Choose .CSV File
            </button>
            {sourceFileName && <span className="text-xs muted">Loaded: {sourceFileName}</span>}
          </div>
          <div className="field">
            <label htmlFor="csv-paste-area">CSV Content (header row required)</label>
            <textarea
              id="csv-paste-area"
              className="textarea mono"
              rows={9}
              required
              value={csvPaste}
              onChange={(e) => setCsvPaste(e.target.value)}
              placeholder={`source_id,supplier_name,country_code,annual_spend\nNEW-001,Horizon Solar Ltd,US,1450000\nNEW-002,Fjord Marine AS,DE,880000`}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
