import type {
  CatalogAsset,
  CdqDimension,
  ClassificationPolicy,
  ColumnLineageMapping,
  LineageEdge,
  LineageGraph,
  LineageNode,
  ProjectWorkspace,
  QualityScorecard,
} from '../types/goldiee';
import { nowIso } from './utils';

export function syncCatalogAssets(workspace: ProjectWorkspace): {
  assets: CatalogAsset[];
  scorecards: QualityScorecard[];
  lastSyncedAt: string;
} {
  const ts = nowIso();
  const prevById = new Map(workspace.cdgc.assets.map((a) => [a.id, a]));
  const defaultDomainId = workspace.cdgc.domains[0]?.id;
  const assets: CatalogAsset[] = [];

  // Map table -> average CDQ rule score
  const tableScoreMap = new Map<string, number[]>();
  const ruleDimMap = new Map<string, Record<CdqDimension, number[]>>();
  for (const r of workspace.cdq.rules) {
    if (r.lastScore !== undefined) {
      const list = tableScoreMap.get(r.tableName) ?? [];
      list.push(r.lastScore);
      tableScoreMap.set(r.tableName, list);
      if (!ruleDimMap.has(r.tableName)) {
        ruleDimMap.set(r.tableName, { completeness: [], validity: [], consistency: [], uniqueness: [], accuracy: [] });
      }
      ruleDimMap.get(r.tableName)![r.dimension].push(r.lastScore);
    }
  }
  const avg = (arr?: number[]) =>
    arr && arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : undefined;

  const upsert = (incoming: CatalogAsset) => {
    const prev = prevById.get(incoming.id);
    assets.push({
      ...incoming,
      domainId: prev?.domainId ?? incoming.domainId ?? defaultDomainId,
      description: prev?.description || incoming.description,
      isCde: prev?.isCde ?? incoming.isCde,
      cdeImpact: prev?.cdeImpact ?? incoming.cdeImpact,
      classifications: prev ? Array.from(new Set([...prev.classifications, ...incoming.classifications])) : incoming.classifications,
      glossaryTermIds: prev?.glossaryTermIds ?? incoming.glossaryTermIds,
      ownerId: prev?.ownerId ?? incoming.ownerId,
      stewardId: prev?.stewardId ?? incoming.stewardId,
      qualityScore: incoming.qualityScore ?? prev?.qualityScore,
      updatedAt: ts,
    });
  };

  // 1. CSV-backed tables & columns
  for (const tbl of Object.values(workspace.tables)) {
    const tblAssetId = `tbl:${tbl.name}`;
    const qScore = avg(tableScoreMap.get(tbl.name));
    const assetType = tbl.isCuratedTarget ? 'target_table' : 'csv_table';
    upsert({
      id: tblAssetId,
      type: assetType,
      name: tbl.name,
      qualifiedName: `goldiee.${tbl.name}`,
      description: tbl.description ?? `CSV-backed relational table (${tbl.rowCount} rows, v${tbl.currentVersion})`,
      isCde: false,
      classifications: [],
      glossaryTermIds: [],
      qualityScore: qScore,
      rowCount: tbl.rowCount,
      metadata: {
        version: tbl.currentVersion,
        columnCount: tbl.columns.length,
        sourceFile: tbl.sourceFileName ?? 'inline',
      },
      updatedAt: ts,
    });

    for (const col of tbl.columns) {
      upsert({
        id: `col:${tbl.name}.${col.name}`,
        type: 'column',
        name: col.name,
        qualifiedName: `goldiee.${tbl.name}.${col.name}`,
        parentId: tblAssetId,
        description: `Column (${col.inferredType})${col.isPrimaryKeyHint ? ' — Primary Key candidate' : ''}${col.foreignKeyHint ? ` — FK → ${col.foreignKeyHint.table}.${col.foreignKeyHint.column}` : ''}`,
        isCde: false,
        classifications: [],
        glossaryTermIds: [],
        metadata: {
          sqlType: col.sqlType,
          inferredType: col.inferredType,
          nullable: col.nullable,
          uniqueRatio: col.uniqueRatio,
          isPkHint: col.isPrimaryKeyHint,
          samples: col.sampleValues.slice(0, 3).join(', '),
        },
        updatedAt: ts,
      });
    }
  }

  // 2. MDM entities & attributes
  for (const entity of workspace.mdm.entities) {
    const entAssetId = `mdm:${entity.id}`;
    const entityRecords = workspace.mdm.goldenRecords.filter((g) => g.entityId === entity.id);
    const avgTrust = entityRecords.length
      ? Math.round((entityRecords.reduce((a, g) => a + g.overallTrust, 0) / entityRecords.length) * 10) / 10
      : undefined;
    upsert({
      id: entAssetId,
      type: 'mdm_entity',
      name: entity.name,
      qualifiedName: `mdm.${entity.name}`,
      domainId: entity.domainId,
      ownerId: entity.ownerId,
      stewardId: entity.stewardId,
      description: entity.description,
      isCde: false,
      classifications: [],
      glossaryTermIds: [],
      qualityScore: avgTrust,
      rowCount: entityRecords.length,
      metadata: {
        goldenRecordCount: entityRecords.length,
        businessKey: entity.businessKeyAttribute,
        surrogatePrefix: entity.surrogateKeyPrefix,
      },
      updatedAt: ts,
    });

    for (const attr of entity.attributes) {
      const surv = workspace.mdm.survivorshipRules.find(
        (r) => r.entityId === entity.id && r.attributeName === attr.name
      );
      upsert({
        id: `mdmattr:${entity.id}.${attr.name}`,
        type: 'mdm_attribute',
        name: attr.name,
        qualifiedName: `mdm.${entity.name}.${attr.name}`,
        parentId: entAssetId,
        domainId: entity.domainId,
        description: attr.description ?? `MDM attribute (${attr.dataType})${surv ? ` — Survivorship: ${surv.strategy}` : ''}`,
        isCde: attr.isCde,
        classifications: [],
        glossaryTermIds: [],
        metadata: {
          dataType: attr.dataType,
          required: attr.required,
          isBusinessKey: attr.isBusinessKey,
          isSurrogateKey: attr.isSurrogateKey,
          survivorship: surv?.strategy ?? 'source_ranking',
        },
        updatedAt: ts,
      });
    }
  }

  // 3. CDI mappings
  for (const m of workspace.cdi.mappings) {
    upsert({
      id: `cdi:${m.id}`,
      type: 'cdi_mapping',
      name: m.name,
      qualifiedName: `cdi.${m.name}`,
      description: m.description,
      isCde: false,
      classifications: [],
      glossaryTermIds: [],
      metadata: {
        stageCount: m.nodes.length,
        lastRunStatus: m.lastRunStatus ?? 'never',
      },
      updatedAt: ts,
    });
  }

  // 4. CDQ rule sets
  for (const rs of workspace.cdq.ruleSets) {
    upsert({
      id: `cdq:${rs.id}`,
      type: 'cdq_ruleset',
      name: rs.name,
      qualifiedName: `cdq.${rs.name}`,
      description: rs.description,
      isCde: false,
      classifications: [],
      glossaryTermIds: [],
      qualityScore: rs.overallScore,
      rowCount: rs.totalRows,
      metadata: {
        tableName: rs.tableName,
        ruleCount: rs.ruleIds.length,
        failingRows: rs.failingRows ?? 0,
      },
      updatedAt: ts,
    });
  }

  // Build quality scorecards from CDQ rule sets and tables
  const scorecards: QualityScorecard[] = [];
  for (const rs of workspace.cdq.ruleSets) {
    if (rs.overallScore === undefined) continue;
    scorecards.push({
      assetId: `tbl:${rs.tableName}`,
      assetName: rs.tableName,
      assetType: 'csv_table',
      overallScore: rs.overallScore,
      dimensions: rs.dimensionScores,
      failingRows: rs.failingRows ?? 0,
      totalRows: rs.totalRows ?? workspace.tables[rs.tableName]?.rowCount ?? 0,
      lastEvaluatedAt: rs.lastRunAt ?? ts,
    });
  }
  for (const entity of workspace.mdm.entities) {
    const grs = workspace.mdm.goldenRecords.filter((g) => g.entityId === entity.id);
    if (!grs.length) continue;
    const avgTrust = Math.round((grs.reduce((a, g) => a + g.overallTrust, 0) / grs.length) * 10) / 10;
    const flagged = grs.filter((g) => g.status === 'false_merge_alert' || g.status === 'review_flagged').length;
    scorecards.push({
      assetId: `mdm:${entity.id}`,
      assetName: `MDM ${entity.name}`,
      assetType: 'mdm_entity',
      overallScore: avgTrust,
      dimensions: {
        completeness: Math.min(100, Math.round(avgTrust + 3)),
        validity: avgTrust,
        consistency: Math.max(0, Math.round(avgTrust - flagged * 4)),
        uniqueness: Math.max(0, Math.round(100 - flagged * 6)),
        accuracy: avgTrust,
      },
      failingRows: flagged,
      totalRows: grs.length,
      lastEvaluatedAt: ts,
    });
  }

  return { assets, scorecards, lastSyncedAt: ts };
}

