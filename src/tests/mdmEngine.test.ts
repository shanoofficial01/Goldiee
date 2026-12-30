import { describe, expect, it } from 'vitest';
import {
  applyTrustSignals,
  executeUnmerge,
  findMatchCandidates,
  mergeGoldenRecords,
  previewUnmerge,
  resolveGoldenRecord,
  rollbackUnmerge,
} from '../engine/mdmEngine';
import { buildVendorCustomer360Seed } from '../engine/seedData';
import type { TrustFeedSignal } from '../types/goldiee';

describe('MDM survivorship, match/merge & false-merge recovery', () => {
  it('downgrades trust score from CDQ signals and flips winning email field', async () => {
    const { workspace } = await buildVendorCustomer360Seed();
    const entity = workspace.mdm.entities.find((e) => e.id === 'ent_supplier')!;
    const erpXref = workspace.mdm.xrefs.find((x) => x.xrefId === 'XRF-ERP-1002')!;
    const arbXref = workspace.mdm.xrefs.find((x) => x.xrefId === 'XRF-ARB-2002')!;

    // Verify seeded CDQ signal already downgraded Ariba malformed email
    expect(arbXref.cdqPenalty).toBeGreaterThan(0);
    expect(arbXref.effectiveTrust).toBeLessThan(erpXref.effectiveTrust);

    // Push a harsh critical signal against ERP-1002 and confirm winner flips
    const extraSignal: TrustFeedSignal = {
      id: 'sig_test',
      ruleSetId: 'rs_test',
      ruleId: 'r_test',
      sourceSystemId: 'src_erp',
      sourceKey: 'ERP-1002',
      tableName: 'raw_erp_suppliers',
      severity: 'critical',
      penaltyPoints: 50,
      reason: 'Simulated ERP defect',
      timestamp: new Date().toISOString(),
    };
    const updatedXrefs = applyTrustSignals([erpXref, arbXref], [extraSignal], workspace.mdm.sourceSystems);
    const gr = resolveGoldenRecord('GLD-TEST', entity, updatedXrefs, workspace.mdm.sourceSystems, workspace.mdm.survivorshipRules);
    expect(gr.fieldProvenance.email.winningSourceCode).toBe('ARB');
  });

  it('performs selective unmerge with diff preview, Do-Not-Match guard, and 1-click rollback', async () => {
    const { workspace } = await buildVendorCustomer360Seed();
    const original = workspace.mdm.goldenRecords.find((g) => g.goldenId === 'GLD-SUP-1001')!;
    expect(original.status).toBe('false_merge_alert');
    expect(original.xrefIds).toContain('XRF-ARB-2099');

    // Preview selective detachment
    const preview = previewUnmerge(workspace.mdm, 'GLD-SUP-1001', 'selective', ['XRF-ARB-2099']);
    expect(preview.resultingRecords).toHaveLength(2);
    expect(preview.detachedXrefs.map((x) => x.xrefId)).toEqual(['XRF-ARB-2099']);

    // Execute selective unmerge with Do-Not-Match guard
    const unmerged = executeUnmerge(workspace.mdm, 'GLD-SUP-1001', 'selective', ['XRF-ARB-2099'], {
      reason: 'Distinct EIN subsidiary',
      actor: 'Steward',
      addDoNotMatch: true,
    });
    expect(unmerged.unmergeEvent.resultingGoldenIds).toHaveLength(2);
    expect(unmerged.mdm.doNotMatchPairs.length).toBeGreaterThan(0);

    const remaining = unmerged.mdm.goldenRecords.find((g) => g.goldenId === 'GLD-SUP-1001')!;
    expect(remaining.xrefIds).not.toContain('XRF-ARB-2099');

    // Match engine must NOT propose re-merging the excluded pair!
    const rule = unmerged.mdm.matchRules[0];
    const candsAfter = findMatchCandidates(unmerged.mdm.goldenRecords, rule, unmerged.mdm.doNotMatchPairs);
    const detachedGid = unmerged.unmergeEvent.resultingGoldenIds[1];
    expect(
      candsAfter.some(
        (c) =>
          (c.goldenIdA === 'GLD-SUP-1001' && c.goldenIdB === detachedGid) ||
          (c.goldenIdB === 'GLD-SUP-1001' && c.goldenIdA === detachedGid)
      )
    ).toBe(false);

    // 1-click rollback restores exact original cluster and removes guard
    const rolledBack = rollbackUnmerge(unmerged.mdm, unmerged.unmergeEvent.id, 'Steward');
    const restored = rolledBack.mdm.goldenRecords.find((g) => g.goldenId === 'GLD-SUP-1001')!;
    expect(restored.xrefIds).toContain('XRF-ARB-2099');
    expect(rolledBack.mdm.doNotMatchPairs).toHaveLength(0);
    expect(rolledBack.mdm.unmergeEvents[0].rolledBack).toBe(true);
  });

  it('supports full unmerge and manual merge with audit snapshot', async () => {
    const { workspace } = await buildVendorCustomer360Seed();
    const cand = workspace.mdm.matchCandidates.find((c) => c.status === 'pending')!;
    expect(cand).toBeDefined();

    const merged = mergeGoldenRecords(workspace.mdm, cand.entityId, cand.goldenIdA, cand.goldenIdB, {
      score: cand.score,
      method: 'manual',
      actor: 'Tester',
      reason: 'Unit test merge',
      candidateId: cand.id,
    });
    expect(merged.mdm.goldenRecords.find((g) => g.goldenId === cand.goldenIdB)).toBeUndefined();
    expect(merged.mdm.mergeEvents[0].preMergeSnapshot.goldenRecords).toHaveLength(2);

    const fullSplit = executeUnmerge(merged.mdm, cand.goldenIdA, 'full', [], {
      reason: 'Full split test',
      actor: 'Tester',
      addDoNotMatch: false,
    });
    expect(fullSplit.unmergeEvent.resultingGoldenIds.length).toBeGreaterThanOrEqual(2);
  });
});
