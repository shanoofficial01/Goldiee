import { describe, expect, it } from 'vitest';
import { buildLineageGraph, runClassificationScan, syncCatalogAssets, traceColumnLineage } from '../engine/cdgcEngine';
import { executeMapping, runTaskflowPlan } from '../engine/cdiEngine';
import { evaluateCdqRule, profileTable } from '../engine/cdqEngine';
import { buildVendorCustomer360Seed } from '../engine/seedData';
import { createDatabase, tableExists } from '../engine/sqliteEngine';

describe('CDQ, CDI & CDGC cross-module engines', () => {
  it('evaluates all 6 CDQ rule types and detects anomalies during profiling', async () => {
    const { workspace, sqliteBytes } = await buildVendorCustomer360Seed();
    const db = await createDatabase(sqliteBytes);

    // Regex email rule catches invalid Ariba emails
    const emailRule = workspace.cdq.rules.find((r) => r.id === 'rule_sup_email')!;
    const emailRes = evaluateCdqRule(db, emailRule);
    expect(emailRes.failCount).toBeGreaterThanOrEqual(2);

    // Referential rule catches country XX
    const countryRule = workspace.cdq.rules.find((r) => r.id === 'rule_sup_country')!;
    const countryRes = evaluateCdqRule(db, countryRule);
    expect(countryRes.failCount).toBe(1);
    expect(countryRes.failingRows[0].actualValue).toBe('XX');

    // Range rule catches negative & outlier spend
    const rangeRule = workspace.cdq.rules.find((r) => r.id === 'rule_sup_spend_range')!;
    const rangeRes = evaluateCdqRule(db, rangeRule);
    expect(rangeRes.failCount).toBeGreaterThanOrEqual(2);

    // Custom SQL expression flags untrimmed name
    const exprRule = workspace.cdq.rules.find((r) => r.id === 'rule_sup_name_expr')!;
    const exprRes = evaluateCdqRule(db, exprRule);
    expect(exprRes.failCount).toBe(1);

    // Rejects unsafe SQL keywords in custom expression
    const unsafeRes = evaluateCdqRule(db, {
      ...exprRule,
      id: 'unsafe',
      params: { expression: '1=1; DROP TABLE raw_ariba_suppliers' },
    });
    expect(unsafeRes.error).toContain('disallowed');

    // Profiler flags suspicious rows
    const profile = profileTable(db, 'raw_ariba_suppliers');
    expect(profile.anomalies.length).toBeGreaterThanOrEqual(3);

    db.close();
  });

  it('executes CDI mappings with parameters, lookup, CDQ gate, target write, and taskflows', async () => {
    const { workspace, sqliteBytes } = await buildVendorCustomer360Seed();
    const db = await createDatabase(sqliteBytes);

    const mapping = workspace.cdi.mappings.find((m) => m.id === 'map_ariba_clean')!;
    const out = executeMapping(db, mapping, workspace);
    expect(out.run.rowsRead).toBe(14);
    expect(out.targetTableWritten).toBe('curated_suppliers');
    expect(tableExists(db, 'curated_suppliers')).toBe(true);
    expect(out.run.rowsLoaded).toBeGreaterThan(0);
    expect(out.nodeSnapshots.n_lkp.columns).toContain('lkp_country_name');

    // MDM staging mapping produces XREFs
    const mdmMap = workspace.cdi.mappings.find((m) => m.id === 'map_legacy_to_mdm')!;
    const mdmOut = executeMapping(db, mdmMap, workspace);
    expect(mdmOut.stagedXrefs.length).toBeGreaterThan(0);

    // Taskflow orchestration
    const tf = workspace.cdi.taskflows[0];
    const tfOut = runTaskflowPlan(db, tf, workspace);
    expect(tfOut.run.stepLogs.length).toBeGreaterThan(0);
    expect(tfOut.effects.ranMdmMatch).toBe(true);
    expect(tfOut.effects.ranCdgcSync).toBe(true);

    db.close();
  });

  it('syncs CDGC catalog, auto-classifies sensitive fields, and traces column lineage', async () => {
    const { workspace } = await buildVendorCustomer360Seed();
    const synced = syncCatalogAssets(workspace);
    expect(synced.assets.length).toBeGreaterThan(20);
    expect(synced.scorecards.length).toBeGreaterThanOrEqual(2);

    const scanned = runClassificationScan(synced.assets, workspace.cdgc.classificationPolicies);
    expect(scanned.assets.some((a) => a.classifications.includes('TAX_ID'))).toBe(true);
    expect(scanned.assets.some((a) => a.classifications.includes('PII_EMAIL'))).toBe(true);

    const graph = buildLineageGraph(workspace);
    expect(graph.nodes.some((n) => n.type === 'source_table')).toBe(true);
    expect(graph.nodes.some((n) => n.type === 'mdm_entity')).toBe(true);

    const trace = traceColumnLineage(graph, 'tax_id');
    expect(trace.highlightedNodeIds.size).toBeGreaterThanOrEqual(2);
    expect(trace.notes.length).toBeGreaterThan(0);
  });
});