export function runClassificationScan(
  assets: CatalogAsset[],
  policies: ClassificationPolicy[]
): { assets: CatalogAsset[]; taggedCount: number } {
  let taggedCount = 0;
  const active = policies.filter((p) => p.enabled);

  const nextAssets = assets.map((asset) => {
    if (asset.type !== 'column' && asset.type !== 'mdm_attribute') return asset;
    const tags = new Set(asset.classifications);
    let added = false;

    for (const pol of active) {
      let colMatch = false;
      let valMatch = false;
      try {
        if (pol.columnPattern) {
          colMatch = new RegExp(pol.columnPattern, 'i').test(asset.name);
        }
        if (pol.valuePattern && asset.metadata.samples) {
          valMatch = new RegExp(pol.valuePattern, 'i').test(String(asset.metadata.samples));
        }
      } catch {
        continue;
      }
      if (colMatch || valMatch) {
        if (!tags.has(pol.code)) {
          tags.add(pol.code);
          added = true;
        }
      }
    }

    if (added) taggedCount++;
    return added ? { ...asset, classifications: Array.from(tags), updatedAt: nowIso() } : asset;
  });

  return { assets: nextAssets, taggedCount };
}

export function buildLineageGraph(workspace: ProjectWorkspace): LineageGraph {
  const nodes: LineageNode[] = [];
  const edges: LineageEdge[] = [];
  const columnMappings: ColumnLineageMapping[] = [];

  const nodeExists = new Set<string>();
  const addNode = (n: LineageNode) => {
    if (nodeExists.has(n.id)) return;
    nodeExists.add(n.id);
    nodes.push(n);
  };
  const edgeExists = new Set<string>();
  const addEdge = (sourceId: string, targetId: string, label?: string) => {
    const key = `${sourceId}->${targetId}`;
    if (edgeExists.has(key) || !nodeExists.has(sourceId) || !nodeExists.has(targetId)) return;
    edgeExists.add(key);
    edges.push({ id: `e_${key}`, sourceId, targetId, label });
  };
  const addColMap = (
    sourceNodeId: string,
    sourceColumn: string,
    targetNodeId: string,
    targetColumn: string,
    transformNote?: string
  ) => {
    columnMappings.push({
      id: `cm_${sourceNodeId}.${sourceColumn}->${targetNodeId}.${targetColumn}`,
      sourceNodeId,
      sourceColumn,
      targetNodeId,
      targetColumn,
      transformNote,
    });
  };

  // Stage 0: Source CSV Tables
  for (const tbl of Object.values(workspace.tables)) {
    if (tbl.isCuratedTarget) continue;
    addNode({
      id: `src:${tbl.name}`,
      type: 'source_table',
      label: tbl.name,
      subtitle: `${tbl.rowCount} rows · v${tbl.currentVersion}`,
      stage: 0,
      assetId: `tbl:${tbl.name}`,
      rowCount: tbl.rowCount,
      columns: tbl.columns.map((c) => c.name),
    });
  }

  // Stage 1: CDI Mappings
  for (const m of workspace.cdi.mappings) {
    const allCols = new Set<string>();
    const sourceTables = m.nodes.filter((n) => n.type === 'source' && n.config.tableName).map((n) => n.config.tableName!);
    sourceTables.forEach((t) => workspace.tables[t]?.columns.forEach((c) => allCols.add(c.name)));
    m.nodes
      .filter((n) => n.type === 'expression')
      .forEach((n) => n.config.expressions?.forEach((ex) => allCols.add(ex.outputColumn)));

    addNode({
      id: `cdi:${m.id}`,
      type: 'cdi_mapping',
      label: m.name,
      subtitle: `${m.nodes.length} stages · ${m.lastRunStatus ?? 'ready'}`,
      stage: 1,
      assetId: `cdi:${m.id}`,
      columns: Array.from(allCols),
    });

    for (const srcTbl of sourceTables) {
      addEdge(`src:${srcTbl}`, `cdi:${m.id}`, 'reads');
      const cols = workspace.tables[srcTbl]?.columns ?? [];
      for (const col of cols) {
        addColMap(`src:${srcTbl}`, col.name, `cdi:${m.id}`, col.name, 'Source extract');
      }
    }
  }

  // Stage 2: CDQ Rule Sets
  for (const rs of workspace.cdq.ruleSets) {
    const tblCols = workspace.tables[rs.tableName]?.columns.map((c) => c.name) ?? [];
    addNode({
      id: `cdq:${rs.id}`,
      type: 'cdq_ruleset',
      label: rs.name,
      subtitle: rs.overallScore !== undefined ? `Score ${rs.overallScore}%` : `${rs.ruleIds.length} rules`,
      stage: 2,
      assetId: `cdq:${rs.id}`,
      qualityScore: rs.overallScore,
      rowCount: rs.totalRows,
      columns: tblCols,
    });

    // Connect from CDI mappings referencing this rule set or directly from source table
    const linkedMappings = workspace.cdi.mappings.filter((m) =>
      m.nodes.some((n) => n.type === 'cdq_check' && n.config.ruleSetId === rs.id)
    );
    if (linkedMappings.length > 0) {
      for (const lm of linkedMappings) {
        addEdge(`cdi:${lm.id}`, `cdq:${rs.id}`, 'validates');
        for (const col of tblCols) {
          addColMap(`cdi:${lm.id}`, col, `cdq:${rs.id}`, col, 'CDQ rule check');
        }
      }
    } else if (nodeExists.has(`src:${rs.tableName}`)) {
      addEdge(`src:${rs.tableName}`, `cdq:${rs.id}`, 'profiles');
      for (const col of tblCols) {
        addColMap(`src:${rs.tableName}`, col, `cdq:${rs.id}`, col, 'Direct validation');
      }
    }
  }

  // Stage 3: MDM Entities
  for (const entity of workspace.mdm.entities) {
    const grs = workspace.mdm.goldenRecords.filter((g) => g.entityId === entity.id);
    const avgTrust = grs.length
      ? Math.round((grs.reduce((a, g) => a + g.overallTrust, 0) / grs.length) * 10) / 10
      : undefined;
    addNode({
      id: `mdm:${entity.id}`,
      type: 'mdm_entity',
      label: `${entity.name} 360`,
      subtitle: `${grs.length} golden records`,
      stage: 3,
      assetId: `mdm:${entity.id}`,
      qualityScore: avgTrust,
      rowCount: grs.length,
      columns: entity.attributes.map((a) => a.name),
    });

    // Find source tables feeding this entity via XREFs
    const xrefs = workspace.mdm.xrefs.filter((x) => x.entityId === entity.id);
    const srcTables = Array.from(new Set(xrefs.map((x) => x.sourceTable)));
    for (const st of srcTables) {
      const ruleSetsForTable = workspace.cdq.ruleSets.filter((rs) => rs.tableName === st);
      if (ruleSetsForTable.length > 0) {
        for (const rs of ruleSetsForTable) {
          addEdge(`cdq:${rs.id}`, `mdm:${entity.id}`, 'trust feed');
          for (const attr of entity.attributes) {
            const matchCol = workspace.tables[st]?.columns.find(
              (c) => c.name.toLowerCase() === attr.name.toLowerCase()
            );
            if (matchCol) {
              const surv = workspace.mdm.survivorshipRules.find(
                (r) => r.entityId === entity.id && r.attributeName === attr.name
              );
              addColMap(
                `cdq:${rs.id}`,
                matchCol.name,
                `mdm:${entity.id}`,
                attr.name,
                `Survivorship: ${surv?.strategy ?? 'source_ranking'}`
              );
            }
          }
        }
      } else if (nodeExists.has(`src:${st}`)) {
        addEdge(`src:${st}`, `mdm:${entity.id}`, 'ingests');
        for (const attr of entity.attributes) {
          const matchCol = workspace.tables[st]?.columns.find(
            (c) => c.name.toLowerCase() === attr.name.toLowerCase()
          );
          if (matchCol) {
            addColMap(`src:${st}`, matchCol.name, `mdm:${entity.id}`, attr.name, 'Direct XREF ingest');
          }
        }
      }
    }

    // Connect CDI mappings targeting MDM entity
    for (const m of workspace.cdi.mappings) {
      const hitsEntity = m.nodes.some(
        (n) => n.type === 'target' && n.config.targetMode === 'mdm_staging' && n.config.targetEntityId === entity.id
      );
      if (hitsEntity) {
        addEdge(`cdi:${m.id}`, `mdm:${entity.id}`, 'stages XREF');
      }
    }
  }

  // Stage 4: Curated Target Tables
  for (const tbl of Object.values(workspace.tables)) {
    if (!tbl.isCuratedTarget) continue;
    addNode({
      id: `tgt:${tbl.name}`,
      type: 'target_table',
      label: tbl.name,
      subtitle: `${tbl.rowCount} curated rows`,
      stage: 4,
      assetId: `tbl:${tbl.name}`,
      rowCount: tbl.rowCount,
      columns: tbl.columns.map((c) => c.name),
    });
    for (const m of workspace.cdi.mappings) {
      const tgt = m.nodes.find((n) => n.type === 'target' && n.config.tableName === tbl.name);
      if (tgt) {
        const rsNodes = m.nodes.filter((n) => n.type === 'cdq_check' && n.config.ruleSetId);
        if (rsNodes.length > 0) {
          for (const rn of rsNodes) {
            addEdge(`cdq:${rn.config.ruleSetId}`, `tgt:${tbl.name}`, 'loads clean');
            for (const c of tbl.columns) {
              addColMap(`cdq:${rn.config.ruleSetId}`, c.name, `tgt:${tbl.name}`, c.name, 'Validated target load');
            }
          }
        } else {
          addEdge(`cdi:${m.id}`, `tgt:${tbl.name}`, 'loads');
          for (const c of tbl.columns) {
            addColMap(`cdi:${m.id}`, c.name, `tgt:${tbl.name}`, c.name, 'Mapped output');
          }
        }
      }
    }
  }

  // Also add a curated reporting target node linked from primary MDM entities if none exist
  for (const entity of workspace.mdm.entities) {
    const martId = `tgt:dm_${entity.name.toLowerCase()}_360`;
    addNode({
      id: martId,
      type: 'target_table',
      label: `dm_${entity.name.toLowerCase()}_360`,
      subtitle: 'Golden record mart',
      stage: 4,
      rowCount: workspace.mdm.goldenRecords.filter((g) => g.entityId === entity.id).length,
      columns: entity.attributes.map((a) => a.name),
    });
    addEdge(`mdm:${entity.id}`, martId, 'publishes golden');
    for (const a of entity.attributes) {
      addColMap(`mdm:${entity.id}`, a.name, martId, a.name, 'Published golden field');
    }
  }

  return { nodes, edges, columnMappings };
}

