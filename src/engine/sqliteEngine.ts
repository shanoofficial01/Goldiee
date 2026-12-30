import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type { SqlQueryResult } from '../types/goldiee';

export type { Database };

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

export async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
    sqlJsPromise = initSqlJs(
      isBrowser
        ? {
            locateFile: () => `${import.meta.env.BASE_URL}sql-wasm.wasm`,
          }
        : undefined
    );
  }
  return sqlJsPromise;
}

export async function createDatabase(bytes?: Uint8Array | null): Promise<Database> {
  const SQL = await getSqlJs();
  if (bytes && bytes.byteLength > 0) {
    return new SQL.Database(bytes);
  }
  return new SQL.Database();
}

export function exportDatabaseBytes(db: Database): Uint8Array {
  return db.export();
}

export function sanitizeSqlIdent(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_{2,}/g, '_');
  if (!cleaned) return 'col_field';
  if (/^[0-9]/.test(cleaned)) return `t_${cleaned}`;
  return cleaned;
}

export function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

export function normalizeSqlValue(v: unknown): string | number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return String(v);
}

export function runSqlQuery(db: Database, sql: string, maxRows = 500): SqlQueryResult {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const trimmed = sql.trim();
  if (!trimmed) {
    return { columns: [], rows: [], rowCount: 0, truncated: false, elapsedMs: 0, error: 'SQL query is empty.' };
  }
  try {
    const results = db.exec(trimmed);
    const elapsedMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start) * 100) / 100;
    if (!results.length) {
      return {
        columns: ['status'],
        rows: [{ status: 'Statement executed successfully (0 rows returned).' }],
        rowCount: 0,
        truncated: false,
        elapsedMs,
      };
    }
    const last = results[results.length - 1];
    const columns = last.columns;
    const truncated = last.values.length > maxRows;
    const slice = truncated ? last.values.slice(0, maxRows) : last.values;
    const rows = slice.map((vals) => {
      const obj: Record<string, string | number | null> = {};
      columns.forEach((col, i) => {
        obj[col] = normalizeSqlValue(vals[i]);
      });
      return obj;
    });
    return {
      columns,
      rows,
      rowCount: last.values.length,
      truncated,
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

export function listUserTables(db: Database): string[] {
  const res = db.exec(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__snap_%' ORDER BY name"
  );
  if (!res.length) return [];
  return res[0].values.map((r) => String(r[0]));
}

export function getTableColumns(db: Database, tableName: string): { name: string; type: string }[] {
  const res = db.exec(`PRAGMA table_info(${quoteIdent(tableName)})`);
  if (!res.length) return [];
  return res[0].values.map((r) => ({
    name: String(r[1]),
    type: String(r[2] || 'TEXT'),
  }));
}

export function getTableRowCount(db: Database, tableName: string): number {
  const res = db.exec(`SELECT COUNT(*) FROM ${quoteIdent(tableName)}`);
  if (!res.length || !res[0].values.length) return 0;
  return Number(res[0].values[0][0] ?? 0);
}

export function getTableRows(
  db: Database,
  tableName: string,
  limit = 1000
): Record<string, string | number | null>[] {
  const res = runSqlQuery(db, `SELECT * FROM ${quoteIdent(tableName)} LIMIT ${Math.max(1, limit)}`, limit);
  if (res.error) return [];
  return res.rows;
}

export function tableExists(db: Database, tableName: string): boolean {
  const stmt = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?");
  stmt.bind([tableName]);
  const exists = stmt.step();
  stmt.free();
  return exists;
}

export function writeRowsToTable(
  db: Database,
  tableName: string,
  columns: { name: string; sqlType: 'INTEGER' | 'REAL' | 'TEXT' }[],
  rows: Record<string, string | number | null>[]
): void {
  const safeCols = columns.length > 0 ? columns : [{ name: 'value', sqlType: 'TEXT' as const }];
  const colDefs = safeCols.map((c) => `${quoteIdent(c.name)} ${c.sqlType}`).join(', ');
  db.run('BEGIN TRANSACTION');
  try {
    db.run(`DROP TABLE IF EXISTS ${quoteIdent(tableName)}`);
    db.run(`CREATE TABLE ${quoteIdent(tableName)} (${colDefs})`);
    if (rows.length > 0) {
      const placeholders = safeCols.map(() => '?').join(', ');
      const colNames = safeCols.map((c) => quoteIdent(c.name)).join(', ');
      const stmt = db.prepare(`INSERT INTO ${quoteIdent(tableName)} (${colNames}) VALUES (${placeholders})`);
      for (const row of rows) {
        const vals = safeCols.map((c) => {
          const raw = row[c.name];
          if (raw === null || raw === undefined || raw === '') return null;
          if (c.sqlType === 'INTEGER') {
            const n = Number(raw);
            return Number.isInteger(n) ? n : null;
          }
          if (c.sqlType === 'REAL') {
            const n = Number(raw);
            return Number.isFinite(n) ? n : null;
          }
          return String(raw);
        });
        stmt.run(vals);
      }
      stmt.free();
    }
    db.run('COMMIT');
  } catch (err) {
    try {
      db.run('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw err;
  }
}

export function isReadOnlyExpression(expr: string): boolean {
  const upper = expr.toUpperCase();
  const forbidden = [';', '--', '/*', '*/', 'DROP ', 'DELETE ', 'INSERT ', 'UPDATE ', 'ALTER ', 'PRAGMA ', 'ATTACH ', 'DETACH ', 'CREATE ', 'REPLACE '];
  return !forbidden.some((tok) => upper.includes(tok));
}
