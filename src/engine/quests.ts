import type { ProjectWorkspace } from '../types/goldiee';

export interface PlaygroundQuest {
  id: string;
  step: number;
  title: string;
  description: string;
  module: 'DATA' | 'CDQ' | 'CDI' | 'MDM' | 'CDGC';
  route: string;
  color: string;
  done: boolean;
}

export function computePlaygroundQuests(workspace: ProjectWorkspace): PlaygroundQuest[] {
  const tableCount = Object.keys(workspace.tables).length;
  const ranSql = workspace.auditLogs.some((a) => a.action === 'sql_executed');
  const hasCdqRule = workspace.cdq.rules.length > 0;
  const hasProfileOrSuite =
    workspace.cdq.ruleSets.some((rs) => Boolean(rs.lastRunAt)) ||
    Object.keys(workspace.cdq.profiles).length > 0;
  const hasMappingRun =
    workspace.cdi.mappings.length > 0 && workspace.cdi.executionRuns.length > 0;
  const hasEntityAndGolden =
    workspace.mdm.entities.length > 0 && workspace.mdm.goldenRecords.length > 0;
  const hasMatchActivity =
    workspace.mdm.matchRules.length > 0 &&
    (workspace.mdm.mergeEvents.length > 0 ||
      workspace.mdm.matchCandidates.length > 0 ||
      workspace.mdm.unmergeEvents.length > 0);
  const hasGovernance =
    workspace.cdgc.glossaryTerms.length > 0 ||
    workspace.cdgc.domains.length > 0 ||
    workspace.cdgc.stakeholders.length > 0 ||
    workspace.cdgc.changeRequests.length > 0;

  return [
    {
      id: 'import_csv',
      step: 1,
      title: 'Import Your First CSV Table',
      description: 'Paste or upload a CSV to turn it into a queryable relational table with PK/FK hints.',
      module: 'DATA',
      route: '/data/tables',
      color: '#4c359b',
      done: tableCount > 0,
    },
    {
      id: 'run_sql',
      step: 2,
      title: 'Query Data with SQL',
      description: 'Run a SELECT query or join in the SQL Workbench to explore your imported data.',
      module: 'DATA',
      route: '/data/sql',
      color: '#4c359b',
      done: ranSql,
    },
    {
      id: 'cdq_rule',
      step: 3,
      title: 'Create & Test a CDQ Rule',
      description: 'Define a null, regex, range, domain, referential, or SQL expression quality rule.',
      module: 'CDQ',
      route: '/cdq/rules',
      color: '#c0267a',
      done: hasCdqRule,
    },
    {
      id: 'cdq_profile',
      step: 4,
      title: 'Profile a Table or Run a Suite',
      description: 'Detect outliers/placeholders or execute a Rule Set to publish trust signals.',
      module: 'CDQ',
      route: '/cdq/profiling',
      color: '#c0267a',
      done: hasProfileOrSuite,
    },
    {
      id: 'cdi_pipeline',
      step: 5,
      title: 'Build & Run a CDI Mapping',
      description: 'Design a visual Source → Transform → Target pipeline and execute it live.',
      module: 'CDI',
      route: '/cdi/mappings',
      color: '#8e4ec6',
      done: hasMappingRun,
    },
    {
      id: 'mdm_entity',
      step: 6,
      title: 'Model an MDM Entity & Load Records',
      description: 'Create a business entity, register a source system, and ingest CSV rows into MDM.',
      module: 'MDM',
      route: '/mdm/entities',
      color: '#6440a2',
      done: hasEntityAndGolden,
    },
    {
      id: 'mdm_match',
      step: 7,
      title: 'Match, Merge & Practice Unmerge',
      description: 'Create a weighted match rule, detect candidate duplicates, merge, and try recovery.',
      module: 'MDM',
      route: '/mdm/match-merge',
      color: '#6440a2',
      done: hasMatchActivity,
    },
    {
      id: 'cdgc_govern',
      step: 8,
      title: 'Govern & Trace Lineage in CDGC',
      description: 'Add a domain/glossary term, tag a CDE field, or trace column lineage end-to-end.',
      module: 'CDGC',
      route: '/cdgc/lineage',
      color: '#4d7c0f',
      done: hasGovernance,
    },
  ];
}
