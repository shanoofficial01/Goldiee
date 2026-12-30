import type {
  AuditLogEntry,
  DoNotMatchPair,
  FieldDiffEntry,
  FieldProvenance,
  GoldenRecord,
  MatchCandidate,
  MatchFieldScore,
  MatchMethod,
  MatchRule,
  MdmEntity,
  MergeEvent,
  ProjectWorkspace,
  ProvenanceCandidate,
  SourceSystem,
  SurvivorshipRule,
  TrustFeedSignal,
  UnmergeEvent,
  UnmergePreview,
  XrefRecord,
} from '../types/goldiee';
import { deepClone, makeId, nowIso } from './utils';

// ---------- String Similarity Algorithms ----------

export function jaroWinkler(aRaw: string, bRaw: string): number {
  const s1 = aRaw.trim().toLowerCase();
  const s2 = bRaw.trim().toLowerCase();
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;

  const maxDist = Math.max(0, Math.floor(Math.max(s1.length, s2.length) / 2) - 1);
  const m1 = new Array<boolean>(s1.length).fill(false);
  const m2 = new Array<boolean>(s2.length).fill(false);

  let matches = 0;
  for (let i = 0; i < s1.length; i++) {
    const start = Math.max(0, i - maxDist);
    const end = Math.min(i + maxDist + 1, s2.length);
    for (let j = start; j < end; j++) {
      if (m2[j] || s1[i] !== s2[j]) continue;
      m1[i] = true;
      m2[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;

  let k = 0;
  let transpositions = 0;
  for (let i = 0; i < s1.length; i++) {
    if (!m1[i]) continue;
    while (!m2[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }

  const jaro =
    (matches / s1.length + matches / s2.length + (matches - transpositions / 2) / matches) / 3;

  let prefix = 0;
  for (let i = 0; i < Math.min(4, s1.length, s2.length); i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }
  return Math.min(1, jaro + prefix * 0.1 * (1 - jaro));
}

export function levenshteinSimilarity(aRaw: string, bRaw: string): number {
  const a = aRaw.trim().toLowerCase();
  const b = bRaw.trim().toLowerCase();
  if (!a || !b) return 0;
  if (a === b) return 1;
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return 1 - dp[a.length][b.length] / Math.max(a.length, b.length);
}

export function tokenJaccard(aRaw: string, bRaw: string): number {
  const stop = new Set(['inc', 'llc', 'ltd', 'corp', 'co', 'company', 'the', 'and', 'gmbh', 'limited', 'incorporated']);
  const tokenize = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length > 0 && !stop.has(t))
    );
  const ta = tokenize(aRaw);
  const tb = tokenize(bRaw);
  if (ta.size === 0 || tb.size === 0) return aRaw.trim().toLowerCase() === bRaw.trim().toLowerCase() && aRaw.trim() !== '' ? 1 : 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}

export function digitsOnlyEqual(aRaw: string, bRaw: string): number {
  const da = aRaw.replace(/\D/g, '');
  const db = bRaw.replace(/\D/g, '');
  if (!da || !db) return 0;
  return da === db ? 1 : 0;
}

export function computeSimilarity(a: string, b: string, method: MatchMethod): number {
  if (!a.trim() || !b.trim()) return 0;
  switch (method) {
    case 'exact':
      return a.trim().toLowerCase() === b.trim().toLowerCase() ? 1 : 0;
    case 'jaro_winkler':
      return jaroWinkler(a, b);
    case 'levenshtein':
      return levenshteinSimilarity(a, b);
    case 'token_jaccard':
      return tokenJaccard(a, b);
    case 'digits_only':
      return digitsOnlyEqual(a, b);
  }
}

// ---------- Trust Signals ----------

export function applyTrustSignals(
  xrefs: XrefRecord[],
  trustSignals: TrustFeedSignal[],
  sourceSystems: SourceSystem[]
): XrefRecord[] {
  const srcMap = new Map(sourceSystems.map((s) => [s.id, s]));
  const penaltyByKey = new Map<string, number>();

  for (const sig of trustSignals) {
    if (sig.sourceKey) {
      const k1 = `${sig.sourceSystemId ?? ''}:${sig.sourceKey}`;
      penaltyByKey.set(k1, (penaltyByKey.get(k1) ?? 0) + sig.penaltyPoints);
      const k2 = `*:${sig.sourceKey}`;
      penaltyByKey.set(k2, (penaltyByKey.get(k2) ?? 0) + sig.penaltyPoints);
    }
  }

  return xrefs.map((x) => {
    const src = srcMap.get(x.sourceSystemId);
    const baseTrust = src ? src.baseTrust : x.baseTrust;
    const rawPenalty =
      (penaltyByKey.get(`${x.sourceSystemId}:${x.sourceKey}`) ?? 0) ||
      (penaltyByKey.get(`*:${x.sourceKey}`) ?? 0);
    const cdqPenalty = Math.min(60, rawPenalty);
    const effectiveTrust = Math.max(5, Math.round((baseTrust - cdqPenalty) * 10) / 10);
    return {
      ...x,
      baseTrust,
      cdqPenalty,
      effectiveTrust,
    };
  });
}

// ---------- Survivorship ----------

function isBlank(v: string | number | null | undefined): boolean {
  return v === null || v === undefined || String(v).trim() === '';
}

export function resolveGoldenRecord(
  goldenId: string,
  entity: MdmEntity,
  clusterXrefs: XrefRecord[],
  sourceSystems: SourceSystem[],
  survivorshipRules: SurvivorshipRule[],
  existing?: Partial<GoldenRecord>
): GoldenRecord {
  const srcMap = new Map(sourceSystems.map((s) => [s.id, s]));
  const ruleMap = new Map<string, SurvivorshipRule>();
  for (const r of survivorshipRules) {
    if (r.entityId === entity.id) ruleMap.set(r.attributeName, r);
  }

  const resolvedAttributes: Record<string, string | number | null> = {};
  const fieldProvenance: Record<string, FieldProvenance> = {};
  const trustValues: number[] = [];

  // Surrogate key always carries goldenId
  const surrAttr = entity.attributes.find((a) => a.isSurrogateKey);

  for (const attr of entity.attributes) {
    if (surrAttr && attr.name === surrAttr.name) {
      resolvedAttributes[attr.name] = goldenId;
      continue;
    }

    const rule = ruleMap.get(attr.name);
    const strategy = rule?.strategy ?? 'source_ranking';

    const nonBlank = clusterXrefs.filter((x) => !isBlank(x.attributes[attr.name]));
    const pool = nonBlank.length > 0 ? nonBlank : clusterXrefs;

    if (pool.length === 0) {
      resolvedAttributes[attr.name] = null;
      continue;
    }

    const sorted = [...pool].sort((a, b) => {
      const sa = srcMap.get(a.sourceSystemId);
      const sb = srcMap.get(b.sourceSystemId);
      switch (strategy) {
        case 'source_ranking':
          return (sa?.rank ?? 99) - (sb?.rank ?? 99) || b.effectiveTrust - a.effectiveTrust;
        case 'highest_trust':
          return b.effectiveTrust - a.effectiveTrust || (sa?.rank ?? 99) - (sb?.rank ?? 99);
        case 'most_recent':
          return b.lastUpdated.localeCompare(a.lastUpdated) || b.effectiveTrust - a.effectiveTrust;
        case 'longest_value': {
          const la = String(a.attributes[attr.name] ?? '').trim().length;
          const lb = String(b.attributes[attr.name] ?? '').trim().length;
          return lb - la || b.effectiveTrust - a.effectiveTrust;
        }
        case 'most_complete': {
          const ca = Object.values(a.attributes).filter((v) => !isBlank(v)).length;
          const cb = Object.values(b.attributes).filter((v) => !isBlank(v)).length;
          return cb - ca || b.effectiveTrust - a.effectiveTrust;
        }
        case 'specific_source': {
          const aPref = a.sourceSystemId === rule?.preferredSourceId ? 0 : 1;
          const bPref = b.sourceSystemId === rule?.preferredSourceId ? 0 : 1;
          return aPref - bPref || (sa?.rank ?? 99) - (sb?.rank ?? 99);
        }
      }
    });

    const winner = sorted[0];
    const winSrc = srcMap.get(winner.sourceSystemId);
    const val = winner.attributes[attr.name] ?? null;
    resolvedAttributes[attr.name] = val;
    trustValues.push(winner.effectiveTrust);

    const candidates: ProvenanceCandidate[] = clusterXrefs.map((x) => {
      const s = srcMap.get(x.sourceSystemId);
      return {
        xrefId: x.xrefId,
        sourceSystemId: x.sourceSystemId,
        sourceCode: s?.code ?? x.sourceSystemId,
        sourceKey: x.sourceKey,
        value: x.attributes[attr.name] ?? null,
        effectiveTrust: x.effectiveTrust,
        lastUpdated: x.lastUpdated,
        won: x.xrefId === winner.xrefId,
      };
    });

    fieldProvenance[attr.name] = {
      attributeName: attr.name,
      winningXrefId: winner.xrefId,
      winningSourceId: winner.sourceSystemId,
      winningSourceCode: winSrc?.code ?? winner.sourceSystemId,
      winningValue: val,
      effectiveTrust: winner.effectiveTrust,
      strategyUsed: strategy,
      candidates,
    };
  }

  const overallTrust = trustValues.length
    ? Math.round((trustValues.reduce((a, b) => a + b, 0) / trustValues.length) * 10) / 10
    : 0;

  return {
    goldenId,
    entityId: entity.id,
    xrefIds: clusterXrefs.map((x) => x.xrefId),
    resolvedAttributes,
    fieldProvenance,
    overallTrust,
    status: existing?.status ?? 'active',
    version: (existing?.version ?? 0) + 1,
    updatedAt: nowIso(),
    flagReason: existing?.flagReason,
  };
}

export function recalculateAllGoldenRecords(mdm: ProjectWorkspace['mdm']): GoldenRecord[] {
  const entityMap = new Map(mdm.entities.map((e) => [e.id, e]));
  const xrefMap = new Map(mdm.xrefs.map((x) => [x.xrefId, x]));
  return mdm.goldenRecords.map((gr) => {
    const entity = entityMap.get(gr.entityId);
    if (!entity) return gr;
    const cluster = gr.xrefIds.map((id) => xrefMap.get(id)).filter((x): x is XrefRecord => Boolean(x));
    if (cluster.length === 0) return gr;
    return resolveGoldenRecord(gr.goldenId, entity, cluster, mdm.sourceSystems, mdm.survivorshipRules, {
      status: gr.status,
      version: gr.version,
      flagReason: gr.flagReason,
    });
  });
}

// ---------- Match & Merge Engine ----------

export function areClustersExcluded(
  grA: GoldenRecord,
  grB: GoldenRecord,
  doNotMatchPairs: DoNotMatchPair[]
): boolean {
  const setA = new Set(grA.xrefIds);
  const setB = new Set(grB.xrefIds);
  return doNotMatchPairs.some(
    (p) =>
      (setA.has(p.xrefIdA) && setB.has(p.xrefIdB)) ||
      (setA.has(p.xrefIdB) && setB.has(p.xrefIdA))
  );
}

export function findMatchCandidates(
  goldenRecords: GoldenRecord[],
  matchRule: MatchRule,
  doNotMatchPairs: DoNotMatchPair[],
  existingCandidates: MatchCandidate[] = []
): MatchCandidate[] {
  const records = goldenRecords.filter((g) => g.entityId === matchRule.entityId);
  const totalWeight = matchRule.fieldWeights.reduce((acc, f) => acc + Math.max(0, f.weight), 0);
  if (totalWeight === 0) return [];

  const rejectedSet = new Set(
    existingCandidates
      .filter((c) => c.status === 'rejected')
      .map((c) => [c.goldenIdA, c.goldenIdB].sort().join('::'))
  );

  const out: MatchCandidate[] = [];
  const ts = nowIso();

  for (let i = 0; i < records.length; i++) {
    for (let j = i + 1; j < records.length; j++) {
      const a = records[i];
      const b = records[j];
      const pairKey = [a.goldenId, b.goldenId].sort().join('::');
      if (rejectedSet.has(pairKey)) continue;
      if (areClustersExcluded(a, b, doNotMatchPairs)) continue;

      const fieldScores: MatchFieldScore[] = [];
      let weightedSum = 0;
      for (const fw of matchRule.fieldWeights) {
        const valA = String(a.resolvedAttributes[fw.attribute] ?? '');
        const valB = String(b.resolvedAttributes[fw.attribute] ?? '');
        const sim = computeSimilarity(valA, valB, fw.method);
        const wScore = (sim * fw.weight * 100) / totalWeight;
        weightedSum += wScore;
        fieldScores.push({
          attribute: fw.attribute,
          method: fw.method,
          weight: fw.weight,
          valueA: valA,
          valueB: valB,
          similarity: Math.round(sim * 1000) / 1000,
          weightedScore: Math.round(wScore * 10) / 10,
        });
      }

      const score = Math.round(weightedSum * 10) / 10;
      if (score >= matchRule.reviewThreshold) {
        out.push({
          id: makeId('mcan'),
          entityId: matchRule.entityId,
          matchRuleId: matchRule.id,
          goldenIdA: a.goldenId,
          goldenIdB: b.goldenId,
          score,
          recommendation: score >= matchRule.autoMergeThreshold ? 'auto_merge' : 'manual_review',
          fieldScores,
          status: 'pending',
          detectedAt: ts,
        });
      }
    }
  }

  return out.sort((x, y) => y.score - x.score);
}

export function mergeGoldenRecords(
  mdm: ProjectWorkspace['mdm'],
  entityId: string,
  survivorGoldenId: string,
  victimGoldenId: string,
  meta: { score: number; method: 'auto' | 'manual'; actor: string; reason: string; candidateId?: string }
): { mdm: ProjectWorkspace['mdm']; mergeEvent: MergeEvent; auditEntry: AuditLogEntry } {
  const entity = mdm.entities.find((e) => e.id === entityId);
  if (!entity) throw new Error(`Entity ${entityId} not found.`);
  const survivor = mdm.goldenRecords.find((g) => g.goldenId === survivorGoldenId);
  const victim = mdm.goldenRecords.find((g) => g.goldenId === victimGoldenId);
  if (!survivor || !victim) throw new Error('One or both golden records not found for merge.');

  const ts = nowIso();
  const affectedXrefIds = [...new Set([...survivor.xrefIds, ...victim.xrefIds])];

  const preMergeSnapshot = {
    goldenRecords: deepClone([survivor, victim]),
    xrefs: deepClone(mdm.xrefs.filter((x) => affectedXrefIds.includes(x.xrefId))),
  };

  const nextXrefs = mdm.xrefs.map((x) => {
    if (!affectedXrefIds.includes(x.xrefId)) return x;
    const fromId = x.goldenId;
    return {
      ...x,
      goldenId: survivorGoldenId,
      status: 'active' as const,
      history: [
        ...x.history,
        {
          timestamp: ts,
          action: 'merged' as const,
          fromGoldenId: fromId,
          toGoldenId: survivorGoldenId,
          actor: meta.actor,
          note: meta.reason,
        },
      ],
    };
  });

  const combinedCluster = nextXrefs.filter((x) => affectedXrefIds.includes(x.xrefId));
  const resolved = resolveGoldenRecord(
    survivorGoldenId,
    entity,
    combinedCluster,
    mdm.sourceSystems,
    mdm.survivorshipRules,
    { status: 'active', version: survivor.version }
  );

  const nextGoldenRecords = mdm.goldenRecords
    .filter((g) => g.goldenId !== victimGoldenId)
    .map((g) => (g.goldenId === survivorGoldenId ? resolved : g));

  const mergeEvent: MergeEvent = {
    id: makeId('mrg'),
    entityId,
    survivorGoldenId,
    victimGoldenId,
    mergedXrefIds: victim.xrefIds,
    score: meta.score,
    method: meta.method,
    actor: meta.actor,
    reason: meta.reason,
    timestamp: ts,
    preMergeSnapshot,
  };

  const nextCandidates = mdm.matchCandidates.map((c) => {
    if (meta.candidateId && c.id === meta.candidateId) return { ...c, status: 'merged' as const };
    if (
      (c.goldenIdA === victimGoldenId || c.goldenIdB === victimGoldenId) &&
      c.status === 'pending'
    ) {
      return { ...c, status: 'merged' as const };
    }
    return c;
  });

  const nextTasks = mdm.stewardshipTasks.map((t) =>
    meta.candidateId && t.candidateId === meta.candidateId
      ? { ...t, status: 'resolved' as const, updatedAt: ts, resolutionNote: `Merged into ${survivorGoldenId}` }
      : t
  );

  const auditEntry: AuditLogEntry = {
    id: makeId('aud'),
    module: 'mdm',
    action: meta.method === 'auto' ? 'auto_merge' : 'manual_merge',
    actor: meta.actor,
    targetType: 'golden_record',
    targetId: survivorGoldenId,
    summary: `Merged ${victimGoldenId} into ${survivorGoldenId} (score ${meta.score}%).`,
    timestamp: ts,
  };

  return {
    mdm: {
      ...mdm,
      xrefs: nextXrefs,
      goldenRecords: nextGoldenRecords,
      matchCandidates: nextCandidates,
      mergeEvents: [mergeEvent, ...mdm.mergeEvents],
      stewardshipTasks: nextTasks,
    },
    mergeEvent,
    auditEntry,
  };
}

// ---------- First-Class Unmerge & False-Merge Recovery ----------

function generateUniqueGoldenId(prefix: string, existingIds: Set<string>): string {
  let num = 3001;
  while (existingIds.has(`${prefix}-${num}`)) num++;
  const id = `${prefix}-${num}`;
  existingIds.add(id);
  return id;
}

export function previewUnmerge(
  mdm: ProjectWorkspace['mdm'],
  goldenId: string,
  mode: 'full' | 'selective',
  detachXrefIds: string[]
): UnmergePreview {
  const original = mdm.goldenRecords.find((g) => g.goldenId === goldenId);
  if (!original) throw new Error(`Golden record ${goldenId} not found.`);
  const entity = mdm.entities.find((e) => e.id === original.entityId);
  if (!entity) throw new Error(`Entity ${original.entityId} not found.`);

  const clusterXrefs = original.xrefIds
    .map((id) => mdm.xrefs.find((x) => x.xrefId === id))
    .filter((x): x is XrefRecord => Boolean(x));

  if (clusterXrefs.length <= 1) {
    throw new Error('Cannot unmerge a golden record with only 1 contributing source record.');
  }

  const existingIds = new Set(mdm.goldenRecords.map((g) => g.goldenId));
  const resultingRecords: GoldenRecord[] = [];
  let detachedXrefs: XrefRecord[] = [];

  if (mode === 'full') {
    clusterXrefs.forEach((x, idx) => {
      const targetId = idx === 0 ? goldenId : generateUniqueGoldenId(entity.surrogateKeyPrefix, existingIds);
      resultingRecords.push(
        resolveGoldenRecord(targetId, entity, [x], mdm.sourceSystems, mdm.survivorshipRules, {
          status: 'unmerged',
          version: original.version,
        })
      );
    });
    detachedXrefs = clusterXrefs.slice(1);
  } else {
    const detachSet = new Set(detachXrefIds);
    detachedXrefs = clusterXrefs.filter((x) => detachSet.has(x.xrefId));
    const remaining = clusterXrefs.filter((x) => !detachSet.has(x.xrefId));
    if (detachedXrefs.length === 0 || remaining.length === 0) {
      throw new Error('Selective unmerge requires detaching at least one record while keeping at least one.');
    }

    // Re-evaluate remaining cluster under original goldenId
    resultingRecords.push(
      resolveGoldenRecord(goldenId, entity, remaining, mdm.sourceSystems, mdm.survivorshipRules, {
        status: 'active',
        version: original.version,
      })
    );
    // Split each detached XREF into its own new golden record
    for (const dx of detachedXrefs) {
      const newId = generateUniqueGoldenId(entity.surrogateKeyPrefix, existingIds);
      resultingRecords.push(
        resolveGoldenRecord(newId, entity, [dx], mdm.sourceSystems, mdm.survivorshipRules, {
          status: 'unmerged',
          version: 0,
        })
      );
    }
  }

  const primaryAfter = resultingRecords[0];
  const remainingRecordDiffs: FieldDiffEntry[] = entity.attributes
    .filter((a) => !a.isSurrogateKey)
    .map((a) => {
      const beforeValue = original.resolvedAttributes[a.name] ?? null;
      const afterValue = primaryAfter.resolvedAttributes[a.name] ?? null;
      const changed = String(beforeValue ?? '') !== String(afterValue ?? '');
      return {
        attributeName: a.name,
        beforeValue,
        afterValue,
        changed,
        beforeSource: original.fieldProvenance[a.name]?.winningSourceCode,
        afterSource: primaryAfter.fieldProvenance[a.name]?.winningSourceCode,
      };
    });

  return {
    originalGoldenRecord: original,
    resultingRecords,
    remainingRecordDiffs,
    detachedXrefs,
    trustDelta: Math.round((primaryAfter.overallTrust - original.overallTrust) * 10) / 10,
  };
}

export function executeUnmerge(
  mdm: ProjectWorkspace['mdm'],
  goldenId: string,
  mode: 'full' | 'selective',
  detachXrefIds: string[],
  options: { reason: string; actor: string; addDoNotMatch: boolean }
): { mdm: ProjectWorkspace['mdm']; unmergeEvent: UnmergeEvent; auditEntry: AuditLogEntry } {
  const preview = previewUnmerge(mdm, goldenId, mode, detachXrefIds);
  const original = preview.originalGoldenRecord;
  const ts = nowIso();

  const preUnmergeSnapshot = {
    goldenRecords: deepClone([original]),
    xrefs: deepClone(mdm.xrefs.filter((x) => original.xrefIds.includes(x.xrefId))),
  };

  // Map each XREF to its new goldenId
  const xrefToNewGolden = new Map<string, string>();
  for (const resRec of preview.resultingRecords) {
    for (const xid of resRec.xrefIds) {
      xrefToNewGolden.set(xid, resRec.goldenId);
    }
  }

  const nextXrefs = mdm.xrefs.map((x) => {
    const newGid = xrefToNewGolden.get(x.xrefId);
    if (!newGid) return x;
    const isDetached = newGid !== goldenId;
    return {
      ...x,
      goldenId: newGid,
      status: isDetached ? ('detached' as const) : ('active' as const),
      history: [
        ...x.history,
        {
          timestamp: ts,
          action: isDetached ? ('detached' as const) : ('unmerged' as const),
          fromGoldenId: goldenId,
          toGoldenId: newGid,
          actor: options.actor,
          note: options.reason || `${mode} unmerge recovery`,
        },
      ],
    };
  });

  const nextGoldenRecords = [
    ...mdm.goldenRecords.filter((g) => g.goldenId !== goldenId),
    ...preview.resultingRecords,
  ];

  // Register Do-Not-Match pairs so the match engine won't falsely re-merge
  const addedDoNotMatchPairs: DoNotMatchPair[] = [];
  if (options.addDoNotMatch) {
    for (let i = 0; i < preview.resultingRecords.length; i++) {
      for (let j = i + 1; j < preview.resultingRecords.length; j++) {
        for (const xa of preview.resultingRecords[i].xrefIds) {
          for (const xb of preview.resultingRecords[j].xrefIds) {
            const exists = mdm.doNotMatchPairs.some(
              (p) => (p.xrefIdA === xa && p.xrefIdB === xb) || (p.xrefIdA === xb && p.xrefIdB === xa)
            );
            if (!exists) {
              addedDoNotMatchPairs.push({
                id: makeId('dnm'),
                entityId: original.entityId,
                xrefIdA: xa,
                xrefIdB: xb,
                reason: options.reason || `Unmerged from ${goldenId}`,
                createdBy: options.actor,
                createdAt: ts,
              });
            }
          }
        }
      }
    }
  }

  const unmergeEvent: UnmergeEvent = {
    id: makeId('unm'),
    entityId: original.entityId,
    originalGoldenId: goldenId,
    mode,
    detachedXrefIds: preview.detachedXrefs.map((x) => x.xrefId),
    resultingGoldenIds: preview.resultingRecords.map((g) => g.goldenId),
    addedDoNotMatchPairIds: addedDoNotMatchPairs.map((p) => p.id),
    actor: options.actor,
    reason: options.reason || `${mode === 'full' ? 'Full unmerge' : 'Selective detachment'} recovery`,
    timestamp: ts,
    preUnmergeSnapshot,
    rolledBack: false,
  };

  // Resolve any open false-merge alerts linked to this golden record
  const nextTasks = mdm.stewardshipTasks.map((t) =>
    t.goldenId === goldenId && (t.status === 'open' || t.status === 'in_review')
      ? {
          ...t,
          status: 'resolved' as const,
          updatedAt: ts,
          resolutionNote: `Resolved via ${mode} unmerge (${unmergeEvent.id}) -> ${unmergeEvent.resultingGoldenIds.join(', ')}`,
        }
      : t
  );

  const auditEntry: AuditLogEntry = {
    id: makeId('aud'),
    module: 'mdm',
    action: mode === 'full' ? 'unmerge_full' : 'unmerge_selective',
    actor: options.actor,
    targetType: 'golden_record',
    targetId: goldenId,
    summary: `Performed ${mode} unmerge on ${goldenId}, producing ${preview.resultingRecords.map((r) => r.goldenId).join(', ')}${addedDoNotMatchPairs.length ? ` (+${addedDoNotMatchPairs.length} Do-Not-Match guard)` : ''}.`,
    timestamp: ts,
  };

  return {
    mdm: {
      ...mdm,
      xrefs: nextXrefs,
      goldenRecords: nextGoldenRecords,
      doNotMatchPairs: [...mdm.doNotMatchPairs, ...addedDoNotMatchPairs],
      unmergeEvents: [unmergeEvent, ...mdm.unmergeEvents],
      stewardshipTasks: nextTasks,
    },
    unmergeEvent,
    auditEntry,
  };
}

export function rollbackUnmerge(
  mdm: ProjectWorkspace['mdm'],
  unmergeEventId: string,
  actor: string
): { mdm: ProjectWorkspace['mdm']; auditEntry: AuditLogEntry } {
  const evt = mdm.unmergeEvents.find((u) => u.id === unmergeEventId);
  if (!evt) throw new Error(`Unmerge event ${unmergeEventId} not found.`);
  if (evt.rolledBack) throw new Error(`Unmerge event ${unmergeEventId} was already rolled back.`);

  const ts = nowIso();
  const removeGoldenIds = new Set(evt.resultingGoldenIds);
  const restoredGoldens = deepClone(evt.preUnmergeSnapshot.goldenRecords);
  const restoredXrefMap = new Map(evt.preUnmergeSnapshot.xrefs.map((x) => [x.xrefId, deepClone(x)]));

  const nextXrefs = mdm.xrefs.map((x) => {
    const snap = restoredXrefMap.get(x.xrefId);
    if (!snap) return x;
    return {
      ...snap,
      history: [
        ...x.history,
        {
          timestamp: ts,
          action: 'restored' as const,
          fromGoldenId: x.goldenId,
          toGoldenId: snap.goldenId,
          actor,
          note: `Rolled back unmerge ${unmergeEventId}`,
        },
      ],
    };
  });

  const nextGoldenRecords = [
    ...mdm.goldenRecords.filter((g) => !removeGoldenIds.has(g.goldenId)),
    ...restoredGoldens,
  ];

  const dnmRemove = new Set(evt.addedDoNotMatchPairIds);
  const nextDnm = mdm.doNotMatchPairs.filter((p) => !dnmRemove.has(p.id));

  const nextUnmergeEvents = mdm.unmergeEvents.map((u) =>
    u.id === unmergeEventId ? { ...u, rolledBack: true, rolledBackAt: ts } : u
  );

  const auditEntry: AuditLogEntry = {
    id: makeId('aud'),
    module: 'mdm',
    action: 'unmerge_rollback',
    actor,
    targetType: 'golden_record',
    targetId: evt.originalGoldenId,
    summary: `Rolled back unmerge ${unmergeEventId}, restoring ${evt.originalGoldenId} cluster.`,
    timestamp: ts,
  };

  return {
    mdm: {
      ...mdm,
      xrefs: nextXrefs,
      goldenRecords: nextGoldenRecords,
      doNotMatchPairs: nextDnm,
      unmergeEvents: nextUnmergeEvents,
    },
    auditEntry,
  };
}
