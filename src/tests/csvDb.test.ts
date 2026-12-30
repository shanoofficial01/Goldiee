import { describe, expect, it } from 'vitest';
import { importCsvAsTable, queryTableWithFilters, restoreTableSnapshot } from '../engine/csvDb';
import { createDatabase, runSqlQuery } from '../engine/sqliteEngine';
import type { CsvTableMeta } from '../types/goldiee';

describe('CSV-as-Database engine', () => {
  it('infers types, preserves leading zeros, and detects PK/FK hints', async () => {
    const db = await createDatabase();
    const metas: Record<string, CsvTableMeta> = {};

    const countries = importCsvAsTable(
      db,
      'ref_countries',
      `country_code,country_name\nUS,United States\nGB,United Kingdom\nDE,Germany`,
      metas
    );
    metas[countries.meta.name] = countries.meta;

    expect(countries.meta.columns[0].isPrimaryKeyHint).toBe(true);
    expect(countries.meta.rowCount).toBe(3);

    const suppliers = importCsvAsTable(
      db,
      'suppliers',
      `supplier_id,name,postal_code,country_code,annual_spend\nS1,Acme,07030,US,150000\nS2,Globex,02110,GB,240000.5\nS3,Initech,00912,DE,98000`,
      metas
    );
    metas[suppliers.meta.name] = suppliers.meta;

    const postalCol = suppliers.meta.columns.find((c) => c.name === 'postal_code')!;
    expect(postalCol.sqlType).toBe('TEXT'); // leading zero preserved!
    expect(postalCol.inferredType).toBe('TEXT');

    const spendCol = suppliers.meta.columns.find((c) => c.name === 'annual_spend')!;
    expect(spendCol.sqlType).toBe('REAL');

    const fkCol = suppliers.meta.columns.find((c) => c.name === 'country_code')!;
    expect(fkCol.foreignKeyHint?.table).toBe('ref_countries');
    expect(fkCol.foreignKeyHint?.column).toBe('country_code');

    const res = runSqlQuery(db, `SELECT postal_code FROM suppliers WHERE supplier_id = 'S1'`);
    expect(res.rows[0].postal_code).toBe('07030');

    db.close();
  });

  it('supports versioned CSV reloads, snapshot restore, and parameterized filtering', async () => {
    const db = await createDatabase();
    const metas: Record<string, CsvTableMeta> = {};

    const v1 = importCsvAsTable(db, 'vendors', `id,name,spend\n1,Alpha,100\n2,Beta,250`, metas, { note: 'Initial' });
    metas[v1.meta.name] = v1.meta;
    expect(v1.meta.currentVersion).toBe(1);

    const v2 = importCsvAsTable(db, 'vendors', `id,name,spend\n1,Alpha,120\n2,Beta,250\n3,Gamma,900`, metas, { note: 'Q2 refresh' });
    metas[v2.meta.name] = v2.meta;
    expect(v2.meta.currentVersion).toBe(2);
    expect(v2.meta.rowCount).toBe(3);
    expect(v2.meta.versions[1].rowDelta).toBe(1);

    const filtered = queryTableWithFilters(db, 'vendors', [{ id: 'f1', column: 'spend', operator: '>', value: '200' }]);
    expect(filtered.rowCount).toBe(2);

    const restored = restoreTableSnapshot(db, v2.meta, 1);
    expect(restored.currentVersion).toBe(3);
    expect(restored.rowCount).toBe(2);

    const rowsRes = runSqlQuery(db, 'SELECT * FROM vendors ORDER BY id');
    expect(rowsRes.rowCount).toBe(2);
    expect(rowsRes.rows[0].spend).toBe(100);

    db.close();
  });
});
