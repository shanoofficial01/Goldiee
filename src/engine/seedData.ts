import type { ProjectMeta, ProjectWorkspace } from '../types/goldiee';
import { createDatabase, type Database, exportDatabaseBytes } from './sqliteEngine';
import { nowIso } from './utils';

export interface SeededProjectBundle {
  workspace: ProjectWorkspace;
  sqliteBytes: Uint8Array;
}

/**
 * Creates a completely clean, blank Goldiee playground workspace with zero
 * preloaded tables, rules, entities, source systems, matches, mappings, or glossary terms.
 * Default CDQ severity-to-trust-downgrade bindings remain configured so trust scoring
 * works immediately as soon as the user creates CDQ rules and MDM entities.
 */
export async function buildBlankProjectSeed(meta: ProjectMeta): Promise<SeededProjectBundle> {
  const db: Database = await createDatabase();
  const ts = nowIso();
  const workspace: ProjectWorkspace = {
    meta: { ...meta, template: 'blank', updatedAt: ts },
    tables: {},
    mdm: {
      entities: [],
      sourceSystems: [],
      survivorshipRules: [],
      trustDowngradeBindings: [
        { id: 'tdb_crit', cdqSeverity: 'critical', penaltyPoints: 30, enabled: true, description: 'Critical rule failure strongly demotes source record trust.' },
        { id: 'tdb_high', cdqSeverity: 'high', penaltyPoints: 18, enabled: true, description: 'High-severity format/placeholder defect demotes winning field priority.' },
        { id: 'tdb_med', cdqSeverity: 'medium', penaltyPoints: 8, enabled: true, description: 'Statistical outlier or numeric range warning.' },
        { id: 'tdb_low', cdqSeverity: 'low', penaltyPoints: 3, enabled: true, description: 'Minor whitespace or style defect.' },
      ],
      xrefs: [],
      goldenRecords: [],
      matchRules: [],
      matchCandidates: [],
      mergeEvents: [],
      unmergeEvents: [],
      doNotMatchPairs: [],
      stewardshipTasks: [],
    },
    cdgc: {
      assets: [],
      domains: [],
      glossaryTerms: [],
      classificationPolicies: [],
      stakeholders: [],
      changeRequests: [],
      scorecards: [],
      lastSyncedAt: ts,
    },
    cdi: {
      connections: [
        {
          id: 'conn_local',
          name: 'Local Playground SQLite',
          connectorType: 'CSV_SQLite',
          hostLabel: 'workspace.db',
          databaseName: (meta.code || 'play').toLowerCase(),
          tables: [],
          status: 'connected',
          lastTestedAt: ts,
          description: 'Built-in relational store backing every CSV table you import.',
        },
      ],
      mappings: [],
      taskflows: [],
      executionRuns: [],
      parameters: [],
      schedules: [],
    },
    cdq: {
      rules: [],
      ruleSets: [],
      profiles: {},
      exceptions: [],
      trustSignals: [],
    },
    auditLogs: [
      {
        id: 'aud_init',
        module: 'hub',
        action: 'project_created',
        actor: meta.owner || 'Builder',
        targetType: 'project',
        targetId: meta.id,
        summary: `Initialized clean playground "${meta.name}". Ready to build from scratch!`,
        timestamp: ts,
      },
    ],
  };

  const sqliteBytes = exportDatabaseBytes(db);
  db.close();
  return { workspace, sqliteBytes };
}
