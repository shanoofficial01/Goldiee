import Papa from 'papaparse';
import type {
  ColumnSchema,
  CsvTableMeta,
  ForeignKeyHint,
  InferredColumnType,
  SqlQueryResult,
  TableFilterCondition,
  TableVersionSnapshot,
} from '../types/goldiee';
import {
  type Database,
  getTableRowCount,
  getTableRows,
  normalizeSqlValue,
  quoteIdent,
  sanitizeSqlIdent,
  tableExists,
  writeRowsToTable,
} from './sqliteEngine';
import { nowIso } from './utils';

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
  errors: string[];
}

export function parseCsvText(csvText: string): ParsedCsv {
  const result = Papa.parse<Record<string, string>>(csvText.trim(), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });
  const rawHeaders = (result.meta.fields ?? []).filter((h) => h.length > 0);
  const seen = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const clean = sanitizeSqlIdent(h);
    const count = seen.get(clean) ?? 0;
    seen.set(clean, count + 1);
    return count === 0 ? clean : `${clean}_${count + 1}`;
  });
  const headerMap = new Map<string, string>();
  rawHeaders.forEach((raw, idx) => headerMap.set(raw, headers[idx]));

  const rows = result.data.map((rawRow) => {
    const mapped: Record<string, string> = {};
    rawHeaders.forEach((raw, idx) => {
      const target = headers[idx];
      const v = rawRow[raw];
      mapped[target] = v === undefined || v === null ? '' : String(v);
    });
    return mapped;
  });

  const errors = result.errors.map((e) => `Row ${e.row ?? '?'}: ${e.message}`);
  return { headers, rows, errors };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const LEADING_ZERO_INT_RE = /^-?0\d+$/;
const INT_RE = /^-?\d+$/;
const REAL_RE = /^-?\d+\.\d+$/;
const BOOL_VALUES = new Set(['true', 'false', 'yes', 'no']);

function inferColumnType(values: string[]): { inferredType: InferredColumnType; sqlType: 'INTEGER' | 'REAL' | 'TEXT' } {
  const nonEmpty = values.map((v) => v.trim()).filter((v) => v.length > 0);
  if (nonEmpty.length === 0) return { inferredType: 'TEXT', sqlType: 'TEXT' };

  // Never coerce leading-zero strings like postal codes "07030" or IDs "00123" to numbers
  if (nonEmpty.some((v) => LEADING_ZERO_INT_RE.test(v))) {
    return { inferredType: 'TEXT', sqlType: 'TEXT' };
  }

  if (nonEmpty.every((v) => BOOL_VALUES.has(v.toLowerCase()))) {
    return { inferredType: 'BOOLEAN', sqlType: 'TEXT' };
  }
  if (nonEmpty.every((v) => INT_RE.test(v))) {
    return { inferredType: 'INTEGER', sqlType: 'INTEGER' };
  }
  if (nonEmpty.every((v) => INT_RE.test(v) || REAL_RE.test(v))) {
    return { inferredType: 'REAL', sqlType: 'REAL' };
  }
  if (nonEmpty.every((v) => ISO_DATE_RE.test(v))) {
    return { inferredType: 'DATE', sqlType: 'TEXT' };
  }
  return { inferredType: 'TEXT', sqlType: 'TEXT' };
}

