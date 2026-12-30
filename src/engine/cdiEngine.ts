import type {
  CdiMapping,
  CdiTaskflow,
  ExecutionRun,
  ExecutionStepLog,
  MappingNode,
  MappingParameter,
  ProjectWorkspace,
  QuarantineException,
  TrustFeedSignal,
  XrefRecord,
} from '../types/goldiee';
import { runRuleSet } from './cdqEngine';
import { type Database, getTableRows, sanitizeSqlIdent, tableExists, writeRowsToTable } from './sqliteEngine';
import { makeId, nowIso } from './utils';

type Row = Record<string, string | number | null>;

export function interpolateParameters(expr: string, parameters: MappingParameter[]): string {
  let out = expr;
  for (const p of parameters) {
    if (!p.name) continue;
    const escaped = p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped, 'g');
    out = out.replace(re, p.defaultValue);
  }
  return out;
}

function splitArgs(argStr: string): string[] {
  const args: string[] = [];
  let current = '';
  let depth = 0;
  let inQuote: string | null = null;
  for (let i = 0; i < argStr.length; i++) {
    const ch = argStr[i];
    if ((ch === "'" || ch === '"') && argStr[i - 1] !== '\\') {
      if (inQuote === ch) inQuote = null;
      else if (!inQuote) inQuote = ch;
      current += ch;
    } else if (!inQuote && ch === '(') {
      depth++;
      current += ch;
    } else if (!inQuote && ch === ')') {
      depth--;
      current += ch;
    } else if (!inQuote && depth === 0 && ch === ',') {
      args.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) args.push(current.trim());
  return args;
}

// Safe expression evaluator without eval/new Function
export function evaluateExpression(rawExpr: string, row: Row, parameters: MappingParameter[] = []): string | number | null {
  const expr = interpolateParameters(rawExpr.trim(), parameters);
  if (!expr) return null;

  // Quoted string literal
  if ((expr.startsWith("'") && expr.endsWith("'")) || (expr.startsWith('"') && expr.endsWith('"'))) {
    return expr.slice(1, -1);
  }
  // Numeric literal
  if (/^-?\d+(?:\.\d+)?$/.test(expr)) {
    return Number(expr);
  }
  if (expr.toUpperCase() === 'NULL') return null;
  if (expr.toUpperCase() === 'TRUE') return 1;
  if (expr.toUpperCase() === 'FALSE') return 0;

  // Function call: NAME(args...)
  const fnMatch = /^([A-Za-z_][A-Za-z0-9_]*)\(([\s\S]*)\)$/.exec(expr);
  if (fnMatch) {
    const fnName = fnMatch[1].toUpperCase();
    const args = splitArgs(fnMatch[2]);
    const evalArgs = () => args.map((a) => evaluateExpression(a, row, parameters));
    switch (fnName) {
      case 'UPPER': {
        const [v] = evalArgs();
        return v === null ? null : String(v).toUpperCase();
      }
      case 'LOWER': {
        const [v] = evalArgs();
        return v === null ? null : String(v).toLowerCase();
      }
      case 'TRIM': {
        const [v] = evalArgs();
        return v === null ? null : String(v).trim();
      }
      case 'CONCAT': {
        return evalArgs()
          .map((v) => (v === null || v === undefined ? '' : String(v)))
          .join('');
      }
      case 'COALESCE': {
        for (const v of evalArgs()) {
          if (v !== null && v !== undefined && String(v).trim() !== '') return v;
        }
        return null;
      }
      case 'REPLACE': {
        const [str, from, to] = evalArgs();
        if (str === null) return null;
        return String(str).split(String(from ?? '')).join(String(to ?? ''));
      }
      case 'SUBSTR':
      case 'SUBSTRING': {
        const [str, start, len] = evalArgs();
        if (str === null) return null;
        const s = Math.max(0, Number(start ?? 0));
        const l = len === undefined || len === null ? undefined : Number(len);
        return l !== undefined ? String(str).slice(s, s + l) : String(str).slice(s);
      }
      case 'ROUND': {
        const [num, digits] = evalArgs();
        const n = Number(num);
        if (!Number.isFinite(n)) return null;
        const factor = Math.pow(10, Number(digits ?? 0));
        return Math.round(n * factor) / factor;
      }
      case 'LEN':
      case 'LENGTH': {
        const [v] = evalArgs();
        return v === null ? 0 : String(v).length;
      }
      case 'IF': {
        const cond = evaluateCondition(args[0] ?? '', row, parameters);
        return cond ? evaluateExpression(args[1] ?? 'NULL', row, parameters) : evaluateExpression(args[2] ?? 'NULL', row, parameters);
      }
      default:
        break;
    }
  }

  // Simple arithmetic (+, -, *, /) outside quotes
  const arithParts = expr.match(/^(.+?)\s*([*/+-])\s*(.+)$/);
  if (arithParts && !expr.includes('(')) {
    const left = Number(evaluateExpression(arithParts[1], row, parameters));
    const right = Number(evaluateExpression(arithParts[3], row, parameters));
    if (Number.isFinite(left) && Number.isFinite(right)) {
      switch (arithParts[2]) {
        case '+':
          return left + right;
        case '-':
          return left - right;
        case '*':
          return left * right;
        case '/':
          return right === 0 ? null : Math.round((left / right) * 1000) / 1000;
      }
    }
  }

  // Column reference
  if (expr in row) return row[expr];
  const lowerMatch = Object.keys(row).find((k) => k.toLowerCase() === expr.toLowerCase());
  if (lowerMatch) return row[lowerMatch];
  return expr;
}

export function evaluateCondition(rawCond: string, row: Row, parameters: MappingParameter[] = []): boolean {
  const cond = interpolateParameters(rawCond.trim(), parameters);
  if (!cond) return true;

  // Handle OR / AND at top level
  const orParts = splitByLogical(cond, 'OR');
  if (orParts.length > 1) return orParts.some((p) => evaluateCondition(p, row, parameters));

  const andParts = splitByLogical(cond, 'AND');
  if (andParts.length > 1) return andParts.every((p) => evaluateCondition(p, row, parameters));

  // Unwrap enclosing parens
  if (cond.startsWith('(') && cond.endsWith(')')) {
    return evaluateCondition(cond.slice(1, -1), row, parameters);
  }

  // IS NOT NULL / IS NULL
  const isNotNull = /^(.+?)\s+IS\s+NOT\s+NULL$/i.exec(cond);
  if (isNotNull) {
    const v = evaluateExpression(isNotNull[1], row, parameters);
    return v !== null && v !== undefined && String(v).trim() !== '';
  }
  const isNull = /^(.+?)\s+IS\s+NULL$/i.exec(cond);
  if (isNull) {
    const v = evaluateExpression(isNull[1], row, parameters);
    return v === null || v === undefined || String(v).trim() === '';
  }

  // IN ('A', 'B')
  const inMatch = /^(.+?)\s+IN\s*\((.+)\)$/i.exec(cond);
  if (inMatch) {
    const left = String(evaluateExpression(inMatch[1], row, parameters) ?? '').toLowerCase();
    const list = splitArgs(inMatch[2]).map((a) => String(evaluateExpression(a, row, parameters) ?? '').toLowerCase());
    return list.includes(left);
  }

  // CONTAINS / LIKE
  const containsMatch = /^(.+?)\s+(?:CONTAINS|LIKE)\s+(.+)$/i.exec(cond);
  if (containsMatch) {
    const left = String(evaluateExpression(containsMatch[1], row, parameters) ?? '').toLowerCase();
    const right = String(evaluateExpression(containsMatch[2], row, parameters) ?? '')
      .toLowerCase()
      .replace(/%/g, '');
    return left.includes(right);
  }

  // Comparisons
  const cmpMatch = /^(.+?)\s*(!=|<>|>=|<=|=|>|<)\s*(.+)$/.exec(cond);
  if (cmpMatch) {
    const leftVal = evaluateExpression(cmpMatch[1], row, parameters);
    const op = cmpMatch[2];
    const rightVal = evaluateExpression(cmpMatch[3], row, parameters);
    const lNum = Number(leftVal);
    const rNum = Number(rightVal);
    const bothNum =
      leftVal !== null && rightVal !== null && String(leftVal).trim() !== '' && String(rightVal).trim() !== '' && Number.isFinite(lNum) && Number.isFinite(rNum);
    switch (op) {
      case '=':
        return bothNum ? lNum === rNum : String(leftVal ?? '').toLowerCase() === String(rightVal ?? '').toLowerCase();
      case '!=':
      case '<>':
        return bothNum ? lNum !== rNum : String(leftVal ?? '').toLowerCase() !== String(rightVal ?? '').toLowerCase();
      case '>':
        return bothNum ? lNum > rNum : String(leftVal ?? '') > String(rightVal ?? '');
      case '<':
        return bothNum ? lNum < rNum : String(leftVal ?? '') < String(rightVal ?? '');
      case '>=':
        return bothNum ? lNum >= rNum : String(leftVal ?? '') >= String(rightVal ?? '');
      case '<=':
        return bothNum ? lNum <= rNum : String(leftVal ?? '') <= String(rightVal ?? '');
    }
  }

  return true;
}

function splitByLogical(input: string, kw: 'AND' | 'OR'): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inQuote: string | null = null;
  let lastIdx = 0;
  const target = ` ${kw} `;
  const upper = input.toUpperCase();

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if ((ch === "'" || ch === '"') && input[i - 1] !== '\\') {
      if (inQuote === ch) inQuote = null;
      else if (!inQuote) inQuote = ch;
    } else if (!inQuote && ch === '(') {
      depth++;
    } else if (!inQuote && ch === ')') {
      depth--;
    } else if (!inQuote && depth === 0 && upper.slice(i, i + target.length) === target) {
      parts.push(input.slice(lastIdx, i).trim());
      lastIdx = i + target.length;
      i += target.length - 1;
    }
  }
  parts.push(input.slice(lastIdx).trim());
  return parts;
}

