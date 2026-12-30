import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { runClassificationScan, syncCatalogAssets } from '../engine/cdgcEngine';
import { executeMapping, runTaskflowPlan, type MappingExecutionOutput } from '../engine/cdiEngine';
import { profileTable, runRuleSet } from '../engine/cdqEngine';
import {
  deleteTableAndSnapshots,
  importCsvAsTable,
  queryTableWithFilters,
  refreshTableMetaFromDb,
  restoreTableSnapshot,
} from '../engine/csvDb';
import {
  applyTrustSignals,
  executeUnmerge as engineExecuteUnmerge,
  findMatchCandidates,
  mergeGoldenRecords,
  recalculateAllGoldenRecords,
  resolveGoldenRecord,
  rollbackUnmerge as engineRollbackUnmerge,
} from '../engine/mdmEngine';
import { buildBlankProjectSeed } from '../engine/seedData';
import { createDatabase, type Database, exportDatabaseBytes, getTableRows, runSqlQuery } from '../engine/sqliteEngine';
import { IndexedDbStorageAdapter } from '../engine/storage/indexedDbAdapter';
import { base64ToBytes, bytesToBase64, makeId, nowIso } from '../engine/utils';
import type {
  AuditLogEntry,
  CatalogAsset,
  CdiConnection,
  CdiMapping,
  CdiTaskflow,
  CdqRule,
  CdqRuleSet,
  ClassificationPolicy,
  GlossaryTerm,
  GovernanceChangeRequest,
  GovernanceDomain,
  GoldieeSnapshotFile,
  MappingParameter,
  MatchRule,
  MdmEntity,
  ModuleId,
  PageLayoutConfig,
  PipelineSchedule,
  ProjectMeta,
  ProjectWorkspace,
  QuarantineException,
  SourceSystem,
  SqlQueryResult,
  Stakeholder,
  StewardshipTask,
  SurvivorshipRule,
  TableFilterCondition,
  TrustDowngradeBinding,
  XrefRecord,
} from '../types/goldiee';

export interface ToastItem {
  id: string;
  level: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message?: string;
}

interface WorkspaceContextValue {
  ready: boolean;
  loadError: string | null;
  savingState: 'saved' | 'saving' | 'error';
  projects: ProjectMeta[];
  workspace: ProjectWorkspace | null;
  dbVersion: number;
  toasts: ToastItem[];
  launcherOpen: boolean;
  searchOpen: boolean;
  snapshotModalOpen: boolean;
  setLauncherOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setSnapshotModalOpen: (open: boolean) => void;
  notify: (level: ToastItem['level'], title: string, message?: string) => void;
  dismissToast: (id: string) => void;

  // Project lifecycle
  switchProject: (projectId: string) => Promise<void>;
  createProject: (input: { name: string; code: string; domain: string; description: string; owner: string }) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;
  resetActiveProject: () => Promise<void>;
  clearAllAndStartFresh: () => Promise<void>;
  buildJsonSnapshot: () => GoldieeSnapshotFile | null;
  importJsonSnapshot: (snapshot: GoldieeSnapshotFile) => Promise<void>;
  exportSqliteBytes: () => Uint8Array | null;
  importSqliteFile: (bytes: Uint8Array) => Promise<void>;

  // CSV-as-DB
  uploadCsvTable: (tableName: string, csvText: string, options?: { displayName?: string; sourceFileName?: string; description?: string; note?: string }) => void;
  restoreTableVersion: (tableName: string, version: number) => void;
  deleteTable: (tableName: string) => void;
  executeSql: (sql: string) => SqlQueryResult;
  queryTable: (tableName: string, filters?: TableFilterCondition[], sortCol?: string, sortDir?: 'asc' | 'desc', limit?: number) => SqlQueryResult;

  // MDM
  upsertEntity: (entity: MdmEntity) => void;
  deleteEntity: (entityId: string) => void;
  updatePageLayout: (entityId: string, layout: PageLayoutConfig) => void;
  upsertSourceSystem: (source: SourceSystem) => void;
  deleteSourceSystem: (sourceId: string) => void;
  ingestCsvTableToMdm: (tableName: string, entityId: string, sourceSystemId: string, sourceKeyColumn: string) => number;
  reorderSourceSystems: (orderedIds: string[]) => void;
  upsertSurvivorshipRule: (rule: SurvivorshipRule) => void;
  updateTrustDowngradeBinding: (binding: TrustDowngradeBinding) => void;
  recalculateMdmTrustAndGolden: () => void;
  upsertMatchRule: (rule: MatchRule) => void;
  runMatchJob: (ruleId: string) => number;
  mergePair: (candidateId: string | null, entityId: string, survivorGoldenId: string, victimGoldenId: string, score: number, reason: string) => void;
  autoMergeAboveThreshold: (ruleId: string) => number;
  rejectCandidate: (candidateId: string) => void;
  executeUnmerge: (goldenId: string, mode: 'full' | 'selective', detachXrefIds: string[], options: { reason: string; addDoNotMatch: boolean }) => string[];
  rollbackUnmerge: (unmergeEventId: string) => void;
  updateStewardshipTask: (taskId: string, status: StewardshipTask['status'], note?: string) => void;

  // CDQ
  upsertCdqRule: (rule: CdqRule) => void;
  deleteCdqRule: (ruleId: string) => void;
  runTableProfile: (tableName: string) => void;
  upsertRuleSet: (ruleSet: CdqRuleSet) => void;
  executeRuleSet: (ruleSetId: string) => { score: number; exceptionsCount: number; signalsCount: number };
  updateExceptionStatus: (exceptionId: string, status: QuarantineException['status']) => void;
  getDbRef: () => Database | null;

  // CDI
  upsertConnection: (conn: CdiConnection) => void;
  upsertMapping: (mapping: CdiMapping) => void;
  deleteMapping: (mappingId: string) => void;
  previewMapping: (mapping: CdiMapping, stopAtNodeId?: string) => MappingExecutionOutput | null;
  runMapping: (mappingId: string) => MappingExecutionOutput | null;
  upsertTaskflow: (tf: CdiTaskflow) => void;
  runTaskflow: (taskflowId: string) => void;
  upsertParameter: (param: MappingParameter) => void;
  deleteParameter: (paramId: string) => void;
  upsertSchedule: (schedule: PipelineSchedule) => void;

