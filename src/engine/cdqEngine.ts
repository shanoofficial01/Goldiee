import type {
  AnomalousRow,
  CdqDimension,
  CdqRule,
  CdqRuleEvalResult,
  CdqRuleSet,
  CdqSeverity,
  ColumnProfile,
  QuarantineException,
  SourceSystem,
  TableProfile,
  TrustDowngradeBinding,
  TrustFeedSignal,
} from '../types/goldiee';
import {
  type Database,
  getTableColumns,
  getTableRows,
  isReadOnlyExpression,
  quoteIdent,
  runSqlQuery,
  tableExists,
} from './sqliteEngine';
import { makeId, nowIso } from './utils';

const PLACEHOLDER_TOKENS = new Set(['tbd', 'unknown', 'n/a', 'na', 'none', 'null', 'xxx', 'test', 'dummy', '-', '--']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function derivePattern(val: string): string {
  return val
    .replace(/[A-Z]/g, 'A')
    .replace(/[a-z]/g, 'a')
    .replace(/[0-9]/g, '9');
}

function isEmpty(v: string | number | null | undefined): boolean {
  return v === null || v === undefined || String(v).trim() === '';
}

export function evaluateCdqRule(db: Database, rule: CdqRule): CdqRuleEvalResult {
  const baseResult: CdqRuleEvalResult = {
    ruleId: rule.id,
    ruleName: rule.name,
    tableName: rule.tableName,
    columnName: rule.columnName,
    dimension: rule.dimension,
    severity: rule.severity,
    totalRows: 0,
    passCount: 0,
    failCount: 0,
    scorePct: 100,
    failingRows: [],
  };

  if (!tableExists(db, rule.tableName)) {
    return { ...baseResult, scorePct: 0, error: `Table "${rule.tableName}" does not exist.` };
  }

  const rows = getTableRows(db, rule.tableName, 5000);
  baseResult.totalRows = rows.length;
  if (rows.length === 0) return baseResult;

  // Prepare referential lookup set if needed
  let refValues: Set<string> | null = null;
  if (rule.ruleType === 'referential') {
    const refTable = rule.params.refTable;
    const refCol = rule.params.refColumn;
    if (!refTable || !refCol || !tableExists(db, refTable)) {
      return { ...baseResult, scorePct: 0, error: `Reference table "${refTable ?? ''}" not found.` };
    }
    const rRows = getTableRows(db, refTable, 10000);
    refValues = new Set(
      rRows
        .map((r) => (r[refCol] === null || r[refCol] === undefined ? '' : String(r[refCol]).trim().toUpperCase()))
        .filter((s) => s.length > 0)
    );
  }

  // Handle custom SQL expression safely
  if (rule.ruleType === 'custom_expr') {
    const expr = (rule.params.expression ?? '').trim();
    if (!expr) {
      return { ...baseResult, scorePct: 0, error: 'Custom expression is empty.' };
    }
    if (!isReadOnlyExpression(expr)) {
      return { ...baseResult, scorePct: 0, error: 'Custom expression contains disallowed SQL keywords.' };
    }
    const failQuery = `SELECT rowid AS __rowid__, * FROM ${quoteIdent(rule.tableName)} WHERE NOT (COALESCE((${expr}), 0))`;
    const qRes = runSqlQuery(db, failQuery, 1000);
    if (qRes.error) {
      return { ...baseResult, scorePct: 0, error: `SQL expression error: ${qRes.error}` };
    }
    const failingRows = qRes.rows.map((r) => {
      const idx = Number(r.__rowid__ ?? 1) - 1;
      const cleaned: Record<string, string | number | null> = {};
      for (const [k, v] of Object.entries(r)) {
        if (k !== '__rowid__') cleaned[k] = v;
      }
      return {
        rowIndex: idx,
        rowData: cleaned,
        actualValue: cleaned[rule.columnName] ?? null,
        reason: `Failed custom rule: ${expr}`,
      };
    });
    const failCount = qRes.rowCount;
    const passCount = Math.max(0, rows.length - failCount);
    const scorePct = Math.round((passCount / rows.length) * 1000) / 10;
    return { ...baseResult, passCount, failCount, scorePct, failingRows };
  }

  let regex: RegExp | null = null;
  if (rule.ruleType === 'regex') {
    try {
      regex = new RegExp(rule.params.pattern ?? '.*');
    } catch (err) {
      return { ...baseResult, scorePct: 0, error: `Invalid regex: ${err instanceof Error ? err.message : String(err)}` };
    }
  }

  const domainSet =
    rule.ruleType === 'domain'
      ? new Set((rule.params.allowedValues ?? []).map((v) => v.trim().toLowerCase()))
      : null;

  const failingRows: CdqRuleEvalResult['failingRows'] = [];
  let passCount = 0;

  rows.forEach((row, idx) => {
    const val = row[rule.columnName] ?? null;
    const strVal = val === null || val === undefined ? '' : String(val);
    const trimmed = strVal.trim();
    let passed = true;
    let reason = '';

    switch (rule.ruleType) {
      case 'not_null': {
        if (isEmpty(val) || PLACEHOLDER_TOKENS.has(trimmed.toLowerCase())) {
          passed = false;
          reason = isEmpty(val)
            ? `Null or blank value in ${rule.columnName}`
            : `Placeholder token "${trimmed}" detected in ${rule.columnName}`;
        }
        break;
      }
      case 'regex': {
        if (isEmpty(val)) {
          passed = false;
          reason = `Empty value fails format pattern ${rule.params.pattern}`;
        } else if (regex && !regex.test(trimmed)) {
          passed = false;
          reason = `Value "${trimmed}" does not match pattern ${rule.params.pattern}`;
        }
        break;
      }
      case 'range': {
        const n = Number(val);
        if (isEmpty(val) || !Number.isFinite(n)) {
          passed = false;
          reason = `Non-numeric or empty value "${strVal}" for range check`;
        } else {
          if (rule.params.min !== undefined && n < rule.params.min) {
            passed = false;
            reason = `Value ${n} is below minimum ${rule.params.min}`;
          } else if (rule.params.max !== undefined && n > rule.params.max) {
            passed = false;
            reason = `Value ${n} exceeds maximum ${rule.params.max}`;
          }
        }
        break;
      }
      case 'domain': {
        if (isEmpty(val)) {
          passed = false;
          reason = `Empty value not in allowed domain`;
        } else if (domainSet && !domainSet.has(trimmed.toLowerCase())) {
          passed = false;
          reason = `Value "${trimmed}" not in allowed set [${(rule.params.allowedValues ?? []).join(', ')}]`;
        }
        break;
      }
      case 'referential': {
        if (isEmpty(val)) {
          passed = false;
          reason = `Empty foreign key referencing ${rule.params.refTable}.${rule.params.refColumn}`;
        } else if (refValues && !refValues.has(trimmed.toUpperCase())) {
          passed = false;
          reason = `Orphan key "${trimmed}" not found in ${rule.params.refTable}.${rule.params.refColumn}`;
        }
        break;
      }
      default:
        break;
    }

    if (passed) {
      passCount++;
    } else {
      failingRows.push({
        rowIndex: idx,
        rowData: row,
        actualValue: val,
        reason,
      });
    }
  });

  const failCount = failingRows.length;
  const scorePct = Math.round((passCount / rows.length) * 1000) / 10;
  return {
    ...baseResult,
    passCount,
    failCount,
    scorePct,
    failingRows,
  };
}

export function profileTable(db: Database, tableName: string): TableProfile {
  const cols = getTableColumns(db, tableName);
  const rows = getTableRows(db, tableName, 5000);
  const totalRows = rows.length;
  const rowReasons = new Map<number, { reasons: string[]; severity: CdqSeverity }>();

  const addAnomaly = (rowIdx: number, reason: string, severity: CdqSeverity) => {
    const rank: Record<CdqSeverity, number> = { critical: 4, high: 3, medium: 2, low: 1 };
    const existing = rowReasons.get(rowIdx);
    if (!existing) {
      rowReasons.set(rowIdx, { reasons: [reason], severity });
    } else {
      existing.reasons.push(reason);
      if (rank[severity] > rank[existing.severity]) {
        existing.severity = severity;
      }
    }
  };

  const columnProfiles: ColumnProfile[] = cols.map((col) => {
    const name = col.name;
    let nullCount = 0;
    const freqMap = new Map<string, number>();
    const patMap = new Map<string, number>();
    const numericVals: { idx: number; val: number }[] = [];
    let anomalyCount = 0;

    rows.forEach((row, idx) => {
      const raw = row[name];
      if (isEmpty(raw)) {
        nullCount++;
        return;
      }
      const str = String(raw);
      const trimmed = str.trim();
      freqMap.set(trimmed, (freqMap.get(trimmed) ?? 0) + 1);
      const pat = derivePattern(trimmed);
      patMap.set(pat, (patMap.get(pat) ?? 0) + 1);

      if (PLACEHOLDER_TOKENS.has(trimmed.toLowerCase())) {
        anomalyCount++;
        addAnomaly(idx, `${name}: placeholder value "${trimmed}"`, 'high');
      }
      if (str !== trimmed) {
        anomalyCount++;
        addAnomaly(idx, `${name}: leading/trailing whitespace`, 'low');
      }
      if (name.toLowerCase().includes('email') && !EMAIL_RE.test(trimmed)) {
        anomalyCount++;
        addAnomaly(idx, `${name}: malformed email "${trimmed}"`, 'high');
      }
      const num = Number(trimmed);
      if (Number.isFinite(num) && (col.type.toUpperCase() === 'INTEGER' || col.type.toUpperCase() === 'REAL')) {
        numericVals.push({ idx, val: num });
      }
    });

    // Numeric IQR outlier detection
    let min: string | number | undefined;
    let max: string | number | undefined;
    let avg: number | undefined;

    if (numericVals.length >= 4) {
      const sorted = numericVals.map((x) => x.val).sort((a, b) => a - b);
      min = sorted[0];
      max = sorted[sorted.length - 1];
      avg = Math.round((sorted.reduce((a, b) => a + b, 0) / sorted.length) * 100) / 100;
      const q1 = sorted[Math.floor(sorted.length * 0.25)];
      const q3 = sorted[Math.floor(sorted.length * 0.75)];
      const iqr = q3 - q1;
      if (iqr > 0) {
        const hi = q3 + 2.5 * iqr;
        const lo = q1 - 2.5 * iqr;
        for (const nv of numericVals) {
          if (nv.val > hi || nv.val < lo) {
            anomalyCount++;
            addAnomaly(nv.idx, `${name}: numeric outlier (${nv.val.toLocaleString()} vs median range ${q1}–${q3})`, 'medium');
          }
        }
      }
    } else if (numericVals.length > 0) {
      const sorted = numericVals.map((x) => x.val).sort((a, b) => a - b);
      min = sorted[0];
      max = sorted[sorted.length - 1];
      avg = Math.round((sorted.reduce((a, b) => a + b, 0) / sorted.length) * 100) / 100;
    } else {
      const keys = Array.from(freqMap.keys()).sort();
      if (keys.length > 0) {
        min = keys[0];
        max = keys[keys.length - 1];
      }
    }

    const nonNull = totalRows - nullCount;
    const distinctCount = freqMap.size;
    const completenessPct = totalRows > 0 ? Math.round((nonNull / totalRows) * 1000) / 10 : 100;
    const uniquenessPct = nonNull > 0 ? Math.round((distinctCount / nonNull) * 1000) / 10 : 0;

    const topValues = Array.from(freqMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([value, count]) => ({
        value,
        count,
        pct: nonNull > 0 ? Math.round((count / nonNull) * 1000) / 10 : 0,
      }));

    const topPatterns = Array.from(patMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([pattern, count]) => ({
        pattern,
        count,
        pct: nonNull > 0 ? Math.round((count / nonNull) * 1000) / 10 : 0,
      }));

    return {
      columnName: name,
      sqlType: col.type || 'TEXT',
      totalRows,
      nullCount,
      completenessPct,
      distinctCount,
      uniquenessPct,
      min,
      max,
      avg,
      topValues,
      topPatterns,
      anomalyCount,
    };
  });

  const anomalies: AnomalousRow[] = Array.from(rowReasons.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([rowIndex, info]) => ({
      rowIndex,
      rowData: rows[rowIndex] ?? {},
      reasons: info.reasons,
      severity: info.severity,
    }));

  const overallCompleteness =
    columnProfiles.length > 0
      ? Math.round((columnProfiles.reduce((acc, c) => acc + c.completenessPct, 0) / columnProfiles.length) * 10) / 10
      : 100;
  const overallUniqueness =
    columnProfiles.length > 0
      ? Math.round((columnProfiles.reduce((acc, c) => acc + c.uniquenessPct, 0) / columnProfiles.length) * 10) / 10
      : 100;

  return {
    tableName,
    rowCount: totalRows,
    columnCount: cols.length,
    overallCompleteness,
    overallUniqueness,
    columns: columnProfiles,
    anomalies,
    profiledAt: nowIso(),
  };
}

export interface RuleSetRunOutput {
  updatedRuleSet: CdqRuleSet;
  updatedRules: CdqRule[];
  results: CdqRuleEvalResult[];
  exceptions: QuarantineException[];
  trustSignals: TrustFeedSignal[];
}

export function runRuleSet(
  db: Database,
  ruleSet: CdqRuleSet,
  allRules: CdqRule[],
  sourceSystems: SourceSystem[],
  downgradeBindings: TrustDowngradeBinding[]
): RuleSetRunOutput {
  const ts = nowIso();
  const bindingMap = new Map<CdqSeverity, number>();
  for (const b of downgradeBindings) {
    if (b.enabled) bindingMap.set(b.cdqSeverity, b.penaltyPoints);
  }

  const targetRules = allRules.filter((r) => ruleSet.ruleIds.includes(r.id) && r.enabled);
  const results: CdqRuleEvalResult[] = [];
  const exceptions: QuarantineException[] = [];
  const trustSignals: TrustFeedSignal[] = [];

  const dimBuckets: Record<CdqDimension, number[]> = {
    completeness: [],
    validity: [],
    consistency: [],
    uniqueness: [],
    accuracy: [],
  };

  const ruleUpdates = new Map<string, Partial<CdqRule>>();
  const sourceByTable = new Map<string, SourceSystem>();
  for (const s of sourceSystems) {
    if (s.sourceTable) sourceByTable.set(s.sourceTable, s);
  }

  const failingRowSet = new Set<string>();
  let maxTotalRows = 0;

  for (const rule of targetRules) {
    const res = evaluateCdqRule(db, rule);
    results.push(res);
    dimBuckets[rule.dimension].push(res.scorePct);
    if (res.totalRows > maxTotalRows) maxTotalRows = res.totalRows;

    ruleUpdates.set(rule.id, {
      lastScore: res.scorePct,
      lastPassCount: res.passCount,
      lastFailCount: res.failCount,
      lastRunAt: ts,
    });

    const sourceSysId = rule.sourceSystemId ?? sourceByTable.get(rule.tableName)?.id;
    const keyCol =
      rule.sourceKeyColumn ??
      Object.keys(res.failingRows[0]?.rowData ?? {}).find((k) => /source_id|vendor_id|supplier_id|cust_id|customer_id|sku/i.test(k));

    for (const fail of res.failingRows) {
      const sourceKey = keyCol ? String(fail.rowData[keyCol] ?? '') : undefined;
      failingRowSet.add(`${rule.tableName}:${fail.rowIndex}`);
      exceptions.push({
        id: makeId('exc'),
        ruleSetId: ruleSet.id,
        ruleId: rule.id,
        ruleName: rule.name,
        tableName: rule.tableName,
        columnName: rule.columnName,
        sourceSystemId: sourceSysId,
        sourceKey: sourceKey || undefined,
        severity: rule.severity,
        dimension: rule.dimension,
        actualValue: fail.actualValue === null || fail.actualValue === undefined ? null : String(fail.actualValue),
        reason: fail.reason,
        rowSnapshot: fail.rowData,
        status: 'open',
        detectedAt: ts,
      });

      const penalty = bindingMap.get(rule.severity) ?? 0;
      if (penalty > 0 && sourceKey) {
        trustSignals.push({
          id: makeId('sig'),
          ruleSetId: ruleSet.id,
          ruleId: rule.id,
          sourceSystemId: sourceSysId,
          sourceKey,
          tableName: rule.tableName,
          severity: rule.severity,
          penaltyPoints: penalty,
          reason: `${rule.name}: ${fail.reason}`,
          timestamp: ts,
        });
      }
    }
  }

  const avg = (arr: number[], fallback: number) =>
    arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : fallback;

  const dimensionScores: Record<CdqDimension, number> = {
    completeness: avg(dimBuckets.completeness, 100),
    validity: avg(dimBuckets.validity, 100),
    consistency: avg(dimBuckets.consistency, 100),
    uniqueness: avg(dimBuckets.uniqueness, 100),
    accuracy: avg(dimBuckets.accuracy, 100),
  };

  const overallScore =
    results.length > 0
      ? Math.round((results.reduce((a, r) => a + r.scorePct, 0) / results.length) * 10) / 10
      : 100;

  const updatedRuleSet: CdqRuleSet = {
    ...ruleSet,
    dimensionScores,
    overallScore,
    totalRows: maxTotalRows,
    failingRows: failingRowSet.size,
    lastRunAt: ts,
  };

  const updatedRules = allRules.map((r) => (ruleUpdates.has(r.id) ? { ...r, ...ruleUpdates.get(r.id) } : r));

  return {
    updatedRuleSet,
    updatedRules,
    results,
    exceptions,
    trustSignals,
  };
}