export function inferTableSchema(
  tableName: string,
  headers: string[],
  rows: Record<string, string | number | null>[],
  existingTableValues?: Record<string, { pkColumns: string[]; columnValues: Record<string, Set<string>> }>
): ColumnSchema[] {
  const total = rows.length;
  const cols: ColumnSchema[] = headers.map((col, idx) => {
    const rawVals = rows.map((r) => (r[col] === null || r[col] === undefined ? '' : String(r[col])));
    const nonEmpty = rawVals.map((v) => v.trim()).filter((v) => v.length > 0);
    const nullCount = total - nonEmpty.length;
    const distinctSet = new Set(nonEmpty);
    const distinctCount = distinctSet.size;
    const uniqueRatio = nonEmpty.length > 0 ? Math.round((distinctCount / nonEmpty.length) * 1000) / 1000 : 0;
    const { inferredType, sqlType } = inferColumnType(nonEmpty);

    const lower = col.toLowerCase();
    const looksLikeKey = /(?:^id$|_id$|_code$|_key$|^sku$|^code$)/.test(lower);
    const isPrimaryKeyHint =
      total > 0 && nullCount === 0 && uniqueRatio === 1 && (looksLikeKey || (idx === 0 && distinctCount >= 1));

    return {
      name: col,
      sqlType,
      inferredType,
      nullable: nullCount > 0,
      nullCount,
      distinctCount,
      uniqueRatio,
      isPrimaryKeyHint,
      foreignKeyHint: undefined,
      sampleValues: Array.from(distinctSet).slice(0, 5),
    };
  });

  // Ensure at most one primary key hint per table (prefer explicit *_id/*_code)
  const pkCandidates = cols.filter((c) => c.isPrimaryKeyHint);
  if (pkCandidates.length > 1) {
    const chosen =
      pkCandidates.find((c) => /(?:^id$|_id$|_key$|^sku$)/.test(c.name.toLowerCase())) ??
      pkCandidates.find((c) => /(?:_code$|^code$)/.test(c.name.toLowerCase())) ??
      pkCandidates[0];
    cols.forEach((c) => {
      c.isPrimaryKeyHint = c.name === chosen.name;
    });
  }

  // Now check FK hints against existing tables' PK columns for all non-PK columns
  if (existingTableValues) {
    for (const colSchema of cols) {
      if (colSchema.isPrimaryKeyHint) continue;
      const lower = colSchema.name.toLowerCase();
      const nonEmpty = rows
        .map((r) => (r[colSchema.name] === null || r[colSchema.name] === undefined ? '' : String(r[colSchema.name]).trim()))
        .filter((v) => v.length > 0);
      if (nonEmpty.length < 2) continue;
      const distinctSet = new Set(nonEmpty);
      let best: ForeignKeyHint | undefined;
      for (const [otherTable, meta] of Object.entries(existingTableValues)) {
        if (otherTable === tableName) continue;
        for (const pkCol of meta.pkColumns) {
          const targetSet = meta.columnValues[pkCol];
          if (!targetSet || targetSet.size === 0) continue;
          const nameHint =
            lower === pkCol.toLowerCase() ||
            lower.endsWith(`_${pkCol.toLowerCase()}`) ||
            (lower.includes('country') && pkCol.toLowerCase().includes('country'));
          let matches = 0;
          for (const v of distinctSet) {
            if (targetSet.has(v)) matches++;
          }
          const matchRatio = matches / distinctSet.size;
          if ((matchRatio >= 0.7 || (nameHint && matchRatio >= 0.5)) && (!best || matchRatio > best.matchRatio)) {
            best = {
              table: otherTable,
              column: pkCol,
              matchRatio: Math.round(matchRatio * 100) / 100,
            };
          }
        }
      }
      colSchema.foreignKeyHint = best;
    }
  }

  return cols;
}

function buildExistingLookup(
  db: Database,
  existingMetas: Record<string, CsvTableMeta>,
  excludeTable: string
): Record<string, { pkColumns: string[]; columnValues: Record<string, Set<string>> }> {
  const out: Record<string, { pkColumns: string[]; columnValues: Record<string, Set<string>> }> = {};
  for (const [tName, meta] of Object.entries(existingMetas)) {
    if (tName === excludeTable || !tableExists(db, tName)) continue;
    const pkColumns = meta.columns.filter((c) => c.isPrimaryKeyHint).map((c) => c.name);
    if (!pkColumns.length) continue;
    const rows = getTableRows(db, tName, 1000);
    const columnValues: Record<string, Set<string>> = {};
    for (const pk of pkColumns) {
      columnValues[pk] = new Set(
        rows
          .map((r) => (r[pk] === null || r[pk] === undefined ? '' : String(r[pk]).trim()))
          .filter((v) => v.length > 0)
      );
    }
    out[tName] = { pkColumns, columnValues };
  }
  return out;
}