  // CDGC
  updateCatalogAsset: (assetId: string, patch: Partial<CatalogAsset>) => void;
  upsertDomain: (domain: GovernanceDomain) => void;
  upsertGlossaryTerm: (term: GlossaryTerm) => void;
  upsertClassificationPolicy: (policy: ClassificationPolicy) => void;
  runAutoClassificationScan: () => number;
  upsertStakeholder: (stakeholder: Stakeholder) => void;
  upsertChangeRequest: (cr: GovernanceChangeRequest) => void;
  transitionChangeRequest: (crId: string, status: GovernanceChangeRequest['status'], comment?: string, author?: string) => void;
  triggerCatalogSync: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function withAudit(ws: ProjectWorkspace, module: ModuleId, action: string, targetType: string, targetId: string, summary: string, actor = 'Current User'): ProjectWorkspace {
  const entry: AuditLogEntry = {
    id: makeId('aud'),
    module,
    action,
    actor,
    targetType,
    targetId,
    summary,
    timestamp: nowIso(),
  };
  return {
    ...ws,
    meta: { ...ws.meta, updatedAt: entry.timestamp },
    auditLogs: [entry, ...ws.auditLogs].slice(0, 200),
  };
}

function applyCdgcSync(ws: ProjectWorkspace): ProjectWorkspace {
  const synced = syncCatalogAssets(ws);
  return {
    ...ws,
    cdgc: {
      ...ws.cdgc,
      assets: synced.assets,
      scorecards: synced.scorecards,
      lastSyncedAt: synced.lastSyncedAt,
    },
  };
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const storageRef = useRef<IndexedDbStorageAdapter>(new IndexedDbStorageAdapter());
  const dbRef = useRef<Database | null>(null);
  const wsRef = useRef<ProjectWorkspace | null>(null);
  const projectsRef = useRef<ProjectMeta[]>([]);

  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingState, setSavingState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [workspace, setWorkspace] = useState<ProjectWorkspace | null>(null);
  const [dbVersion, setDbVersion] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [snapshotModalOpen, setSnapshotModalOpen] = useState(false);

  wsRef.current = workspace;
  projectsRef.current = projects;

  const notify = useCallback((level: ToastItem['level'], title: string, message?: string) => {
    const id = makeId('tst');
    setToasts((prev) => [...prev.slice(-4), { id, level, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const persistWorkspace = useCallback(async (nextWs: ProjectWorkspace, saveSqlite = false) => {
    setSavingState('saving');
    try {
      wsRef.current = nextWs;
      setWorkspace(nextWs);
      const nextProjects = projectsRef.current.some((p) => p.id === nextWs.meta.id)
        ? projectsRef.current.map((p) => (p.id === nextWs.meta.id ? nextWs.meta : p))
        : [nextWs.meta, ...projectsRef.current];
      projectsRef.current = nextProjects;
      setProjects(nextProjects);

      await storageRef.current.saveWorkspace(nextWs.meta.id, nextWs);
      await storageRef.current.saveProjectIndex({ activeProjectId: nextWs.meta.id, projects: nextProjects });
      if (saveSqlite && dbRef.current) {
        await storageRef.current.saveSqliteBytes(nextWs.meta.id, exportDatabaseBytes(dbRef.current));
        setDbVersion((v) => v + 1);
      }
      setSavingState('saved');
    } catch (err) {
      console.error('Persistence error:', err);
      setSavingState('error');
    }
  }, []);

  // Initialize from IndexedDB or seed defaults on first run
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const storage = storageRef.current;
        const idx = await storage.getProjectIndex();
        if (idx.projects.length === 0) {
          const ts = nowIso();
          const blankMeta: ProjectMeta = {
            id: 'proj_playground_1',
            name: 'My Goldiee Playground',
            code: 'PLAY',
            domain: 'Data Engineering Lab',
            description: 'Clean workspace ready for your CSV tables, quality rules, pipelines, master entities, and governance.',
            owner: 'Builder',
            template: 'blank',
            createdAt: ts,
            updatedAt: ts,
          };
          const blank = await buildBlankProjectSeed(blankMeta);
          await storage.saveWorkspace(blank.workspace.meta.id, blank.workspace);
          await storage.saveSqliteBytes(blank.workspace.meta.id, blank.sqliteBytes);
          const allMetas = [blank.workspace.meta];
          await storage.saveProjectIndex({ activeProjectId: blank.workspace.meta.id, projects: allMetas });

          const db = await createDatabase(blank.sqliteBytes);
          if (cancelled) {
            db.close();
            return;
          }
          dbRef.current = db;
          wsRef.current = blank.workspace;
          projectsRef.current = allMetas;
          setProjects(allMetas);
          setWorkspace(blank.workspace);
          setDbVersion(1);
          setReady(true);
          return;
        }

        const activeId = idx.activeProjectId ?? idx.projects[0].id;
        let ws = await storage.getWorkspace(activeId);
        let bytes = await storage.getSqliteBytes(activeId);
        if (!ws) {
          const ts = nowIso();
          const fallbackMeta = idx.projects.find((p) => p.id === activeId) ?? {
            id: activeId,
            name: 'My Goldiee Playground',
            code: 'PLAY',
            domain: 'Data Engineering Lab',
            description: 'Clean workspace ready to practice from scratch.',
            owner: 'Builder',
            template: 'blank' as const,
            createdAt: ts,
            updatedAt: ts,
          };
          const rebuilt = await buildBlankProjectSeed({ ...fallbackMeta, template: 'blank' });
          ws = rebuilt.workspace;
          bytes = rebuilt.sqliteBytes;
          await storage.saveWorkspace(ws.meta.id, ws);
          await storage.saveSqliteBytes(ws.meta.id, bytes);
        }
        const db = await createDatabase(bytes);
        if (cancelled) {
          db.close();
          return;
        }
        dbRef.current = db;
        wsRef.current = ws;
        projectsRef.current = idx.projects;
        setProjects(idx.projects);
        setWorkspace(ws);
        setDbVersion(1);
        setReady(true);
      } catch (err) {
        console.error('Initialization failed:', err);
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : String(err));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Global keyboard shortcut: Ctrl/Cmd+K for search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Project lifecycle actions
  const switchProject = useCallback(async (projectId: string) => {
    const storage = storageRef.current;
    const ws = await storage.getWorkspace(projectId);
    const bytes = await storage.getSqliteBytes(projectId);
    if (!ws) {
      notify('error', 'Project not found', `Workspace ${projectId} could not be loaded.`);
      return;
    }
    if (dbRef.current) dbRef.current.close();
    dbRef.current = await createDatabase(bytes);
    wsRef.current = ws;
    setWorkspace(ws);
    setDbVersion((v) => v + 1);
    await storage.saveProjectIndex({ activeProjectId: projectId, projects: projectsRef.current });
    notify('info', `Switched to ${ws.meta.name}`, `${Object.keys(ws.tables).length} tables · ${ws.mdm.goldenRecords.length} golden records`);
  }, [notify]);

  const createProject = useCallback(
    async (input: { name: string; code: string; domain: string; description: string; owner: string }) => {
      const id = makeId('proj');
      const ts = nowIso();
      const meta: ProjectMeta = {
        id,
        name: input.name.trim(),
        code: (input.code.trim() || input.name.slice(0, 4)).toUpperCase(),
        domain: input.domain.trim() || 'Data Engineering Lab',
        description: input.description.trim() || 'Clean Goldiee playground workspace.',
        owner: input.owner.trim() || 'Builder',
        template: 'blank',
        createdAt: ts,
        updatedAt: ts,
      };
      const bundle = await buildBlankProjectSeed(meta);

      await storageRef.current.saveWorkspace(id, bundle.workspace);
      await storageRef.current.saveSqliteBytes(id, bundle.sqliteBytes);
      const nextProjects = [bundle.workspace.meta, ...projectsRef.current];
      projectsRef.current = nextProjects;
      setProjects(nextProjects);
      await storageRef.current.saveProjectIndex({ activeProjectId: id, projects: nextProjects });

      if (dbRef.current) dbRef.current.close();
      dbRef.current = await createDatabase(bundle.sqliteBytes);
      wsRef.current = bundle.workspace;
      setWorkspace(bundle.workspace);
      setDbVersion((v) => v + 1);
      notify('success', `Created blank project "${meta.name}"`, 'Ready to build from scratch across all modules.');
    },
    [notify]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      if (projectsRef.current.length <= 1) {
        notify('warning', 'Cannot delete last project', 'At least one workspace must remain active.');
        return;
      }
      await storageRef.current.deleteProject(projectId);
      const remaining = projectsRef.current.filter((p) => p.id !== projectId);
      projectsRef.current = remaining;
      setProjects(remaining);
      if (wsRef.current?.meta.id === projectId) {
        await switchProject(remaining[0].id);
      }
      notify('info', 'Project deleted');
    },
    [notify, switchProject]
  );

  const resetActiveProject = useCallback(async () => {
    const curr = wsRef.current;
    if (!curr) return;
    const bundle = await buildBlankProjectSeed({ ...curr.meta, template: 'blank' });
    if (dbRef.current) dbRef.current.close();
    dbRef.current = await createDatabase(bundle.sqliteBytes);
    await persistWorkspace(bundle.workspace, true);
    notify('success', 'Workspace cleared', 'All tables, rules, matches, and entities reset to blank slate.');
  }, [notify, persistWorkspace]);

  const clearAllAndStartFresh = useCallback(async () => {
    const storage = storageRef.current;
    const oldIds = projectsRef.current.map((p) => p.id);
    for (const id of oldIds) {
      await storage.deleteProject(id);
    }
    const ts = nowIso();
    const blankMeta: ProjectMeta = {
      id: makeId('proj'),
      name: 'My Goldiee Playground',
      code: 'PLAY',
      domain: 'Data Engineering Lab',
      description: 'Clean workspace ready for your CSV tables, quality rules, pipelines, master entities, and governance.',
      owner: 'Builder',
      template: 'blank',
      createdAt: ts,
      updatedAt: ts,
    };
    const bundle = await buildBlankProjectSeed(blankMeta);
    await storage.saveWorkspace(blankMeta.id, bundle.workspace);
    await storage.saveSqliteBytes(blankMeta.id, bundle.sqliteBytes);
    const nextProjects = [bundle.workspace.meta];
    projectsRef.current = nextProjects;
    setProjects(nextProjects);
    await storage.saveProjectIndex({ activeProjectId: blankMeta.id, projects: nextProjects });
    if (dbRef.current) dbRef.current.close();
    dbRef.current = await createDatabase(bundle.sqliteBytes);
    wsRef.current = bundle.workspace;
    setWorkspace(bundle.workspace);
    setDbVersion((v) => v + 1);
    notify('success', 'All projects wiped', 'Starting fresh in a clean blank playground.');
  }, [notify]);

  const buildJsonSnapshot = useCallback((): GoldieeSnapshotFile | null => {
    if (!wsRef.current || !dbRef.current) return null;
    const bytes = exportDatabaseBytes(dbRef.current);
    return {
      format: 'goldiee-snapshot',
      schemaVersion: 1,
      exportedAt: nowIso(),
      workspace: wsRef.current,
      sqliteBase64: bytesToBase64(bytes),
    };
  }, []);

  const importJsonSnapshot = useCallback(
    async (snapshot: GoldieeSnapshotFile) => {
      if (snapshot.format !== 'goldiee-snapshot' || !snapshot.workspace || !snapshot.sqliteBase64) {
        throw new Error('Invalid Goldiee snapshot file format.');
      }
      const bytes = base64ToBytes(snapshot.sqliteBase64);
      const db = await createDatabase(bytes);
      if (dbRef.current) dbRef.current.close();
      dbRef.current = db;
      await persistWorkspace(snapshot.workspace, true);
      notify('success', `Imported snapshot "${snapshot.workspace.meta.name}"`, `${Object.keys(snapshot.workspace.tables).length} tables restored.`);
    },
    [notify, persistWorkspace]
  );

  const exportSqliteBytes = useCallback(() => {
    return dbRef.current ? exportDatabaseBytes(dbRef.current) : null;
  }, []);

  const importSqliteFile = useCallback(
    async (bytes: Uint8Array) => {
      const curr = wsRef.current;
      if (!curr) return;
      const db = await createDatabase(bytes);
      if (dbRef.current) dbRef.current.close();
      dbRef.current = db;
      // Rebuild table metadata from imported SQLite
      const res = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__snap_%'");
      const tableNames = res.length ? res[0].values.map((r) => String(r[0])) : [];
      const nextTables: ProjectWorkspace['tables'] = {};
      for (const name of tableNames) {
        nextTables[name] = refreshTableMetaFromDb(db, name, nextTables);
      }
      const nextWs = applyCdgcSync(withAudit({ ...curr, tables: nextTables }, 'data', 'sqlite_imported', 'database', curr.meta.id, `Imported SQLite file (${tableNames.length} table(s)).`));
      await persistWorkspace(nextWs, true);
      notify('success', 'SQLite database imported', `${tableNames.length} table(s) discovered.`);
    },
    [notify, persistWorkspace]
  );

  // CSV-as-DB actions
  const uploadCsvTable = useCallback(
    (tableName: string, csvText: string, options?: { displayName?: string; sourceFileName?: string; description?: string; note?: string }) => {
      const curr = wsRef.current;
      const db = dbRef.current;
      if (!curr || !db) return;
      const { meta, errors } = importCsvAsTable(db, tableName, csvText, curr.tables, options);
      const nextTables = { ...curr.tables, [meta.name]: meta };
      const nextConnections = curr.cdi.connections.map((c) =>
        c.connectorType === 'CSV_SQLite' ? { ...c, tables: Array.from(new Set([...c.tables, meta.name])) } : c
      );
      const nextWs = applyCdgcSync(
        withAudit(
          { ...curr, tables: nextTables, cdi: { ...curr.cdi, connections: nextConnections } },
          'data',
          meta.currentVersion > 1 ? 'csv_reloaded' : 'csv_imported',
          'table',
          meta.name,
          `${meta.currentVersion > 1 ? `Reloaded v${meta.currentVersion}` : 'Imported'} table "${meta.name}" (${meta.rowCount} rows, ${meta.columns.length} cols).`
        )
      );
      void persistWorkspace(nextWs, true);
      notify(
        errors.length ? 'warning' : 'success',
        `Table "${meta.name}" ready (v${meta.currentVersion})`,
        `${meta.rowCount} rows loaded${errors.length ? ` · ${errors.length} parse warning(s)` : ''}`
      );
    },
    [notify, persistWorkspace]
  );

  const restoreTableVersion = useCallback(
    (tableName: string, version: number) => {
      const curr = wsRef.current;
      const db = dbRef.current;
      if (!curr || !db || !curr.tables[tableName]) return;
      const updated = restoreTableSnapshot(db, curr.tables[tableName], version);
      const nextWs = applyCdgcSync(
        withAudit(
          { ...curr, tables: { ...curr.tables, [tableName]: updated } },
          'data',
          'snapshot_restored',
          'table',
          tableName,
          `Restored table "${tableName}" to snapshot v${version} (now v${updated.currentVersion}).`
        )
      );
      void persistWorkspace(nextWs, true);
      notify('success', `Restored ${tableName}`, `Snapshot v${version} promoted to v${updated.currentVersion}`);
    },
    [notify, persistWorkspace]
  );

  const deleteTable = useCallback(
    (tableName: string) => {
      const curr = wsRef.current;
      const db = dbRef.current;
      if (!curr || !db || !curr.tables[tableName]) return;
      deleteTableAndSnapshots(db, curr.tables[tableName]);
      const nextTables = { ...curr.tables };
      delete nextTables[tableName];
      const nextWs = applyCdgcSync(
        withAudit({ ...curr, tables: nextTables }, 'data', 'table_deleted', 'table', tableName, `Deleted table "${tableName}" and its snapshots.`)
      );
      void persistWorkspace(nextWs, true);
      notify('info', `Deleted table "${tableName}"`);
    },
    [notify, persistWorkspace]
  );

  const executeSql = useCallback((sql: string): SqlQueryResult => {
    if (!dbRef.current) return { columns: [], rows: [], rowCount: 0, truncated: false, elapsedMs: 0, error: 'Database not ready.' };
    const res = runSqlQuery(dbRef.current, sql);
    const curr = wsRef.current;
    if (!res.error && curr && dbRef.current) {
      // Refresh DB version in case user ran DDL/DML
      if (/^\s*(CREATE|DROP|ALTER|INSERT|UPDATE|DELETE)/i.test(sql)) {
        const list = dbRef.current.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__snap_%'");
        const tNames = list.length ? list[0].values.map((r) => String(r[0])) : [];
        const nextTables: ProjectWorkspace['tables'] = { ...curr.tables };
        for (const tn of tNames) {
          if (!nextTables[tn]) nextTables[tn] = refreshTableMetaFromDb(dbRef.current, tn, nextTables);
        }
        void persistWorkspace(
          applyCdgcSync(
            withAudit({ ...curr, tables: nextTables }, 'data', 'sql_executed', 'sql', curr.meta.id, `Executed SQL statement (${res.rowCount} rows affected/returned).`)
          ),
          true
        );
      } else {
        void persistWorkspace(
          withAudit(curr, 'data', 'sql_executed', 'sql', curr.meta.id, `Ran SQL query returning ${res.rowCount} row(s) in ${res.elapsedMs}ms.`)
        );
      }
    }
    return res;
  }, [persistWorkspace]);

  const queryTable = useCallback(
    (tableName: string, filters: TableFilterCondition[] = [], sortCol?: string, sortDir: 'asc' | 'desc' = 'asc', limit = 200): SqlQueryResult => {
      if (!dbRef.current) return { columns: [], rows: [], rowCount: 0, truncated: false, elapsedMs: 0, error: 'Database not ready.' };
      return queryTableWithFilters(dbRef.current, tableName, filters, sortCol, sortDir, limit);
    },
    []
  );

  // MDM actions
  const upsertEntity = useCallback((entity: MdmEntity) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.mdm.entities.some((e) => e.id === entity.id);
    const nextEntities = exists
      ? curr.mdm.entities.map((e) => (e.id === entity.id ? entity : e))
      : [...curr.mdm.entities, entity];
    const nextWs = applyCdgcSync(
      withAudit(
        { ...curr, mdm: { ...curr.mdm, entities: nextEntities } },
        'mdm',
        exists ? 'entity_updated' : 'entity_created',
        'mdm_entity',
        entity.id,
        `${exists ? 'Updated' : 'Created'} MDM entity "${entity.name}" (${entity.attributes.length} attributes).`
      )
    );
    void persistWorkspace(nextWs);
    notify('success', `Entity "${entity.name}" saved`, 'Synced to CDGC catalog.');
  }, [notify, persistWorkspace]);

  const deleteEntity = useCallback((entityId: string) => {
    const curr = wsRef.current;
    if (!curr) return;
    const nextEntities = curr.mdm.entities.filter((e) => e.id !== entityId);
    const nextWs = applyCdgcSync(withAudit({ ...curr, mdm: { ...curr.mdm, entities: nextEntities } }, 'mdm', 'entity_deleted', 'mdm_entity', entityId, `Deleted entity ${entityId}.`));
    void persistWorkspace(nextWs);
    notify('info', 'Entity deleted');
  }, [notify, persistWorkspace]);

  const updatePageLayout = useCallback((entityId: string, layout: PageLayoutConfig) => {
    const curr = wsRef.current;
    if (!curr) return;
    const nextEntities = curr.mdm.entities.map((e) => (e.id === entityId ? { ...e, layout, updatedAt: nowIso() } : e));
    const nextWs = withAudit({ ...curr, mdm: { ...curr.mdm, entities: nextEntities } }, 'mdm', 'layout_updated', 'mdm_entity', entityId, `Updated page layout for ${entityId}.`);
    void persistWorkspace(nextWs);
    notify('success', 'Page layout saved', 'Live in Golden Record views.');
  }, [notify, persistWorkspace]);

  const upsertSourceSystem = useCallback((source: SourceSystem) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.mdm.sourceSystems.some((s) => s.id === source.id);
    const nextSources = exists
      ? curr.mdm.sourceSystems.map((s) => (s.id === source.id ? source : s))
      : [...curr.mdm.sourceSystems, source];
    const scoredXrefs = applyTrustSignals(curr.mdm.xrefs, curr.cdq.trustSignals, nextSources);
    const nextMdmBase = { ...curr.mdm, sourceSystems: nextSources, xrefs: scoredXrefs };
    const nextGolden = recalculateAllGoldenRecords(nextMdmBase);
    const nextWs = withAudit({ ...curr, mdm: { ...nextMdmBase, goldenRecords: nextGolden } }, 'mdm', 'source_updated', 'source_system', source.id, `Saved source system "${source.name}" (rank ${source.rank}, trust ${source.baseTrust}).`);
    void persistWorkspace(nextWs);
    notify('success', `Source "${source.code}" saved`, 'Trust and golden records recalculated.');
  }, [notify, persistWorkspace]);

  const deleteSourceSystem = useCallback((sourceId: string) => {
    const curr = wsRef.current;
    if (!curr) return;
    const nextSources = curr.mdm.sourceSystems.filter((s) => s.id !== sourceId);
    const nextWs = withAudit(
      { ...curr, mdm: { ...curr.mdm, sourceSystems: nextSources } },
      'mdm',
      'source_deleted',
      'source_system',
      sourceId,
      `Deleted source system ${sourceId}.`
    );
    void persistWorkspace(nextWs);
    notify('info', 'Source system removed');
  }, [notify, persistWorkspace]);

  const ingestCsvTableToMdm = useCallback((tableName: string, entityId: string, sourceSystemId: string, sourceKeyColumn: string): number => {
    const curr = wsRef.current;
    const db = dbRef.current;
    if (!curr || !db) return 0;
    const entity = curr.mdm.entities.find((e) => e.id === entityId);
    const source = curr.mdm.sourceSystems.find((s) => s.id === sourceSystemId);
    if (!entity || !source) {
      notify('error', 'Missing entity or source system');
      return 0;
    }
    const rows = getTableRows(db, tableName, 500);
    if (rows.length === 0) {
      notify('warning', `Table "${tableName}" has no rows to ingest`);
      return 0;
    }
    const ts = nowIso();
    const existingXrefs = new Set(curr.mdm.xrefs.map((x) => x.xrefId));
    const existingGoldenIds = new Set(curr.mdm.goldenRecords.map((g) => g.goldenId));
    let seq = 1001;
    const nextGoldenId = () => {
      while (existingGoldenIds.has(`${entity.surrogateKeyPrefix}-${seq}`)) seq++;
      const id = `${entity.surrogateKeyPrefix}-${seq}`;
      existingGoldenIds.add(id);
      return id;
    };

    const newXrefs: XrefRecord[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rawKey = row[sourceKeyColumn] ?? `${i + 1}`;
      const sourceKey = String(rawKey).trim() || `ROW-${i + 1}`;
      const xrefId = `XRF-${source.code}-${sourceKey}`;
      if (existingXrefs.has(xrefId)) continue;
      existingXrefs.add(xrefId);

      const attributes: Record<string, string | number | null> = {};
      for (const attr of entity.attributes) {
        if (attr.isSurrogateKey) continue;
        if (attr.name in row) {
          attributes[attr.name] = row[attr.name];
        } else {
          const matchCol = Object.keys(row).find((k) => k.toLowerCase() === attr.name.toLowerCase());
          if (matchCol) attributes[attr.name] = row[matchCol];
        }
      }
      // Keep any extra columns too for transparency
      for (const [k, v] of Object.entries(row)) {
        if (!(k in attributes)) attributes[k] = v;
      }

      newXrefs.push({
        xrefId,
        entityId: entity.id,
        sourceSystemId: source.id,
        sourceKey,
        sourceTable: tableName,
        attributes,
        lastUpdated: ts,
        baseTrust: source.baseTrust,
        cdqPenalty: 0,
        effectiveTrust: source.baseTrust,
        goldenId: nextGoldenId(),
        status: 'active',
        history: [
          {
            timestamp: ts,
            action: 'ingested',
            actor: 'MDM:CsvIngest',
            note: `Ingested from table "${tableName}" (${source.code})`,
          },
        ],
      });
    }

    if (newXrefs.length === 0) {
      notify('info', 'All rows from this source already exist in MDM');
      return 0;
    }

    const scoredXrefs = applyTrustSignals([...curr.mdm.xrefs, ...newXrefs], curr.cdq.trustSignals, curr.mdm.sourceSystems);
    const addedGoldens = newXrefs.map((nx) => {
      const scored = scoredXrefs.find((s) => s.xrefId === nx.xrefId) ?? nx;
      return resolveGoldenRecord(scored.goldenId, entity, [scored], curr.mdm.sourceSystems, curr.mdm.survivorshipRules);
    });
    const nextWs = applyCdgcSync(
      withAudit(
        {
          ...curr,
          mdm: {
            ...curr.mdm,
            xrefs: scoredXrefs,
            goldenRecords: [...curr.mdm.goldenRecords, ...addedGoldens],
          },
        },
        'mdm',
        'csv_ingested_to_mdm',
        'mdm_entity',
        entity.id,
        `Ingested ${newXrefs.length} record(s) from "${tableName}" (${source.code}) into ${entity.name}.`
      )
    );
    void persistWorkspace(nextWs);
    notify('success', `Loaded ${newXrefs.length} Golden Records`, `From "${tableName}" via ${source.code} → synced to CDGC.`);
    return newXrefs.length;
  }, [notify, persistWorkspace]);

  const reorderSourceSystems = useCallback((orderedIds: string[]) => {
    const curr = wsRef.current;
    if (!curr) return;
    const byId = new Map(curr.mdm.sourceSystems.map((s) => [s.id, s]));
    const nextSources = orderedIds.map((id, idx) => ({ ...byId.get(id)!, rank: idx + 1 }));
    const nextMdmBase = { ...curr.mdm, sourceSystems: nextSources };
    const nextGolden = recalculateAllGoldenRecords(nextMdmBase);
    const nextWs = withAudit({ ...curr, mdm: { ...nextMdmBase, goldenRecords: nextGolden } }, 'mdm', 'source_reranked', 'source_system', curr.meta.id, 'Updated source system rankings and recomputed survivorship.');
    void persistWorkspace(nextWs);
  }, [persistWorkspace]);

  const upsertSurvivorshipRule = useCallback((rule: SurvivorshipRule) => {
    const curr = wsRef.current;
    if (!curr) return;
    const idx = curr.mdm.survivorshipRules.findIndex((r) => r.entityId === rule.entityId && r.attributeName === rule.attributeName);
    const nextRules = idx >= 0
      ? curr.mdm.survivorshipRules.map((r, i) => (i === idx ? rule : r))
      : [...curr.mdm.survivorshipRules, rule];
    const nextMdmBase = { ...curr.mdm, survivorshipRules: nextRules };
    const nextGolden = recalculateAllGoldenRecords(nextMdmBase);
    const nextWs = applyCdgcSync(withAudit({ ...curr, mdm: { ...nextMdmBase, goldenRecords: nextGolden } }, 'mdm', 'survivorship_updated', 'mdm_attribute', `${rule.entityId}.${rule.attributeName}`, `Set survivorship for ${rule.attributeName} to "${rule.strategy}".`));
    void persistWorkspace(nextWs);
    notify('success', `Survivorship updated: ${rule.attributeName}`);
  }, [notify, persistWorkspace]);

  const updateTrustDowngradeBinding = useCallback((binding: TrustDowngradeBinding) => {
    const curr = wsRef.current;
    if (!curr) return;
    const nextBindings = curr.mdm.trustDowngradeBindings.map((b) => (b.id === binding.id ? binding : b));
    const nextWs = withAudit({ ...curr, mdm: { ...curr.mdm, trustDowngradeBindings: nextBindings } }, 'mdm', 'trust_policy_updated', 'trust_binding', binding.id, `Updated ${binding.cdqSeverity} penalty to ${binding.penaltyPoints} pts.`);
    void persistWorkspace(nextWs);
  }, [persistWorkspace]);

  const recalculateMdmTrustAndGolden = useCallback(() => {
    const curr = wsRef.current;
    if (!curr) return;
    const scoredXrefs = applyTrustSignals(curr.mdm.xrefs, curr.cdq.trustSignals, curr.mdm.sourceSystems);
    const nextMdmBase = { ...curr.mdm, xrefs: scoredXrefs };
    const nextGolden = recalculateAllGoldenRecords(nextMdmBase);
    const nextWs = applyCdgcSync(withAudit({ ...curr, mdm: { ...nextMdmBase, goldenRecords: nextGolden } }, 'mdm', 'survivorship_recalculated', 'mdm', curr.meta.id, `Recalculated ${nextGolden.length} golden record(s) with latest CDQ trust signals.`));
    void persistWorkspace(nextWs);
    notify('success', 'Golden records recalculated', `${nextGolden.length} records refreshed.`);
  }, [notify, persistWorkspace]);

  const upsertMatchRule = useCallback((rule: MatchRule) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.mdm.matchRules.some((r) => r.id === rule.id);
    const nextRules = exists ? curr.mdm.matchRules.map((r) => (r.id === rule.id ? rule : r)) : [...curr.mdm.matchRules, rule];
    const nextWs = withAudit({ ...curr, mdm: { ...curr.mdm, matchRules: nextRules } }, 'mdm', 'match_rule_saved', 'match_rule', rule.id, `Saved match rule "${rule.name}".`);
    void persistWorkspace(nextWs);
    notify('success', `Match rule "${rule.name}" saved`);
  }, [notify, persistWorkspace]);

  const runMatchJob = useCallback((ruleId: string): number => {
    const curr = wsRef.current;
    if (!curr) return 0;
    const rule = curr.mdm.matchRules.find((r) => r.id === ruleId);
    if (!rule) return 0;
    const fresh = findMatchCandidates(curr.mdm.goldenRecords, rule, curr.mdm.doNotMatchPairs, curr.mdm.matchCandidates);
    const others = curr.mdm.matchCandidates.filter((c) => c.matchRuleId !== ruleId || c.status !== 'pending');
    const nextWs = withAudit({ ...curr, mdm: { ...curr.mdm, matchCandidates: [...fresh, ...others] } }, 'mdm', 'match_job_run', 'match_rule', ruleId, `Match engine found ${fresh.length} candidate pair(s) for "${rule.name}".`);
    void persistWorkspace(nextWs);
    notify('info', `Match job complete`, `${fresh.length} candidate pair(s) detected.`);
    return fresh.length;
  }, [notify, persistWorkspace]);

  const mergePair = useCallback((candidateId: string | null, entityId: string, survivorGoldenId: string, victimGoldenId: string, score: number, reason: string) => {
    const curr = wsRef.current;
    if (!curr) return;
    const res = mergeGoldenRecords(curr.mdm, entityId, survivorGoldenId, victimGoldenId, {
      score,
      method: 'manual',
      actor: 'Steward',
      reason,
      candidateId: candidateId ?? undefined,
    });
    const nextWs = applyCdgcSync({ ...curr, mdm: res.mdm, auditLogs: [res.auditEntry, ...curr.auditLogs].slice(0, 200) });
    void persistWorkspace(nextWs);
    notify('success', `Merged into ${survivorGoldenId}`, `${victimGoldenId} consolidated with full audit snapshot.`);
  }, [notify, persistWorkspace]);

  const autoMergeAboveThreshold = useCallback((ruleId: string): number => {
    const curr = wsRef.current;
    if (!curr) return 0;
    let mdmState = curr.mdm;
    const pendingAuto = mdmState.matchCandidates.filter(
      (c) => c.matchRuleId === ruleId && c.status === 'pending' && c.recommendation === 'auto_merge'
    );
    let mergedCount = 0;
    const logs = [...curr.auditLogs];
    for (const c of pendingAuto) {
      const hasA = mdmState.goldenRecords.some((g) => g.goldenId === c.goldenIdA);
      const hasB = mdmState.goldenRecords.some((g) => g.goldenId === c.goldenIdB);
      if (!hasA || !hasB) continue;
      const out = mergeGoldenRecords(mdmState, c.entityId, c.goldenIdA, c.goldenIdB, {
        score: c.score,
        method: 'auto',
        actor: 'MDM:AutoMerge',
        reason: `Auto-merged above threshold (${c.score}%)`,
        candidateId: c.id,
      });
      mdmState = out.mdm;
      logs.unshift(out.auditEntry);
      mergedCount++;
    }
    const nextWs = applyCdgcSync({ ...curr, mdm: mdmState, auditLogs: logs.slice(0, 200) });
    void persistWorkspace(nextWs);
    notify('success', `Auto-merged ${mergedCount} pair(s)`);
    return mergedCount;
  }, [notify, persistWorkspace]);

  const rejectCandidate = useCallback((candidateId: string) => {
    const curr = wsRef.current;
    if (!curr) return;
    const cand = curr.mdm.matchCandidates.find((c) => c.id === candidateId);
    const nextCands = curr.mdm.matchCandidates.map((c) => (c.id === candidateId ? { ...c, status: 'rejected' as const } : c));
    const nextWs = withAudit({ ...curr, mdm: { ...curr.mdm, matchCandidates: nextCands } }, 'mdm', 'candidate_rejected', 'match_candidate', candidateId, `Rejected match candidate ${cand ? `${cand.goldenIdA} / ${cand.goldenIdB}` : candidateId}.`);
    void persistWorkspace(nextWs);
    notify('info', 'Candidate marked as Not a Match');
  }, [notify, persistWorkspace]);

  const executeUnmerge = useCallback((goldenId: string, mode: 'full' | 'selective', detachXrefIds: string[], options: { reason: string; addDoNotMatch: boolean }): string[] => {
    const curr = wsRef.current;
    if (!curr) return [];
    const res = engineExecuteUnmerge(curr.mdm, goldenId, mode, detachXrefIds, {
      reason: options.reason,
      actor: 'Steward',
      addDoNotMatch: options.addDoNotMatch,
    });
    const nextWs = applyCdgcSync({ ...curr, mdm: res.mdm, auditLogs: [res.auditEntry, ...curr.auditLogs].slice(0, 200) });
    void persistWorkspace(nextWs);
    notify('success', `Unmerge completed (${mode})`, `Created/updated: ${res.unmergeEvent.resultingGoldenIds.join(', ')}`);
    return res.unmergeEvent.resultingGoldenIds;
  }, [notify, persistWorkspace]);

  const rollbackUnmerge = useCallback((unmergeEventId: string) => {
    const curr = wsRef.current;
    if (!curr) return;
    const res = engineRollbackUnmerge(curr.mdm, unmergeEventId, 'Steward');
    const nextWs = applyCdgcSync({ ...curr, mdm: res.mdm, auditLogs: [res.auditEntry, ...curr.auditLogs].slice(0, 200) });
    void persistWorkspace(nextWs);
    notify('success', 'Unmerge rolled back', 'Cluster restored to exact pre-unmerge snapshot.');
  }, [notify, persistWorkspace]);

  const updateStewardshipTask = useCallback((taskId: string, status: StewardshipTask['status'], note?: string) => {
    const curr = wsRef.current;
    if (!curr) return;
    const ts = nowIso();
    const nextTasks = curr.mdm.stewardshipTasks.map((t) => (t.id === taskId ? { ...t, status, updatedAt: ts, resolutionNote: note ?? t.resolutionNote } : t));
    const nextWs = withAudit({ ...curr, mdm: { ...curr.mdm, stewardshipTasks: nextTasks } }, 'mdm', 'stewardship_updated', 'task', taskId, `Stewardship task moved to "${status}".`);
    void persistWorkspace(nextWs);
    notify('success', `Task marked ${status}`);
  }, [notify, persistWorkspace]);

  // CDQ actions
  const upsertCdqRule = useCallback((rule: CdqRule) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdq.rules.some((r) => r.id === rule.id);
    const nextRules = exists ? curr.cdq.rules.map((r) => (r.id === rule.id ? rule : r)) : [rule, ...curr.cdq.rules];
    const nextWs = withAudit({ ...curr, cdq: { ...curr.cdq, rules: nextRules } }, 'cdq', exists ? 'rule_updated' : 'rule_created', 'cdq_rule', rule.id, `${exists ? 'Updated' : 'Created'} CDQ rule "${rule.name}".`);
    void persistWorkspace(nextWs);
    notify('success', `Rule "${rule.name}" saved`);
  }, [notify, persistWorkspace]);

