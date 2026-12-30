// Goldiee Unified Domain Model Types

export type ModuleId = 'hub' | 'data' | 'mdm' | 'cdgc' | 'cdi' | 'cdq';

export interface ProjectMeta {
  id: string;
  name: string;
  code: string;
  description: string;
  domain: string;
  createdAt: string;
  updatedAt: string;
  owner: string;
  template: 'vendor_customer_360' | 'retail_product_hub' | 'blank';
}

// ---------- CSV-as-Database ----------

export type InferredColumnType = 'INTEGER' | 'REAL' | 'DATE' | 'BOOLEAN' | 'TEXT';

export interface ForeignKeyHint {
  table: string;
  column: string;
  matchRatio: number;
}

export interface ColumnSchema {
  name: string;
  sqlType: 'INTEGER' | 'REAL' | 'TEXT';
  inferredType: InferredColumnType;
  nullable: boolean;
  nullCount: number;
  distinctCount: number;
  uniqueRatio: number;
  isPrimaryKeyHint: boolean;
  foreignKeyHint?: ForeignKeyHint;
  sampleValues: string[];
}

export interface TableVersionSnapshot {
  version: number;
  snapshotTableName: string;
  rowCount: number;
  rowDelta: number;
  columns: ColumnSchema[];
  createdAt: string;
  note: string;
  sourceFileName?: string;
}

export interface CsvTableMeta {
  name: string;
  displayName: string;
  sourceFileName?: string;
  rowCount: number;
  columns: ColumnSchema[];
  currentVersion: number;
  versions: TableVersionSnapshot[];
  createdAt: string;
  updatedAt: string;
  description?: string;
  isCuratedTarget?: boolean;
  sourceSystemId?: string;
}

export interface SqlQueryResult {
  columns: string[];
  rows: Record<string, string | number | null>[];
  rowCount: number;
  truncated: boolean;
  elapsedMs: number;
  error?: string;
}

export interface TableFilterCondition {
  id: string;
  column: string;
  operator: '=' | '!=' | 'contains' | '>' | '<' | 'is_null' | 'not_null';
  value: string;
}

// ---------- MDM ----------

export type MdmAttributeType = 'string' | 'number' | 'date' | 'boolean' | 'email' | 'phone' | 'lookup';

export interface MdmAttribute {
  name: string;
  label: string;
  dataType: MdmAttributeType;
  required: boolean;
  isBusinessKey: boolean;
  isSurrogateKey: boolean;
  isCde: boolean;
  lookupTable?: string;
  lookupColumn?: string;
  description?: string;
}

export interface MdmRelationship {
  id: string;
  name: string;
  fromEntityId: string;
  toEntityId: string;
  cardinality: '1:1' | '1:N' | 'N:M';
  foreignKeyAttr: string;
  description?: string;
}

export interface PageLayoutSection {
  id: string;
  title: string;
  columns: 1 | 2;
  fields: string[];
  collapsedByDefault?: boolean;
}

export type RelatedPanelId = 'crosswalks' | 'quality_exceptions' | 'merge_history' | 'relationships';

export interface PageLayoutConfig {
  entityId: string;
  sections: PageLayoutSection[];
  relatedPanels: Record<RelatedPanelId, boolean>;
  showTrustBadges: boolean;
  showProvenance: boolean;
}