export function importCsvAsTable(
  db: Database,
  rawTableName: string,
  csvText: string,
  existingMetas: Record<string, CsvTableMeta>,
  options?: {
    displayName?: string;
    sourceFileName?: string;
    description?: string;
    note?: string;
    sourceSystemId?: string;
    isCuratedTarget?: boolean;
  }
): { meta: CsvTableMeta; errors: string[] } {
  const tableName = sanitizeSqlIdent(rawTableName);
  const parsed = parseCsvText(csvText);
  if (parsed.headers.length === 0) {
    throw new Error('CSV contains no header columns.');
  }

  const ts = nowIso();
  const existing = existingMetas[tableName];
  const existsInDb = tableExists(db, tableName);

  const versions: TableVersionSnapshot[] = existing ? [...existing.versions] : [];
  let nextVersion = 1;
  let prevRowCount = 0;

  if (existing && existsInDb) {
    prevRowCount = getTableRowCount(db, tableName);
    nextVersion = existing.currentVersion + 1;
    // Snapshot previous version inside SQLite before overwriting
    const snapName = `__snap_${tableName}_v${existing.currentVersion}`;
    db.run(`DROP TABLE IF EXISTS ${quoteIdent(snapName)}`);
    db.run(`CREATE TABLE ${quoteIdent(snapName)} AS SELECT * FROM ${quoteIdent(tableName)}`);
    const existingSnapIdx = versions.findIndex((v) => v.version === existing.currentVersion);
    if (existingSnapIdx === -1) {
      versions.push({
        version: existing.currentVersion,
        snapshotTableName: snapName,
        rowCount: prevRowCount,
        rowDelta: 0,
        columns: existing.columns,
        createdAt: existing.updatedAt,
        note: 'Initial version backup',
        sourceFileName: existing.sourceFileName,
      });
    }
  }

  const existingLookup = buildExistingLookup(db, existingMetas, tableName);
  const columns = inferTableSchema(tableName, parsed.headers, parsed.rows, existingLookup);

  // Coerce rows cleanly to preserve leading zeros for TEXT columns
  const coercedRows = parsed.rows.map((row) => {
    const out: Record<string, string | number | null> = {};
    for (const col of columns) {
      const val = (row[col.name] ?? '');
      const trimmed = val.trim();
      if (trimmed === '') {
        out[col.name] = null;
      } else if (col.sqlType === 'INTEGER') {
        out[col.name] = parseInt(trimmed, 10);
      } else if (col.sqlType === 'REAL') {
        out[col.name] = parseFloat(trimmed);
      } else {
        // Keep exact string (preserves intentional whitespace for CDQ profiling!)
        out[col.name] = val;
      }
    }
    return out;
  });

  writeRowsToTable(db, tableName, columns, coercedRows);

  // Also keep a snapshot of the newly loaded version so restoring back forward is always possible
  const newSnapName = `__snap_${tableName}_v${nextVersion}`;
  db.run(`DROP TABLE IF EXISTS ${quoteIdent(newSnapName)}`);
  db.run(`CREATE TABLE ${quoteIdent(newSnapName)} AS SELECT * FROM ${quoteIdent(tableName)}`);

  versions.push({
    version: nextVersion,
    snapshotTableName: newSnapName,
    rowCount: coercedRows.length,
    rowDelta: coercedRows.length - prevRowCount,
    columns,
    createdAt: ts,
    note: options?.note ?? (existing ? `Reloaded v${nextVersion}` : 'Initial CSV import'),
    sourceFileName: options?.sourceFileName,
  });

  const meta: CsvTableMeta = {
    name: tableName,
    displayName: options?.displayName ?? existing?.displayName ?? tableName,
    sourceFileName: options?.sourceFileName ?? existing?.sourceFileName,
    rowCount: coercedRows.length,
    columns,
    currentVersion: nextVersion,
    versions,
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
    description: options?.description ?? existing?.description,
    sourceSystemId: options?.sourceSystemId ?? existing?.sourceSystemId,
    isCuratedTarget: options?.isCuratedTarget ?? existing?.isCuratedTarget,
  };

  return { meta, errors: parsed.errors };
}