  const deleteCdqRule = useCallback((ruleId: string) => {
    const curr = wsRef.current;
    if (!curr) return;
    const nextRules = curr.cdq.rules.filter((r) => r.id !== ruleId);
    const nextRuleSets = curr.cdq.ruleSets.map((rs) => ({ ...rs, ruleIds: rs.ruleIds.filter((id) => id !== ruleId) }));
    const nextWs = withAudit({ ...curr, cdq: { ...curr.cdq, rules: nextRules, ruleSets: nextRuleSets } }, 'cdq', 'rule_deleted', 'cdq_rule', ruleId, `Deleted CDQ rule ${ruleId}.`);
    void persistWorkspace(nextWs);
    notify('info', 'CDQ rule deleted');
  }, [notify, persistWorkspace]);

  const runTableProfile = useCallback((tableName: string) => {
    const curr = wsRef.current;
    const db = dbRef.current;
    if (!curr || !db) return;
    const prof = profileTable(db, tableName);
    const nextWs = withAudit({ ...curr, cdq: { ...curr.cdq, profiles: { ...curr.cdq.profiles, [tableName]: prof } } }, 'cdq', 'table_profiled', 'table', tableName, `Profiled "${tableName}" (${prof.overallCompleteness}% complete, ${prof.anomalies.length} anomalous row(s)).`);
    void persistWorkspace(nextWs);
    notify('success', `Profiled ${tableName}`, `${prof.anomalies.length} suspicious row(s) flagged.`);
  }, [notify, persistWorkspace]);

