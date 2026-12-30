import { describe, expect, it } from 'vitest';
import { buildBlankProjectSeed } from '../engine/seedData';
import { buildRetailProductHubSeed, buildVendorCustomer360Seed } from './testFixtures';
import { createDatabase, runSqlQuery } from '../engine/sqliteEngine';
import { base64ToBytes, bytesToBase64 } from '../engine/utils';
import type { GoldieeSnapshotFile } from '../types/goldiee';

describe('Project snapshot roundtrip & clean slate', () => {
  it('starts a blank workspace with zero tables, rules, entities, matches, or mappings', async () => {
    const ts = new Date().toISOString();
    const { workspace } = await buildBlankProjectSeed({
      id: 'proj_blank_test',
      name: 'Blank Test',
      code: 'BLNK',
      domain: 'Lab',
      description: 'Clean slate test',
      owner: 'Tester',
      template: 'blank',
      createdAt: ts,
      updatedAt: ts,
    });
    expect(Object.keys(workspace.tables)).toHaveLength(0);
    expect(workspace.mdm.entities).toHaveLength(0);
    expect(workspace.mdm.sourceSystems).toHaveLength(0);
    expect(workspace.mdm.goldenRecords).toHaveLength(0);
    expect(workspace.mdm.matchRules).toHaveLength(0);
    expect(workspace.cdq.rules).toHaveLength(0);
    expect(workspace.cdq.ruleSets).toHaveLength(0);
    expect(workspace.cdi.mappings).toHaveLength(0);
    expect(workspace.cdgc.glossaryTerms).toHaveLength(0);
    expect(workspace.cdgc.domains).toHaveLength(0);
    expect(workspace.mdm.trustDowngradeBindings.length).toBeGreaterThan(0);
  });

  it('roundtrips full JSON snapshot + SQLite binary database with zero data loss', async () => {
    const { workspace, sqliteBytes } = await buildVendorCustomer360Seed();
    const snap: GoldieeSnapshotFile = {
      format: 'goldiee-snapshot',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      workspace,
      sqliteBase64: bytesToBase64(sqliteBytes),
    };

    const serialized = JSON.stringify(snap);
    const parsed = JSON.parse(serialized) as GoldieeSnapshotFile;
    expect(parsed.format).toBe('goldiee-snapshot');
    expect(parsed.workspace.mdm.goldenRecords.length).toBe(workspace.mdm.goldenRecords.length);

    const restoredBytes = base64ToBytes(parsed.sqliteBase64);
    const db = await createDatabase(restoredBytes);
    const res = runSqlQuery(db, `SELECT COUNT(*) AS cnt FROM raw_ariba_suppliers`);
    expect(res.rows[0].cnt).toBe(14);
    db.close();
  });

  it('builds isolated secondary Retail Product Catalog Hub fixture', async () => {
    const { workspace, sqliteBytes } = await buildRetailProductHubSeed();
    expect(workspace.meta.code).toBe('RPCH');
    expect(Object.keys(workspace.tables)).toContain('raw_pos_products');
    const db = await createDatabase(sqliteBytes);
    const res = runSqlQuery(db, `SELECT gtin FROM raw_pos_products WHERE sku = 'POS-101'`);
    expect(res.rows[0].gtin).toBe('0084123456789'); // leading zero preserved!
    db.close();
  });
});