export interface MdmEntity {
  id: string;
  name: string;
  label: string;
  description: string;
  surrogateKeyPrefix: string;
  businessKeyAttribute: string;
  attributes: MdmAttribute[];
  relationships: MdmRelationship[];
  layout: PageLayoutConfig;
  domainId?: string;
  ownerId?: string;
  stewardId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SourceSystem {
  id: string;
  code: string;
  name: string;
  rank: number; // 1 = highest priority
  baseTrust: number; // 0-100
  color: string;
  connectorType: string;
  description?: string;
  sourceTable?: string;
}

export type SurvivorshipStrategy =
  | 'source_ranking'
  | 'highest_trust'
  | 'most_recent'
  | 'most_complete'
  | 'longest_value'
  | 'specific_source';

export interface SurvivorshipRule {
  id: string;
  entityId: string;
  attributeName: string;
  strategy: SurvivorshipStrategy;
  preferredSourceId?: string;
  description?: string;
}

export type CdqSeverity = 'critical' | 'high' | 'medium' | 'low';

export interface TrustDowngradeBinding {
  id: string;
  cdqSeverity: CdqSeverity;
  penaltyPoints: number;
  enabled: boolean;
  description: string;
}

export interface XrefHistoryEntry {
  timestamp: string;
  action: 'ingested' | 'updated' | 'merged' | 'unmerged' | 'detached' | 'trust_downgraded' | 'restored';
  fromGoldenId?: string;
  toGoldenId?: string;
  actor: string;
  note: string;
}

export interface XrefRecord {
  xrefId: string;
  entityId: string;
  sourceSystemId: string;
  sourceKey: string;
  sourceTable: string;
  attributes: Record<string, string | number | null>;
  lastUpdated: string;
  baseTrust: number;
  cdqPenalty: number;
  effectiveTrust: number;
  goldenId: string;
  status: 'active' | 'quarantined' | 'detached';
  history: XrefHistoryEntry[];
}

export interface ProvenanceCandidate {
  xrefId: string;
  sourceSystemId: string;
  sourceCode: string;
  sourceKey: string;
  value: string | number | null;
  effectiveTrust: number;
  lastUpdated: string;
  won: boolean;
}

export interface FieldProvenance {
  attributeName: string;
  winningXrefId: string;
  winningSourceId: string;
  winningSourceCode: string;
  winningValue: string | number | null;
  effectiveTrust: number;
  strategyUsed: SurvivorshipStrategy;
  candidates: ProvenanceCandidate[];
}

export type GoldenRecordStatus = 'active' | 'review_flagged' | 'false_merge_alert' | 'unmerged';

export interface GoldenRecord {
  goldenId: string;
  entityId: string;
  xrefIds: string[];
  resolvedAttributes: Record<string, string | number | null>;
  fieldProvenance: Record<string, FieldProvenance>;
  overallTrust: number;
  status: GoldenRecordStatus;
  version: number;
  updatedAt: string;
  flagReason?: string;
}

export type MatchMethod = 'exact' | 'jaro_winkler' | 'levenshtein' | 'token_jaccard' | 'digits_only';

export interface MatchFieldWeight {
  attribute: string;
  method: MatchMethod;
  weight: number;
}

export interface MatchRule {
  id: string;
  entityId: string;
  name: string;
  description: string;
  enabled: boolean;
  autoMergeThreshold: number; // 0-100
  reviewThreshold: number; // 0-100
  fieldWeights: MatchFieldWeight[];
}

export interface MatchFieldScore {
  attribute: string;
  method: MatchMethod;
  weight: number;
  valueA: string;
  valueB: string;
  similarity: number; // 0-1
  weightedScore: number;
}

export interface MatchCandidate {
  id: string;
  entityId: string;
  matchRuleId: string;
  goldenIdA: string;
  goldenIdB: string;
  score: number; // 0-100
  recommendation: 'auto_merge' | 'manual_review';
  fieldScores: MatchFieldScore[];
  status: 'pending' | 'merged' | 'rejected';
  detectedAt: string;
}

export interface ClusterSnapshot {
  goldenRecords: GoldenRecord[];
  xrefs: XrefRecord[];
}

export interface MergeEvent {
  id: string;
  entityId: string;
  survivorGoldenId: string;
  victimGoldenId: string;
  mergedXrefIds: string[];
  score: number;
  method: 'auto' | 'manual' | 'seed';
  actor: string;
  reason: string;
  timestamp: string;
  preMergeSnapshot: ClusterSnapshot;
  isSuspectedFalseMerge?: boolean;
}

export interface UnmergeEvent {
  id: string;
  entityId: string;
  originalGoldenId: string;
  mode: 'full' | 'selective';
  detachedXrefIds: string[];
  resultingGoldenIds: string[];
  addedDoNotMatchPairIds: string[];
  actor: string;
  reason: string;
  timestamp: string;
  preUnmergeSnapshot: ClusterSnapshot;
  rolledBack?: boolean;
  rolledBackAt?: string;
}

export interface DoNotMatchPair {
  id: string;
  entityId: string;
  xrefIdA: string;
  xrefIdB: string;
  reason: string;
  createdBy: string;
  createdAt: string;
}

export interface FieldDiffEntry {
  attributeName: string;
  beforeValue: string | number | null;
  afterValue: string | number | null;
  changed: boolean;
  beforeSource?: string;
  afterSource?: string;
}

export interface UnmergePreview {
  originalGoldenRecord: GoldenRecord;
  resultingRecords: GoldenRecord[];
  remainingRecordDiffs: FieldDiffEntry[];
  detachedXrefs: XrefRecord[];
  trustDelta: number;
}

export interface StewardshipTask {
  id: string;
  type: 'false_merge_alert' | 'match_review' | 'trust_downgrade' | 'data_exception';
  title: string;
  description: string;
  entityId: string;
  goldenId?: string;
  candidateId?: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: 'open' | 'in_review' | 'approved' | 'rejected' | 'resolved';
  assignee: string;
  createdAt: string;
  updatedAt: string;
  resolutionNote?: string;
}

export interface AuditLogEntry {
  id: string;
  module: ModuleId;
  action: string;
  actor: string;
  targetType: string;
  targetId: string;
  summary: string;
  timestamp: string;
}

// ---------- CDGC ----------

export type CatalogAssetType =
  | 'csv_table'
  | 'column'
  | 'mdm_entity'
  | 'mdm_attribute'
  | 'cdi_mapping'
  | 'cdq_ruleset'
  | 'target_table';

export interface CatalogAsset {
  id: string;
  type: CatalogAssetType;
  name: string;
  qualifiedName: string;
  domainId?: string;
  description: string;
  parentId?: string;
  isCde: boolean;
  cdeImpact?: string;
  classifications: string[];
  glossaryTermIds: string[];
  ownerId?: string;
  stewardId?: string;
  qualityScore?: number;
  rowCount?: number;
  metadata: Record<string, string | number | boolean | null>;
  updatedAt: string;
}

export interface GovernanceDomain {
  id: string;
  name: string;
  code: string;
  description: string;
  ownerId?: string;
  color: string;
}

export interface GlossaryTerm {
  id: string;
  name: string;
  domainId: string;
  definition: string;
  synonyms: string[];
  status: 'approved' | 'draft' | 'deprecated';
  stewardId?: string;
  linkedAssetIds: string[];
  updatedAt: string;
}

export interface ClassificationPolicy {
  id: string;
  name: string;
  code: string;
  description: string;
  sensitivity: 'restricted' | 'confidential' | 'internal' | 'public';
  columnPattern: string; // regex matching column/attribute name
  valuePattern?: string; // optional regex matching sample value
  color: string;
  enabled: boolean;
}

export interface LineageNode {
  id: string;
  type: 'source_table' | 'cdi_mapping' | 'cdq_ruleset' | 'mdm_entity' | 'target_table';
  label: string;
  subtitle: string;
  stage: 0 | 1 | 2 | 3 | 4;
  assetId?: string;
  qualityScore?: number;
  rowCount?: number;
  columns: string[];
}

export interface LineageEdge {
  id: string;
  sourceId: string;
  targetId: string;
  label?: string;
}

export interface ColumnLineageMapping {
  id: string;
  sourceNodeId: string;
  sourceColumn: string;
  targetNodeId: string;
  targetColumn: string;
  transformNote?: string;
}

export interface LineageGraph {
  nodes: LineageNode[];
  edges: LineageEdge[];
  columnMappings: ColumnLineageMapping[];
}

export type CdqDimension = 'completeness' | 'validity' | 'consistency' | 'uniqueness' | 'accuracy';

export interface QualityScorecard {
  assetId: string;
  assetName: string;
  assetType: CatalogAssetType;
  overallScore: number;
  dimensions: Record<CdqDimension, number>;
  failingRows: number;
  totalRows: number;
  lastEvaluatedAt: string;
}

export interface Stakeholder {
  id: string;
  name: string;
  email: string;
  role: 'Data Owner' | 'Business Steward' | 'Technical Steward' | 'Governance Lead';
  department: string;
}

export interface GovernanceChangeRequest {
  id: string;
  title: string;
  type: 'cde_promotion' | 'glossary_approval' | 'classification_exception' | 'lineage_review' | 'false_merge_remediation';
  description: string;
  targetAssetId?: string;
  requestedBy: string;
  reviewerId?: string;
  status: 'draft' | 'in_review' | 'approved' | 'rejected';
  comments: { author: string; text: string; timestamp: string }[];
  createdAt: string;
  updatedAt: string;
}

// ---------- CDI ----------

export interface CdiConnection {
  id: string;
  name: string;
  connectorType: 'CSV_SQLite' | 'SAP_ERP' | 'Ariba_Network' | 'Salesforce_CRM' | 'MDM_Ingress' | 'Curated_Warehouse';
  hostLabel: string;
  databaseName: string;
  tables: string[];
  status: 'connected' | 'warning';
  lastTestedAt: string;
  description?: string;
}

export type MappingNodeType =
  | 'source'
  | 'expression'
  | 'filter'
  | 'lookup'
  | 'joiner'
  | 'router'
  | 'cdq_check'
  | 'target';

export interface MappingNode {
  id: string;
  type: MappingNodeType;
  label: string;
  x: number;
  y: number;
  config: {
    // source / target
    tableName?: string;
    connectionId?: string;
    targetMode?: 'sqlite_table' | 'mdm_staging';
    targetEntityId?: string;
    sourceSystemId?: string;
    sourceKeyColumn?: string;
    // expression
    expressions?: { outputColumn: string; expression: string }[];
    // filter
    filterCondition?: string;
    // lookup
    lookupTable?: string;
    lookupSourceKey?: string;
    lookupTargetKey?: string;
    lookupReturnColumns?: string[];
    // joiner
    joinTable?: string;
    joinLeftKey?: string;
    joinRightKey?: string;
    joinType?: 'inner' | 'left';
    // router
    routerGroups?: { name: string; condition: string }[];
    routerActiveGroup?: string;
    // cdq_check
    ruleSetId?: string;
    rejectInvalidRows?: boolean;
  };
}

export interface MappingEdge {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  label?: string;
}

export interface CdiMapping {
  id: string;
  name: string;
  description: string;
  nodes: MappingNode[];
  edges: MappingEdge[];
  lastRunAt?: string;
  lastRunStatus?: 'success' | 'warning' | 'failed';
  updatedAt: string;
}

export interface TaskflowStep {
  id: string;
  label: string;
  type: 'mapping' | 'cdq_ruleset' | 'mdm_match' | 'cdgc_sync';
  refId: string;
}

export interface CdiTaskflow {
  id: string;
  name: string;
  description: string;
  steps: TaskflowStep[];
  lastRunAt?: string;
  lastRunStatus?: 'success' | 'warning' | 'failed';
  updatedAt: string;
}

export interface ExecutionStepLog {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'success';
  stage: string;
  message: string;
  rowCount?: number;
}

export interface ExecutionRun {
  id: string;
  targetType: 'mapping' | 'taskflow';
  targetId: string;
  targetName: string;
  status: 'success' | 'warning' | 'failed';
  startedAt: string;
  finishedAt: string;
  rowsRead: number;
  rowsFiltered: number;
  rowsError: number;
  rowsLoaded: number;
  stepLogs: ExecutionStepLog[];
}

export interface MappingParameter {
  id: string;
  name: string; // e.g. $$MIN_TRUST_SCORE
  dataType: 'string' | 'number' | 'boolean';
  defaultValue: string;
  description: string;
}

export interface PipelineSchedule {
  id: string;
  name: string;
  taskflowId: string;
  cronExpression: string;
  enabled: boolean;
  lastTriggeredAt?: string;
  nextRunLabel: string;
}

// ---------- CDQ ----------

export type CdqRuleType = 'not_null' | 'regex' | 'range' | 'domain' | 'referential' | 'custom_expr';

export interface CdqRuleParams {
  pattern?: string; // regex
  min?: number;
  max?: number;
  allowedValues?: string[]; // domain
  refTable?: string; // referential
  refColumn?: string;
  expression?: string; // custom SQL WHERE predicate that valid rows satisfy
}

export interface CdqRule {
  id: string;
  name: string;
  description: string;
  tableName: string;
  columnName: string;
  ruleType: CdqRuleType;
  dimension: CdqDimension;
  severity: CdqSeverity;
  params: CdqRuleParams;
  enabled: boolean;
  sourceSystemId?: string;
  sourceKeyColumn?: string;
  lastScore?: number;
  lastPassCount?: number;
  lastFailCount?: number;
  lastRunAt?: string;
}

export interface CdqRuleEvalResult {
  ruleId: string;
  ruleName: string;
  tableName: string;
  columnName: string;
  dimension: CdqDimension;
  severity: CdqSeverity;
  totalRows: number;
  passCount: number;
  failCount: number;
  scorePct: number;
  failingRows: { rowIndex: number; rowData: Record<string, string | number | null>; actualValue: string | number | null; reason: string }[];
  error?: string;
}

export interface ValueFrequency {
  value: string;
  count: number;
  pct: number;
}

export interface PatternFrequency {
  pattern: string;
  count: number;
  pct: number;
}

export interface ColumnProfile {
  columnName: string;
  sqlType: string;
  totalRows: number;
  nullCount: number;
  completenessPct: number;
  distinctCount: number;
  uniquenessPct: number;
  min?: string | number;
  max?: string | number;
  avg?: number;
  topValues: ValueFrequency[];
  topPatterns: PatternFrequency[];
  anomalyCount: number;
}

export interface AnomalousRow {
  rowIndex: number;
  rowData: Record<string, string | number | null>;
  reasons: string[];
  severity: CdqSeverity;
}

export interface TableProfile {
  tableName: string;
  rowCount: number;
  columnCount: number;
  overallCompleteness: number;
  overallUniqueness: number;
  columns: ColumnProfile[];
  anomalies: AnomalousRow[];
  profiledAt: string;
}

export interface CdqRuleSet {
  id: string;
  name: string;
  description: string;
  tableName: string;
  ruleIds: string[];
  dimensionScores: Record<CdqDimension, number>;
  overallScore?: number;
  totalRows?: number;
  failingRows?: number;
  lastRunAt?: string;
}

export interface QuarantineException {
  id: string;
  ruleSetId: string;
  ruleId: string;
  ruleName: string;
  tableName: string;
  columnName: string;
  sourceSystemId?: string;
  sourceKey?: string;
  severity: CdqSeverity;
  dimension: CdqDimension;
  actualValue: string | null;
  reason: string;
  rowSnapshot: Record<string, string | number | null>;
  status: 'open' | 'remediated' | 'false_positive';
  detectedAt: string;
}

export interface TrustFeedSignal {
  id: string;
  ruleSetId: string;
  ruleId: string;
  sourceSystemId?: string;
  sourceKey?: string;
  tableName: string;
  severity: CdqSeverity;
  penaltyPoints: number;
  reason: string;
  timestamp: string;
}

// ---------- Workspace & Snapshot ----------

export interface ProjectWorkspace {
  meta: ProjectMeta;
  tables: Record<string, CsvTableMeta>;
  mdm: {
    entities: MdmEntity[];
    sourceSystems: SourceSystem[];
    survivorshipRules: SurvivorshipRule[];
    trustDowngradeBindings: TrustDowngradeBinding[];
    xrefs: XrefRecord[];
    goldenRecords: GoldenRecord[];
    matchRules: MatchRule[];
    matchCandidates: MatchCandidate[];
    mergeEvents: MergeEvent[];
    unmergeEvents: UnmergeEvent[];
    doNotMatchPairs: DoNotMatchPair[];
    stewardshipTasks: StewardshipTask[];
  };
  cdgc: {
    assets: CatalogAsset[];
    domains: GovernanceDomain[];
    glossaryTerms: GlossaryTerm[];
    classificationPolicies: ClassificationPolicy[];
    stakeholders: Stakeholder[];
    changeRequests: GovernanceChangeRequest[];
    scorecards: QualityScorecard[];
    lastSyncedAt?: string;
  };
  cdi: {
    connections: CdiConnection[];
    mappings: CdiMapping[];
    taskflows: CdiTaskflow[];
    executionRuns: ExecutionRun[];
    parameters: MappingParameter[];
    schedules: PipelineSchedule[];
  };
  cdq: {
    rules: CdqRule[];
    ruleSets: CdqRuleSet[];
    profiles: Record<string, TableProfile>;
    exceptions: QuarantineException[];
    trustSignals: TrustFeedSignal[];
  };
  auditLogs: AuditLogEntry[];
}

export interface GoldieeSnapshotFile {
  format: 'goldiee-snapshot';
  schemaVersion: 1;
  exportedAt: string;
  workspace: ProjectWorkspace;
  sqliteBase64: string;
}