export function restoreTableSnapshot(db: Database, meta: CsvTableMeta, version: number): CsvTableMeta {
  const targetSnap = meta.versions.find((v) => v.version === version);
  if (!targetSnap) {
    throw new Error(`Snapshot v${version} not found for table ${meta.name}`);
  }
  if (!tableExists(db, targetSnap.snapshotTableName)) {
    throw new Error(`Snapshot backing table ${targetSnap.snapshotTableName} does not exist.`);
  }
  const prevRows = getTableRowCount(db, meta.name);
  const nextVersion = meta.currentVersion + 1;
  const restoredSnapName = `__snap_${meta.name}_v${nextVersion}`;

  db.run(`DROP TABLE IF EXISTS ${quoteIdent(meta.name)}`);
  db.run(`CREATE TABLE ${quoteIdent(meta.name)} AS SELECT * FROM ${quoteIdent(targetSnap.snapshotTableName)}`);
  db.run(`DROP TABLE IF EXISTS ${quoteIdent(restoredSnapName)}`);
  db.run(`CREATE TABLE ${quoteIdent(restoredSnapName)} AS SELECT * FROM ${quoteIdent(meta.name)}`);

  const newCount = getTableRowCount(db, meta.name);
  const ts = nowIso();
  const nextVersions: TableVersionSnapshot[] = [
    ...meta.versions,
    {
      version: nextVersion,
      snapshotTableName: restoredSnapName,
      rowCount: newCount,
      rowDelta: newCount - prevRows,
      columns: targetSnap.columns,
      createdAt: ts,
      note: `Restored from snapshot v${version}`,
      sourceFileName: targetSnap.sourceFileName,
    },
  ];

  return {
    ...meta,
    rowCount: newCount,
    columns: targetSnap.columns,
    currentVersion: nextVersion,
    versions: nextVersions,
    updatedAt: ts,
  };
}