export function traceColumnLineage(
  graph: LineageGraph,
  columnName: string
): { highlightedNodeIds: Set<string>; highlightedEdgeIds: Set<string>; notes: { from: string; to: string; note: string }[] } {
  const lower = columnName.toLowerCase();
  const matchedMappings = graph.columnMappings.filter(
    (cm) => cm.sourceColumn.toLowerCase() === lower || cm.targetColumn.toLowerCase() === lower
  );
  const highlightedNodeIds = new Set<string>();
  const highlightedEdgeIds = new Set<string>();
  const notes: { from: string; to: string; note: string }[] = [];

  for (const cm of matchedMappings) {
    highlightedNodeIds.add(cm.sourceNodeId);
    highlightedNodeIds.add(cm.targetNodeId);
    const e = graph.edges.find((edge) => edge.sourceId === cm.sourceNodeId && edge.targetId === cm.targetNodeId);
    if (e) highlightedEdgeIds.add(e.id);
    if (cm.transformNote) {
      const fromLabel = graph.nodes.find((n) => n.id === cm.sourceNodeId)?.label ?? cm.sourceNodeId;
      const toLabel = graph.nodes.find((n) => n.id === cm.targetNodeId)?.label ?? cm.targetNodeId;
      notes.push({ from: `${fromLabel}.${cm.sourceColumn}`, to: `${toLabel}.${cm.targetColumn}`, note: cm.transformNote });
    }
  }

  // Fallback: highlight any node containing the column
  if (highlightedNodeIds.size === 0) {
    for (const n of graph.nodes) {
      if (n.columns.some((c) => c.toLowerCase() === lower)) {
        highlightedNodeIds.add(n.id);
      }
    }
  }

  return { highlightedNodeIds, highlightedEdgeIds, notes };
}