export function topologicalSortNodes(mapping: CdiMapping): MappingNode[] {
  const nodeMap = new Map(mapping.nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  for (const n of mapping.nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of mapping.edges) {
    if (nodeMap.has(e.sourceNodeId) && nodeMap.has(e.targetNodeId)) {
      adj.get(e.sourceNodeId)!.push(e.targetNodeId);
      inDegree.set(e.targetNodeId, (inDegree.get(e.targetNodeId) ?? 0) + 1);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const ordered: MappingNode[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const node = nodeMap.get(curr);
    if (node) ordered.push(node);
    for (const next of adj.get(curr) ?? []) {
      const d = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, d);
      if (d === 0) queue.push(next);
    }
  }
  // Include any disconnected nodes in deterministic order
  for (const n of mapping.nodes) {
    if (!ordered.some((o) => o.id === n.id)) ordered.push(n);
  }
  return ordered;
}

export interface MappingExecutionOutput {
  run: ExecutionRun;
  nodeSnapshots: Record<string, { columns: string[]; rows: Row[]; totalRows: number }>;
  targetTableWritten?: string;
  stagedXrefs: XrefRecord[];
  cdqExceptions: QuarantineException[];
  cdqTrustSignals: TrustFeedSignal[];
}

export function executeMapping(
  db: Database,
  mapping: CdiMapping,
  workspace: ProjectWorkspace,
  options?: { previewOnly?: boolean; stopAtNodeId?: string }
): MappingExecutionOutput {
  const startedAt = nowIso();
  const previewOnly = options?.previewOnly ?? false;
  const logs: ExecutionStepLog[] = [];
  const nodeData = new Map<string, Row[]>();
  const nodeSnapshots: Record<string, { columns: string[]; rows: Row[]; totalRows: number }> = {};
  const stagedXrefs: XrefRecord[] = [];
  const cdqExceptions: QuarantineException[] = [];
  const cdqTrustSignals: TrustFeedSignal[] = [];

  let rowsRead = 0;
  let rowsFiltered = 0;
  let rowsError = 0;
  let rowsLoaded = 0;
  let targetTableWritten: string | undefined;
  let failed = false;

  const incomingMap = new Map<string, string[]>();
  for (const e of mapping.edges) {
    const list = incomingMap.get(e.targetNodeId) ?? [];
    list.push(e.sourceNodeId);
    incomingMap.set(e.targetNodeId, list);
  }

  const ordered = topologicalSortNodes(mapping);

  const pushLog = (level: ExecutionStepLog['level'], stage: string, message: string, rowCount?: number) => {
    logs.push({ timestamp: nowIso(), level, stage, message, rowCount });
  };

  for (const node of ordered) {
    const parents = incomingMap.get(node.id) ?? [];
    const inputRows: Row[] = parents.length > 0 ? (nodeData.get(parents[0]) ?? []).map((r) => ({ ...r })) : [];
    let outputRows: Row[] = inputRows;

    try {
      switch (node.type) {
        case 'source': {
          const tableName = node.config.tableName;
          if (!tableName || !tableExists(db, tableName)) {
            throw new Error(`Source table "${tableName ?? ''}" not found in workspace database.`);
          }
          outputRows = getTableRows(db, tableName, 5000);
          rowsRead += outputRows.length;
          pushLog('info', node.label, `Read ${outputRows.length} rows from "${tableName}".`, outputRows.length);
          break;
        }
        case 'expression': {
          const exprs = node.config.expressions ?? [];
          outputRows = inputRows.map((row) => {
            const next = { ...row };
            for (const ex of exprs) {
              if (!ex.outputColumn.trim()) continue;
              next[ex.outputColumn.trim()] = evaluateExpression(ex.expression, next, workspace.cdi.parameters);
            }
            return next;
          });
          pushLog(
            'info',
            node.label,
            `Applied ${exprs.length} expression rule(s) across ${outputRows.length} rows.`,
            outputRows.length
          );
          break;
        }
        case 'filter': {
          const cond = node.config.filterCondition ?? '';
          outputRows = inputRows.filter((row) => evaluateCondition(cond, row, workspace.cdi.parameters));
          const dropped = inputRows.length - outputRows.length;
          rowsFiltered += dropped;
          pushLog('info', node.label, `Filter "${cond || 'true'}": kept ${outputRows.length}, dropped ${dropped}.`, outputRows.length);
          break;
        }
        case 'lookup': {
          const { lookupTable, lookupSourceKey, lookupTargetKey, lookupReturnColumns } = node.config;
          if (!lookupTable || !tableExists(db, lookupTable) || !lookupSourceKey || !lookupTargetKey) {
            throw new Error(`Lookup configuration incomplete or table "${lookupTable ?? ''}" missing.`);
          }
          const refRows = getTableRows(db, lookupTable, 5000);
          const idx = new Map<string, Row>();
          for (const rr of refRows) {
            const key = String(rr[lookupTargetKey] ?? '').trim().toUpperCase();
            if (key) idx.set(key, rr);
          }
          const cols = lookupReturnColumns ?? [];
          let matched = 0;
          outputRows = inputRows.map((row) => {
            const k = String(row[lookupSourceKey] ?? '').trim().toUpperCase();
            const found = idx.get(k);
            if (found) matched++;
            const next = { ...row };
            for (const c of cols) {
              next[`lkp_${c}`] = found ? (found[c] ?? null) : null;
            }
            return next;
          });
          pushLog('info', node.label, `Lookup on "${lookupTable}": matched ${matched}/${outputRows.length} rows.`, outputRows.length);
          break;
        }
        case 'joiner': {
          const { joinTable, joinLeftKey, joinRightKey, joinType = 'left' } = node.config;
          if (!joinTable || !tableExists(db, joinTable) || !joinLeftKey || !joinRightKey) {
            throw new Error(`Joiner configuration incomplete or table "${joinTable ?? ''}" missing.`);
          }
          const rightRows = getTableRows(db, joinTable, 5000);
          const rightMap = new Map<string, Row>();
          for (const rr of rightRows) {
            const k = String(rr[joinRightKey] ?? '').trim().toUpperCase();
            if (k) rightMap.set(k, rr);
          }
          const joined: Row[] = [];
          for (const lr of inputRows) {
            const k = String(lr[joinLeftKey] ?? '').trim().toUpperCase();
            const rr = rightMap.get(k);
            if (rr) {
              const merged = { ...lr };
              for (const [rk, rv] of Object.entries(rr)) {
                merged[rk in merged ? `j_${rk}` : rk] = rv;
              }
              joined.push(merged);
            } else if (joinType === 'left') {
              joined.push({ ...lr });
            }
          }
          outputRows = joined;
          pushLog('info', node.label, `${joinType.toUpperCase()} JOIN "${joinTable}" produced ${outputRows.length} rows.`, outputRows.length);
          break;
        }
        case 'router': {
          const groups = node.config.routerGroups ?? [];
          const activeName = node.config.routerActiveGroup ?? groups[0]?.name;
          const active = groups.find((g) => g.name === activeName);
          if (active) {
            outputRows = inputRows.filter((row) => evaluateCondition(active.condition, row, workspace.cdi.parameters));
            const routedOut = inputRows.length - outputRows.length;
            rowsFiltered += routedOut;
            pushLog(
              'info',
              node.label,
              `Router branch "${active.name}": ${outputRows.length} routed forward, ${routedOut} split to secondary branch.`,
              outputRows.length
            );
          }
          break;
        }
        case 'cdq_check': {
          const ruleSet = workspace.cdq.ruleSets.find((rs) => rs.id === node.config.ruleSetId);
          if (!ruleSet) {
            pushLog('warn', node.label, 'No CDQ rule set attached; passing rows through unchanged.', inputRows.length);
          } else {
            const out = runRuleSet(db, ruleSet, workspace.cdq.rules, workspace.mdm.sourceSystems, workspace.mdm.trustDowngradeBindings);
            cdqExceptions.push(...out.exceptions);
            cdqTrustSignals.push(...out.trustSignals);
            const badCount = out.exceptions.length;
            if (node.config.rejectInvalidRows) {
              const badKeys = new Set(out.exceptions.map((e) => e.sourceKey).filter(Boolean));
              const badVals = new Set(out.exceptions.map((e) => (e.actualValue ?? '').toLowerCase()).filter(Boolean));
              outputRows = inputRows.filter((row) => {
                const rowVals = Object.values(row).map((v) => String(v ?? '').trim().toLowerCase());
                if (badKeys.size > 0 && rowVals.some((rv) => badKeys.has(rv.toUpperCase()))) return false;
                if (badKeys.size === 0 && badVals.size > 0 && rowVals.some((rv) => badVals.has(rv))) return false;
                return true;
              });
              const rejected = inputRows.length - outputRows.length;
              rowsError += rejected;
              pushLog(
                rejected > 0 ? 'warn' : 'success',
                node.label,
                `CDQ "${ruleSet.name}" score ${out.updatedRuleSet.overallScore}%: rejected ${rejected} row(s), ${badCount} rule exception(s).`,
                outputRows.length
              );
            } else {
              rowsError += out.updatedRuleSet.failingRows ?? 0;
              pushLog(
                badCount > 0 ? 'warn' : 'success',
                node.label,
                `CDQ "${ruleSet.name}" score ${out.updatedRuleSet.overallScore}%: flagged ${badCount} exception(s) (pass-through mode).`,
                outputRows.length
              );
            }
          }
          break;
        }
        case 'target': {
          if (previewOnly) {
            pushLog('info', node.label, `Preview mode: ${inputRows.length} rows ready to load.`, inputRows.length);
            outputRows = inputRows;
            break;
          }
          if (node.config.targetMode === 'mdm_staging' && node.config.targetEntityId) {
            const entity = workspace.mdm.entities.find((e) => e.id === node.config.targetEntityId);
            const sourceSys = workspace.mdm.sourceSystems.find((s) => s.id === node.config.sourceSystemId) ?? workspace.mdm.sourceSystems[0];
            const keyCol = node.config.sourceKeyColumn ?? Object.keys(inputRows[0] ?? {})[0] ?? 'id';
            if (entity && sourceSys) {
              for (const row of inputRows) {
                const sourceKey = String(row[keyCol] ?? makeId('k'));
                stagedXrefs.push({
                  xrefId: `XRF-${sourceSys.code}-${sourceKey}`,
                  entityId: entity.id,
                  sourceSystemId: sourceSys.id,
                  sourceKey,
                  sourceTable: mapping.name,
                  attributes: { ...row },
                  lastUpdated: nowIso(),
                  baseTrust: sourceSys.baseTrust,
                  cdqPenalty: 0,
                  effectiveTrust: sourceSys.baseTrust,
                  goldenId: `${entity.surrogateKeyPrefix}-${sourceKey}`,
                  status: 'active',
                  history: [
                    {
                      timestamp: nowIso(),
                      action: 'ingested',
                      actor: `CDI:${mapping.name}`,
                      note: `Staged via mapping "${mapping.name}"`,
                    },
                  ],
                });
              }
              rowsLoaded += inputRows.length;
              pushLog('success', node.label, `Staged ${inputRows.length} XREF record(s) into MDM entity "${entity.name}".`, inputRows.length);
            }
          } else {
            const tgtTable = sanitizeSqlIdent(node.config.tableName ?? `${mapping.name}_target`);
            const colsSet = new Set<string>();
            inputRows.forEach((r) => Object.keys(r).forEach((k) => colsSet.add(k)));
            const columns = Array.from(colsSet).map((c) => {
              const sampleNonNull = inputRows.map((r) => r[c]).find((v) => v !== null && v !== undefined && String(v) !== '');
              const sqlType: 'INTEGER' | 'REAL' | 'TEXT' =
                typeof sampleNonNull === 'number'
                  ? Number.isInteger(sampleNonNull)
                    ? 'INTEGER'
                    : 'REAL'
                  : 'TEXT';
              return { name: c, sqlType };
            });
            writeRowsToTable(db, tgtTable, columns, inputRows);
            targetTableWritten = tgtTable;
            rowsLoaded += inputRows.length;
            pushLog('success', node.label, `Loaded ${inputRows.length} rows into curated table "${tgtTable}".`, inputRows.length);
          }
          break;
        }
      }
    } catch (err) {
      failed = true;
      pushLog('error', node.label, err instanceof Error ? err.message : String(err));
      break;
    }

    nodeData.set(node.id, outputRows);
    const colKeys = outputRows.length > 0 ? Object.keys(outputRows[0]) : [];
    nodeSnapshots[node.id] = {
      columns: colKeys,
      rows: outputRows.slice(0, 50),
      totalRows: outputRows.length,
    };

    if (options?.stopAtNodeId && node.id === options.stopAtNodeId) {
      break;
    }
  }

  const run: ExecutionRun = {
    id: makeId('run'),
    targetType: 'mapping',
    targetId: mapping.id,
    targetName: mapping.name,
    status: failed ? 'failed' : rowsError > 0 ? 'warning' : 'success',
    startedAt,
    finishedAt: nowIso(),
    rowsRead,
    rowsFiltered,
    rowsError,
    rowsLoaded,
    stepLogs: logs,
  };

  return {
    run,
    nodeSnapshots,
    targetTableWritten,
    stagedXrefs,
    cdqExceptions,
    cdqTrustSignals,
  };
}

export interface TaskflowStepCallbackResults {
  updatedTables: string[];
  stagedXrefs: XrefRecord[];
  cdqRuleSetRuns: string[];
  ranMdmMatch: boolean;
  ranCdgcSync: boolean;
}

export function runTaskflowPlan(
  db: Database,
  taskflow: CdiTaskflow,
  workspace: ProjectWorkspace
): { run: ExecutionRun; effects: TaskflowStepCallbackResults } {
  const startedAt = nowIso();
  const logs: ExecutionStepLog[] = [];
  let rowsRead = 0;
  let rowsFiltered = 0;
  let rowsError = 0;
  let rowsLoaded = 0;
  let failed = false;

  const effects: TaskflowStepCallbackResults = {
    updatedTables: [],
    stagedXrefs: [],
    cdqRuleSetRuns: [],
    ranMdmMatch: false,
    ranCdgcSync: false,
  };

  for (const step of taskflow.steps) {
    if (step.type === 'mapping') {
      const m = workspace.cdi.mappings.find((x) => x.id === step.refId);
      if (!m) {
        logs.push({ timestamp: nowIso(), level: 'warn', stage: step.label, message: `Mapping ${step.refId} not found.` });
        continue;
      }
      const res = executeMapping(db, m, workspace);
      rowsRead += res.run.rowsRead;
      rowsFiltered += res.run.rowsFiltered;
      rowsError += res.run.rowsError;
      rowsLoaded += res.run.rowsLoaded;
      logs.push(...res.run.stepLogs);
      if (res.targetTableWritten) effects.updatedTables.push(res.targetTableWritten);
      if (res.stagedXrefs.length) effects.stagedXrefs.push(...res.stagedXrefs);
      if (res.run.status === 'failed') {
        failed = true;
        break;
      }
    } else if (step.type === 'cdq_ruleset') {
      const rs = workspace.cdq.ruleSets.find((x) => x.id === step.refId);
      if (!rs) {
        logs.push({ timestamp: nowIso(), level: 'warn', stage: step.label, message: `Rule set ${step.refId} not found.` });
        continue;
      }
      const out = runRuleSet(db, rs, workspace.cdq.rules, workspace.mdm.sourceSystems, workspace.mdm.trustDowngradeBindings);
      effects.cdqRuleSetRuns.push(rs.id);
      rowsError += out.exceptions.length;
      logs.push({
        timestamp: nowIso(),
        level: out.exceptions.length > 0 ? 'warn' : 'success',
        stage: step.label,
        message: `Executed CDQ Rule Set "${rs.name}": score ${out.updatedRuleSet.overallScore}%, ${out.exceptions.length} exceptions, ${out.trustSignals.length} trust signal(s).`,
        rowCount: out.updatedRuleSet.totalRows,
      });
    } else if (step.type === 'mdm_match') {
      effects.ranMdmMatch = true;
      logs.push({
        timestamp: nowIso(),
        level: 'success',
        stage: step.label,
        message: 'Triggered MDM Match & Merge evaluation and survivorship recalculation.',
      });
    } else if (step.type === 'cdgc_sync') {
      effects.ranCdgcSync = true;
      logs.push({
        timestamp: nowIso(),
        level: 'success',
        stage: step.label,
        message: 'Synchronized MDM entities, CDI mappings, and CDQ scorecards into CDGC Catalog & Lineage.',
      });
    }
  }

  return {
    run: {
      id: makeId('tfrun'),
      targetType: 'taskflow',
      targetId: taskflow.id,
      targetName: taskflow.name,
      status: failed ? 'failed' : rowsError > 0 ? 'warning' : 'success',
      startedAt,
      finishedAt: nowIso(),
      rowsRead,
      rowsFiltered,
      rowsError,
      rowsLoaded,
      stepLogs: logs,
    },
    effects,
  };
}