export function queryTableWithFilters(
  db: Database,
  tableName: string,
  filters: TableFilterCondition[] = [],
  sortCol?: string,
  sortDir: 'asc' | 'desc' = 'asc',
  limit = 200
): SqlQueryResult {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  for (const f of filters) {
    if (!f.column) continue;
    const col = quoteIdent(f.column);
    if (f.operator === 'is_null') {
      clauses.push(`(${col} IS NULL OR TRIM(CAST(${col} AS TEXT)) = '')`);
    } else if (f.operator === 'not_null') {
      clauses.push(`(${col} IS NOT NULL AND TRIM(CAST(${col} AS TEXT)) != '')`);
    } else if (f.operator === 'contains') {
      clauses.push(`LOWER(CAST(${col} AS TEXT)) LIKE ?`);
      params.push(`%${f.value.toLowerCase()}%`);
    } else if (f.operator === '=') {
      clauses.push(`CAST(${col} AS TEXT) = ?`);
      params.push(f.value);
    } else if (f.operator === '!=') {
      clauses.push(`(CAST(${col} AS TEXT) != ? OR ${col} IS NULL)`);
      params.push(f.value);
    } else if (f.operator === '>' || f.operator === '<') {
      const n = Number(f.value);
      if (Number.isFinite(n) && f.value.trim() !== '') {
        clauses.push(`CAST(${col} AS REAL) ${f.operator} ?`);
        params.push(n);
      } else {
        clauses.push(`CAST(${col} AS TEXT) ${f.operator} ?`);
        params.push(f.value);
      }
    }
  }

  const whereSql = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
  const orderSql = sortCol ? ` ORDER BY ${quoteIdent(sortCol)} ${sortDir === 'desc' ? 'DESC' : 'ASC'}` : '';
  const sql = `SELECT * FROM ${quoteIdent(tableName)}${whereSql}${orderSql} LIMIT ${Math.max(1, limit)}`;

  try {
    const countStmt = db.prepare(`SELECT COUNT(*) FROM ${quoteIdent(tableName)}${whereSql}`);
    countStmt.bind(params);
    countStmt.step();
    const totalCount = Number(countStmt.get()[0] ?? 0);
    countStmt.free();

    const stmt = db.prepare(sql);
    stmt.bind(params);
    const columns = stmt.getColumnNames();
    const rows: Record<string, string | number | null>[] = [];
    while (stmt.step()) {
      const vals = stmt.get();
      const obj: Record<string, string | number | null> = {};
      columns.forEach((c, idx) => {
        obj[c] = normalizeSqlValue(vals[idx]);
      });
      rows.push(obj);
    }
    stmt.free();

    const elapsedMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start) * 100) / 100;
    return {
      columns,
      rows,
      rowCount: totalCount,
      truncated: totalCount > rows.length,
      elapsedMs,
    };
  } catch (err) {
    const elapsedMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start) * 100) / 100;
    return {
      columns: [],
      rows: [],
      rowCount: 0,
      truncated: false,
      elapsedMs,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function deleteTableAndSnapshots(db: Database, meta: CsvTableMeta): void {
  db.run(`DROP TABLE IF EXISTS ${quoteIdent(meta.name)}`);
  for (const snap of meta.versions) {
    db.run(`DROP TABLE IF EXISTS ${quoteIdent(snap.snapshotTableName)}`);
  }
}

export function refreshTableMetaFromDb(
  db: Database,
  tableName: string,
  existingMetas: Record<string, CsvTableMeta>,
  overrides?: Partial<CsvTableMeta>
): CsvTableMeta {
  const rows = getTableRows(db, tableName, 1000);
  const colsInfo = db.exec(`PRAGMA table_info(${quoteIdent(tableName)})`);
  const headers = colsInfo.length ? colsInfo[0].values.map((v) => String(v[1])) : [];
  const existingLookup = buildExistingLookup(db, existingMetas, tableName);
  const columns = inferTableSchema(tableName, headers, rows, existingLookup);
  const ts = nowIso();
  const prev = existingMetas[tableName];
  const rowCount = getTableRowCount(db, tableName);
  const version = prev ? prev.currentVersion + 1 : 1;
  const snapName = `__snap_${tableName}_v${version}`;
  db.run(`DROP TABLE IF EXISTS ${quoteIdent(snapName)}`);
  db.run(`CREATE TABLE ${quoteIdent(snapName)} AS SELECT * FROM ${quoteIdent(tableName)}`);
  const versions: TableVersionSnapshot[] = [
    ...(prev?.versions ?? []),
    {
      version,
      snapshotTableName: snapName,
      rowCount,
      rowDelta: rowCount - (prev?.rowCount ?? 0),
      columns,
      createdAt: ts,
      note: overrides?.description ?? 'Updated by pipeline load',
    },
  ];
  return {
    name: tableName,
    displayName: overrides?.displayName ?? prev?.displayName ?? tableName,
    rowCount,
    columns,
    currentVersion: version,
    versions,
    createdAt: prev?.createdAt ?? ts,
    updatedAt: ts,
    description: overrides?.description ?? prev?.description,
    isCuratedTarget: overrides?.isCuratedTarget ?? prev?.isCuratedTarget ?? true,
    sourceSystemId: overrides?.sourceSystemId ?? prev?.sourceSystemId,
  };
}