  const upsertRuleSet = useCallback((ruleSet: CdqRuleSet) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdq.ruleSets.some((r) => r.id === ruleSet.id);
    const nextSets = exists ? curr.cdq.ruleSets.map((r) => (r.id === ruleSet.id ? ruleSet : r)) : [...curr.cdq.ruleSets, ruleSet];
    const nextWs = applyCdgcSync(withAudit({ ...curr, cdq: { ...curr.cdq, ruleSets: nextSets } }, 'cdq', 'ruleset_saved', 'cdq_ruleset', ruleSet.id, `Saved rule set "${ruleSet.name}".`));
    void persistWorkspace(nextWs);
    notify('success', `Rule set "${ruleSet.name}" saved`);
  }, [notify, persistWorkspace]);

  const executeRuleSet = useCallback((ruleSetId: string) => {
    const curr = wsRef.current;
    const db = dbRef.current;
    if (!curr || !db) return { score: 0, exceptionsCount: 0, signalsCount: 0 };
    const rs = curr.cdq.ruleSets.find((x) => x.id === ruleSetId);
    if (!rs) return { score: 0, exceptionsCount: 0, signalsCount: 0 };

    const out = runRuleSet(db, rs, curr.cdq.rules, curr.mdm.sourceSystems, curr.mdm.trustDowngradeBindings);
    const nextRuleSets = curr.cdq.ruleSets.map((x) => (x.id === ruleSetId ? out.updatedRuleSet : x));
    const keptExceptions = curr.cdq.exceptions.filter((e) => e.ruleSetId !== ruleSetId);
    const nextExceptions = [...out.exceptions, ...keptExceptions];
    const keptSignals = curr.cdq.trustSignals.filter((s) => s.ruleSetId !== ruleSetId);
    const nextSignals = [...out.trustSignals, ...keptSignals];

    // Push trust feed penalties directly into MDM and recalculate golden records!
    const scoredXrefs = applyTrustSignals(curr.mdm.xrefs, nextSignals, curr.mdm.sourceSystems);
    const nextMdmBase = { ...curr.mdm, xrefs: scoredXrefs };
    const nextGolden = recalculateAllGoldenRecords(nextMdmBase);

    const nextWs = applyCdgcSync(
      withAudit(
        {
          ...curr,
          mdm: { ...nextMdmBase, goldenRecords: nextGolden },
          cdq: { ...curr.cdq, rules: out.updatedRules, ruleSets: nextRuleSets, exceptions: nextExceptions, trustSignals: nextSignals },
        },
        'cdq',
        'ruleset_executed',
        'cdq_ruleset',
        ruleSetId,
        `Executed "${rs.name}": ${out.updatedRuleSet.overallScore}% score, ${out.exceptions.length} exception(s), ${out.trustSignals.length} trust signal(s) pushed to MDM & CDGC.`
      )
    );
    void persistWorkspace(nextWs);
    notify(
      out.exceptions.length > 0 ? 'warning' : 'success',
      `Suite "${rs.name}": ${out.updatedRuleSet.overallScore}%`,
      `${out.trustSignals.length} trust signal(s) pushed to MDM & CDGC scorecards refreshed.`
    );
    return { score: out.updatedRuleSet.overallScore ?? 100, exceptionsCount: out.exceptions.length, signalsCount: out.trustSignals.length };
  }, [notify, persistWorkspace]);

  const updateExceptionStatus = useCallback((exceptionId: string, status: QuarantineException['status']) => {
    const curr = wsRef.current;
    if (!curr) return;
    const nextExc = curr.cdq.exceptions.map((e) => (e.id === exceptionId ? { ...e, status } : e));
    const nextWs = withAudit({ ...curr, cdq: { ...curr.cdq, exceptions: nextExc } }, 'cdq', 'exception_updated', 'exception', exceptionId, `Marked exception ${exceptionId} as ${status}.`);
    void persistWorkspace(nextWs);
    notify('info', `Exception marked ${status}`);
  }, [notify, persistWorkspace]);

  const getDbRef = useCallback(() => dbRef.current, []);

  // CDI actions
  const upsertConnection = useCallback((conn: CdiConnection) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdi.connections.some((c) => c.id === conn.id);
    const next = exists ? curr.cdi.connections.map((c) => (c.id === conn.id ? conn : c)) : [...curr.cdi.connections, conn];
    void persistWorkspace(withAudit({ ...curr, cdi: { ...curr.cdi, connections: next } }, 'cdi', 'connection_saved', 'connection', conn.id, `Saved connection "${conn.name}".`));
    notify('success', `Connection "${conn.name}" saved`);
  }, [notify, persistWorkspace]);

  const upsertMapping = useCallback((mapping: CdiMapping) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdi.mappings.some((m) => m.id === mapping.id);
    const next = exists ? curr.cdi.mappings.map((m) => (m.id === mapping.id ? { ...mapping, updatedAt: nowIso() } : m)) : [...curr.cdi.mappings, { ...mapping, updatedAt: nowIso() }];
    void persistWorkspace(applyCdgcSync(withAudit({ ...curr, cdi: { ...curr.cdi, mappings: next } }, 'cdi', 'mapping_saved', 'mapping', mapping.id, `Saved CDI mapping "${mapping.name}".`)));
    notify('success', `Mapping "${mapping.name}" saved`);
  }, [notify, persistWorkspace]);

  const deleteMapping = useCallback((mappingId: string) => {
    const curr = wsRef.current;
    if (!curr) return;
    const next = curr.cdi.mappings.filter((m) => m.id !== mappingId);
    void persistWorkspace(applyCdgcSync(withAudit({ ...curr, cdi: { ...curr.cdi, mappings: next } }, 'cdi', 'mapping_deleted', 'mapping', mappingId, `Deleted mapping ${mappingId}.`)));
    notify('info', 'Mapping deleted');
  }, [notify, persistWorkspace]);

  const previewMapping = useCallback((mapping: CdiMapping, stopAtNodeId?: string): MappingExecutionOutput | null => {
    if (!dbRef.current || !wsRef.current) return null;
    return executeMapping(dbRef.current, mapping, wsRef.current, { previewOnly: true, stopAtNodeId });
  }, []);

  const runMapping = useCallback((mappingId: string): MappingExecutionOutput | null => {
    const curr = wsRef.current;
    const db = dbRef.current;
    if (!curr || !db) return null;
    const mapping = curr.cdi.mappings.find((m) => m.id === mappingId);
    if (!mapping) return null;
    const out = executeMapping(db, mapping, curr, { previewOnly: false });

    let nextTables = { ...curr.tables };
    if (out.targetTableWritten) {
      nextTables[out.targetTableWritten] = refreshTableMetaFromDb(db, out.targetTableWritten, nextTables, {
        isCuratedTarget: true,
        description: `Curated output populated by CDI mapping "${mapping.name}".`,
      });
    }

    // Merge staged XREFs into MDM if target was mdm_staging
    let nextMdm = curr.mdm;
    if (out.stagedXrefs.length > 0) {
      const entityMap = new Map(curr.mdm.entities.map((e) => [e.id, e]));
      const existingXrefIds = new Set(curr.mdm.xrefs.map((x) => x.xrefId));
      const newXrefs = out.stagedXrefs.filter((x) => !existingXrefIds.has(x.xrefId));
      const mergedXrefs = applyTrustSignals([...curr.mdm.xrefs, ...newXrefs], [...curr.cdq.trustSignals, ...out.cdqTrustSignals], curr.mdm.sourceSystems);
      const nextGoldens = [...curr.mdm.goldenRecords];
      for (const nx of newXrefs) {
        if (!nextGoldens.some((g) => g.goldenId === nx.goldenId)) {
          const ent = entityMap.get(nx.entityId);
          if (ent) {
            nextGoldens.push(resolveGoldenRecord(nx.goldenId, ent, [nx], curr.mdm.sourceSystems, curr.mdm.survivorshipRules));
          }
        }
      }
      nextMdm = { ...curr.mdm, xrefs: mergedXrefs, goldenRecords: nextGoldens };
    }

    const nextMappings = curr.cdi.mappings.map((m) =>
      m.id === mappingId ? { ...m, lastRunAt: out.run.finishedAt, lastRunStatus: out.run.status } : m
    );

    const nextWs = applyCdgcSync(
      withAudit(
        {
          ...curr,
          tables: nextTables,
          mdm: nextMdm,
          cdi: { ...curr.cdi, mappings: nextMappings, executionRuns: [out.run, ...curr.cdi.executionRuns].slice(0, 60) },
        },
        'cdi',
        'mapping_executed',
        'mapping',
        mappingId,
        `Executed "${mapping.name}": read ${out.run.rowsRead}, filtered ${out.run.rowsFiltered}, error ${out.run.rowsError}, loaded ${out.run.rowsLoaded}.`
      )
    );
    void persistWorkspace(nextWs, Boolean(out.targetTableWritten));
    notify(
      out.run.status === 'failed' ? 'error' : out.run.status === 'warning' ? 'warning' : 'success',
      `Mapping "${mapping.name}" ${out.run.status}`,
      `Loaded ${out.run.rowsLoaded} row(s)${out.targetTableWritten ? ` into ${out.targetTableWritten}` : ''}${out.stagedXrefs.length ? ` (${out.stagedXrefs.length} MDM XREFs staged)` : ''}.`
    );
    return out;
  }, [notify, persistWorkspace]);

  const upsertTaskflow = useCallback((tf: CdiTaskflow) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdi.taskflows.some((t) => t.id === tf.id);
    const next = exists ? curr.cdi.taskflows.map((t) => (t.id === tf.id ? tf : t)) : [...curr.cdi.taskflows, tf];
    void persistWorkspace(withAudit({ ...curr, cdi: { ...curr.cdi, taskflows: next } }, 'cdi', 'taskflow_saved', 'taskflow', tf.id, `Saved taskflow "${tf.name}".`));
    notify('success', `Taskflow "${tf.name}" saved`);
  }, [notify, persistWorkspace]);

  const runTaskflow = useCallback((taskflowId: string) => {
    const curr = wsRef.current;
    const db = dbRef.current;
    if (!curr || !db) return;
    const tf = curr.cdi.taskflows.find((t) => t.id === taskflowId);
    if (!tf) return;
    const { run, effects } = runTaskflowPlan(db, tf, curr);
    const nextTables = { ...curr.tables };
    for (const tn of effects.updatedTables) {
      nextTables[tn] = refreshTableMetaFromDb(db, tn, nextTables, { isCuratedTarget: true });
    }
    let nextMdm = curr.mdm;
    if (effects.ranMdmMatch) {
      const rule = curr.mdm.matchRules[0];
      if (rule) {
        const fresh = findMatchCandidates(nextMdm.goldenRecords, rule, nextMdm.doNotMatchPairs, nextMdm.matchCandidates);
        nextMdm = { ...nextMdm, matchCandidates: [...fresh, ...nextMdm.matchCandidates.filter((c) => c.status !== 'pending')] };
      }
    }
    const nextTaskflows = curr.cdi.taskflows.map((t) => (t.id === taskflowId ? { ...t, lastRunAt: run.finishedAt, lastRunStatus: run.status } : t));
    const nextWs = applyCdgcSync(
      withAudit(
        { ...curr, tables: nextTables, mdm: nextMdm, cdi: { ...curr.cdi, taskflows: nextTaskflows, executionRuns: [run, ...curr.cdi.executionRuns].slice(0, 60) } },
        'cdi',
        'taskflow_executed',
        'taskflow',
        taskflowId,
        `Taskflow "${tf.name}" completed (${run.status}): loaded ${run.rowsLoaded}, errors ${run.rowsError}.`
      )
    );
    void persistWorkspace(nextWs, effects.updatedTables.length > 0);
    notify(run.status === 'failed' ? 'error' : run.status === 'warning' ? 'warning' : 'success', `Taskflow "${tf.name}" ${run.status}`, `${run.stepLogs.length} log entries captured.`);
  }, [notify, persistWorkspace]);

  const upsertParameter = useCallback((param: MappingParameter) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdi.parameters.some((p) => p.id === param.id);
    const next = exists ? curr.cdi.parameters.map((p) => (p.id === param.id ? param : p)) : [...curr.cdi.parameters, param];
    void persistWorkspace(withAudit({ ...curr, cdi: { ...curr.cdi, parameters: next } }, 'cdi', 'parameter_saved', 'parameter', param.name, `Saved mapping parameter ${param.name}=${param.defaultValue}.`));
    notify('success', `Parameter ${param.name} saved`);
  }, [notify, persistWorkspace]);

  const deleteParameter = useCallback((paramId: string) => {
    const curr = wsRef.current;
    if (!curr) return;
    void persistWorkspace({ ...curr, cdi: { ...curr.cdi, parameters: curr.cdi.parameters.filter((p) => p.id !== paramId) } });
  }, [persistWorkspace]);

  const upsertSchedule = useCallback((schedule: PipelineSchedule) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdi.schedules.some((s) => s.id === schedule.id);
    const next = exists ? curr.cdi.schedules.map((s) => (s.id === schedule.id ? schedule : s)) : [...curr.cdi.schedules, schedule];
    void persistWorkspace({ ...curr, cdi: { ...curr.cdi, schedules: next } });
    notify('success', `Schedule "${schedule.name}" saved`);
  }, [notify, persistWorkspace]);

  // CDGC actions
  const updateCatalogAsset = useCallback((assetId: string, patch: Partial<CatalogAsset>) => {
    const curr = wsRef.current;
    if (!curr) return;
    const nextAssets = curr.cdgc.assets.map((a) => (a.id === assetId ? { ...a, ...patch, updatedAt: nowIso() } : a));
    void persistWorkspace(withAudit({ ...curr, cdgc: { ...curr.cdgc, assets: nextAssets } }, 'cdgc', 'asset_updated', 'catalog_asset', assetId, `Updated catalog metadata for ${assetId}.`));
    notify('success', 'Catalog asset updated');
  }, [notify, persistWorkspace]);

  const upsertDomain = useCallback((domain: GovernanceDomain) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdgc.domains.some((d) => d.id === domain.id);
    const next = exists ? curr.cdgc.domains.map((d) => (d.id === domain.id ? domain : d)) : [...curr.cdgc.domains, domain];
    void persistWorkspace({ ...curr, cdgc: { ...curr.cdgc, domains: next } });
    notify('success', `Domain "${domain.name}" saved`);
  }, [notify, persistWorkspace]);

  const upsertGlossaryTerm = useCallback((term: GlossaryTerm) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdgc.glossaryTerms.some((t) => t.id === term.id);
    const nextTerms = exists ? curr.cdgc.glossaryTerms.map((t) => (t.id === term.id ? term : t)) : [...curr.cdgc.glossaryTerms, term];
    // Reflect links onto catalog assets
    const nextAssets = curr.cdgc.assets.map((a) => {
      const shouldLink = term.linkedAssetIds.includes(a.id);
      const hasLink = a.glossaryTermIds.includes(term.id);
      if (shouldLink && !hasLink) return { ...a, glossaryTermIds: [...a.glossaryTermIds, term.id] };
      if (!shouldLink && hasLink) return { ...a, glossaryTermIds: a.glossaryTermIds.filter((id) => id !== term.id) };
      return a;
    });
    void persistWorkspace(withAudit({ ...curr, cdgc: { ...curr.cdgc, glossaryTerms: nextTerms, assets: nextAssets } }, 'cdgc', 'glossary_saved', 'glossary_term', term.id, `Saved glossary term "${term.name}".`));
    notify('success', `Term "${term.name}" saved`);
  }, [notify, persistWorkspace]);

  const upsertClassificationPolicy = useCallback((policy: ClassificationPolicy) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdgc.classificationPolicies.some((p) => p.id === policy.id);
    const next = exists ? curr.cdgc.classificationPolicies.map((p) => (p.id === policy.id ? policy : p)) : [...curr.cdgc.classificationPolicies, policy];
    void persistWorkspace({ ...curr, cdgc: { ...curr.cdgc, classificationPolicies: next } });
    notify('success', `Policy "${policy.code}" saved`);
  }, [notify, persistWorkspace]);

  const runAutoClassificationScan = useCallback((): number => {
    const curr = wsRef.current;
    if (!curr) return 0;
    const { assets, taggedCount } = runClassificationScan(curr.cdgc.assets, curr.cdgc.classificationPolicies);
    void persistWorkspace(withAudit({ ...curr, cdgc: { ...curr.cdgc, assets } }, 'cdgc', 'classification_scan', 'catalog', curr.meta.id, `Auto-classification scan tagged ${taggedCount} asset(s).`));
    notify('success', 'Classification scan complete', `${taggedCount} newly tagged asset(s).`);
    return taggedCount;
  }, [notify, persistWorkspace]);

  const upsertStakeholder = useCallback((stakeholder: Stakeholder) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdgc.stakeholders.some((s) => s.id === stakeholder.id);
    const next = exists ? curr.cdgc.stakeholders.map((s) => (s.id === stakeholder.id ? stakeholder : s)) : [...curr.cdgc.stakeholders, stakeholder];
    void persistWorkspace({ ...curr, cdgc: { ...curr.cdgc, stakeholders: next } });
    notify('success', `Stakeholder "${stakeholder.name}" saved`);
  }, [notify, persistWorkspace]);

  const upsertChangeRequest = useCallback((cr: GovernanceChangeRequest) => {
    const curr = wsRef.current;
    if (!curr) return;
    const exists = curr.cdgc.changeRequests.some((c) => c.id === cr.id);
    const next = exists ? curr.cdgc.changeRequests.map((c) => (c.id === cr.id ? cr : c)) : [cr, ...curr.cdgc.changeRequests];
    void persistWorkspace(withAudit({ ...curr, cdgc: { ...curr.cdgc, changeRequests: next } }, 'cdgc', 'change_request_saved', 'change_request', cr.id, `Saved governance change request "${cr.title}".`));
    notify('success', 'Change request submitted');
  }, [notify, persistWorkspace]);

  const transitionChangeRequest = useCallback((crId: string, status: GovernanceChangeRequest['status'], comment?: string, author = 'Priya Sharma') => {
    const curr = wsRef.current;
    if (!curr) return;
    const ts = nowIso();
    const next = curr.cdgc.changeRequests.map((c) => {
      if (c.id !== crId) return c;
      const comments = comment?.trim() ? [...c.comments, { author, text: comment.trim(), timestamp: ts }] : c.comments;
      return { ...c, status, comments, updatedAt: ts };
    });
    void persistWorkspace(withAudit({ ...curr, cdgc: { ...curr.cdgc, changeRequests: next } }, 'cdgc', 'change_request_transition', 'change_request', crId, `Governance request ${crId} transitioned to "${status}".`));
    notify('success', `Request marked ${status}`);
  }, [notify, persistWorkspace]);

  const triggerCatalogSync = useCallback(() => {
    const curr = wsRef.current;
    if (!curr) return;
    const synced = applyCdgcSync(withAudit(curr, 'cdgc', 'catalog_sync', 'project', curr.meta.id, 'Manually synchronized MDM, CSV, CDI, and CDQ metadata into CDGC.'));
    void persistWorkspace(synced);
    notify('success', 'Catalog & lineage synchronized', `${synced.cdgc.assets.length} total assets indexed.`);
  }, [notify, persistWorkspace]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ready,
      loadError,
      savingState,
      projects,
      workspace,
      dbVersion,
      toasts,
      launcherOpen,
      searchOpen,
      snapshotModalOpen,
      setLauncherOpen,
      setSearchOpen,
      setSnapshotModalOpen,
      notify,
      dismissToast,
      switchProject,
      createProject,
      deleteProject,
      resetActiveProject,
      clearAllAndStartFresh,
      buildJsonSnapshot,
      importJsonSnapshot,
      exportSqliteBytes,
      importSqliteFile,
      uploadCsvTable,
      restoreTableVersion,
      deleteTable,
      executeSql,
      queryTable,
      upsertEntity,
      deleteEntity,
      updatePageLayout,
      upsertSourceSystem,
      deleteSourceSystem,
      ingestCsvTableToMdm,
      reorderSourceSystems,
      upsertSurvivorshipRule,
      updateTrustDowngradeBinding,
      recalculateMdmTrustAndGolden,
      upsertMatchRule,
      runMatchJob,
      mergePair,
      autoMergeAboveThreshold,
      rejectCandidate,
      executeUnmerge,
      rollbackUnmerge,
      updateStewardshipTask,
      upsertCdqRule,
      deleteCdqRule,
      runTableProfile,
      upsertRuleSet,
      executeRuleSet,
      updateExceptionStatus,
      getDbRef,
      upsertConnection,
      upsertMapping,
      deleteMapping,
      previewMapping,
      runMapping,
      upsertTaskflow,
      runTaskflow,
      upsertParameter,
      deleteParameter,
      upsertSchedule,
      updateCatalogAsset,
      upsertDomain,
      upsertGlossaryTerm,
      upsertClassificationPolicy,
      runAutoClassificationScan,
      upsertStakeholder,
      upsertChangeRequest,
      transitionChangeRequest,
      triggerCatalogSync,
    }),
    [
      ready,
      loadError,
      savingState,
      projects,
      workspace,
      dbVersion,
      toasts,
      launcherOpen,
      searchOpen,
      snapshotModalOpen,
      notify,
      dismissToast,
      switchProject,
      createProject,
      deleteProject,
      resetActiveProject,
      clearAllAndStartFresh,
      buildJsonSnapshot,
      importJsonSnapshot,
      exportSqliteBytes,
      importSqliteFile,
      uploadCsvTable,
      restoreTableVersion,
      deleteTable,
      executeSql,
      queryTable,
      upsertEntity,
      deleteEntity,
      updatePageLayout,
      upsertSourceSystem,
      deleteSourceSystem,
      ingestCsvTableToMdm,
      reorderSourceSystems,
      upsertSurvivorshipRule,
      updateTrustDowngradeBinding,
      recalculateMdmTrustAndGolden,
      upsertMatchRule,
      runMatchJob,
      mergePair,
      autoMergeAboveThreshold,
      rejectCandidate,
      executeUnmerge,
      rollbackUnmerge,
      updateStewardshipTask,
      upsertCdqRule,
      deleteCdqRule,
      runTableProfile,
      upsertRuleSet,
      executeRuleSet,
      updateExceptionStatus,
      getDbRef,
      upsertConnection,
      upsertMapping,
      deleteMapping,
      previewMapping,
      runMapping,
      upsertTaskflow,
      runTaskflow,
      upsertParameter,
      deleteParameter,
      upsertSchedule,
      updateCatalogAsset,
      upsertDomain,
      upsertGlossaryTerm,
      upsertClassificationPolicy,
      runAutoClassificationScan,
      upsertStakeholder,
      upsertChangeRequest,
      transitionChangeRequest,
      triggerCatalogSync,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
