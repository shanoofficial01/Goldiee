import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Database,
  Layers,
  Network,
  ShieldCheck,
  Sparkles,
  Table2,
  Workflow,
} from 'lucide-react';
import { useWorkspace } from '../state/WorkspaceContext';
import { computePlaygroundQuests } from '../engine/quests';
import { PRACTICE_CSV_SNIPPETS } from '../engine/practiceSnippets';
import { StatusBadge } from '../components/ui';

type GuideTab = 'quickstart' | 'data' | 'cdq' | 'cdi' | 'mdm' | 'cdgc' | 'recipes';

const GUIDE_TABS: { id: GuideTab; label: string; color: string }[] = [
  { id: 'quickstart', label: 'Quickstart', color: '#6440a2' },
  { id: 'data', label: 'CSV & SQL', color: '#4c359b' },
  { id: 'cdq', label: 'CDQ · Quality', color: '#c0267a' },
  { id: 'cdi', label: 'CDI · Pipelines', color: '#8e4ec6' },
  { id: 'mdm', label: 'MDM · Master Data', color: '#6440a2' },
  { id: 'cdgc', label: 'CDGC · Governance', color: '#4d7c0f' },
  { id: 'recipes', label: 'Sample CSVs', color: '#aa76cb' },
];

export function GuidePage() {
  const { workspace, notify } = useWorkspace();
  const navigate = useNavigate();
  const [tab, setTab] = useState<GuideTab>('quickstart');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const quests = useMemo(() => (workspace ? computePlaygroundQuests(workspace) : []), [workspace]);
  const doneCount = quests.filter((q) => q.done).length;
  const pct = quests.length ? Math.round((doneCount / quests.length) * 100) : 0;

  if (!workspace) return null;

  const copySnippet = async (id: string, title: string, csv: string) => {
    try {
      await navigator.clipboard.writeText(csv);
      setCopiedId(id);
      notify('success', `Copied ${title}`, 'Paste it directly into CSV Tables → Import CSV.');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      notify('warning', 'Copy manually', 'Select the text inside the snippet box and copy.');
    }
  };

  return (
    <div className="page-container">
      {/* Header */}
      <div className="hub-hero" style={{ padding: '20px 24px' }}>
        <svg className="hub-hero-art" viewBox="0 0 1100 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <path
            d="M-30 185 C 210 25, 450 235, 700 85 S 990 -10, 1140 135"
            fill="none"
            stroke="#fcffc8"
            strokeOpacity="0.16"
            strokeWidth="48"
            strokeLinecap="round"
          />
          <ellipse cx="980" cy="64" rx="84" ry="30" fill="#aa76cb" fillOpacity="0.26" transform="rotate(-10 980 64)" />
          <ellipse cx="965" cy="148" rx="80" ry="28" fill="#ccec1c" fillOpacity="0.14" transform="rotate(6 965 148)" />
        </svg>
        <div className="stack-sm" style={{ maxWidth: 680 }}>
          <div className="flex-row">
            <span className="badge badge-amber"><Compass size={11} /> INTERACTIVE USER MANUAL</span>
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: '#ffffd4' }}>Goldiee Playground Guide</h1>
          <p style={{ fontSize: 13.5, color: '#ebe0fa' }}>
            Your hands-on handbook for practicing real enterprise data engineering — completely from scratch. Follow the 8 quests below, explore any studio tab, or grab a copy-paste CSV snippet to test right away.
          </p>
        </div>
        <div
          className="panel"
          style={{
            minWidth: 236,
            padding: '14px 16px',
            background: '#ffffd4',
            borderColor: '#ccec1c',
            color: '#2d1754',
            boxShadow: '0 5px 0 #3f2073',
          }}
        >
          <div className="flex-between" style={{ marginBottom: 6 }}>
            <span className="fw-600 text-xs flex-row" style={{ color: '#2d1754' }}><Sparkles size={13} color="#6440a2" /> Quest Progress</span>
            <span className="mono fw-600" style={{ fontSize: 12, color: '#52318e' }}>{doneCount}/{quests.length} ({pct}%)</span>
          </div>
          <div className="meter-bar" style={{ height: 9, background: '#e8e4a8' }}>
            <div className="meter-fill" style={{ width: `${pct}%`, background: '#6440a2' }} />
          </div>
          <div className="text-xs" style={{ marginTop: 6, color: '#503a72' }}>
            Updates live as you build inside <strong>{workspace.meta.code}</strong>!
          </div>
        </div>
      </div>

      {/* Interactive 5-Stage Architecture Flow Map */}
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">How All Four Studios Connect (Click a Stage to Read Its Manual)</span>
        </div>
        <div className="panel-body">
          <div className="grid-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
            {[
              { id: 'data' as GuideTab, icon: Table2, title: '1. CSV Tables', desc: 'Relational DB + SQL', color: '#4c359b' },
              { id: 'cdq' as GuideTab, icon: ShieldCheck, title: '2. CDQ Quality', desc: 'Rules, profiling & trust', color: '#c0267a' },
              { id: 'cdi' as GuideTab, icon: Workflow, title: '3. CDI Pipelines', desc: 'Visual ETL & taskflows', color: '#8e4ec6' },
              { id: 'mdm' as GuideTab, icon: Layers, title: '4. MDM Mastering', desc: 'Match, merge & unmerge', color: '#6440a2' },
              { id: 'cdgc' as GuideTab, icon: Network, title: '5. CDGC Catalog', desc: 'Glossary, CDEs & lineage', color: '#4d7c0f' },
            ].map((s) => {
              const Icon = s.icon;
              const active = tab === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  className="quest-card"
                  style={{
                    cursor: 'pointer',
                    textAlign: 'left',
                    borderColor: active ? s.color : 'var(--border-subtle)',
                    borderTop: `3.5px solid ${s.color}`,
                    background: active ? '#fcfde9' : 'var(--bg-surface)',
                  }}
                  onClick={() => setTab(s.id)}
                >
                  <div className="flex-row" style={{ gap: 8 }}>
                    <Icon size={16} color={s.color} />
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13 }}>{s.title}</span>
                  </div>
                  <span className="text-xs muted">{s.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live 8-Step Playground Quest Board */}
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title"><Sparkles size={14} color="#6440a2" /> Practice Checklist — Complete All 8 Quests</span>
          <button className="btn btn-sm" onClick={() => setTab('recipes')}>
            Grab Sample CSVs <ArrowRight size={12} />
          </button>
        </div>
        <div className="panel-body">
          <div className="grid-4">
            {quests.map((q) => (
              <div key={q.id} className={`quest-card${q.done ? ' done' : ''}`}>
                <div className="flex-between">
                  <span
                    className="badge mono"
                    style={{
                      background: q.done ? '#ccec1c' : q.color,
                      color: q.done ? '#2d1754' : '#fff',
                      borderColor: q.done ? '#97bd09' : 'transparent',
                    }}
                  >
                    {q.done ? <Check size={10} /> : `Q${q.step}`} · {q.module}
                  </span>
                  {q.done && <CheckCircle2 size={16} color="#4d7c0f" />}
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13 }}>{q.title}</div>
                <p className="text-xs muted" style={{ flex: 1 }}>{q.description}</p>
                <Link to={q.route} className="btn btn-sm" style={{ alignSelf: 'flex-start' }}>
                  {q.done ? 'Revisit' : 'Try Now'} <ArrowRight size={11} />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabbed User Manual Content */}
      <div className="panel">
        <div className="tabs">
          {GUIDE_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab-btn${tab === t.id ? ' active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: t.color }} />
              {t.label}
            </button>
          ))}
        </div>

        <div className="panel-body stack-md">
          {tab === 'quickstart' && (
            <div className="stack-md">
              <h2 style={{ fontSize: 18 }}>Welcome to Your Clean-Slate Playground</h2>
              <p style={{ fontSize: 13, lineHeight: 1.6 }}>
                Every workspace in Goldiee starts completely empty — no preloaded rules, matches, tables, or fake projects getting in your way. Everything you create stays automatically saved in your browser inside the active project, and all four studios share the exact same live data.
              </p>
              <div className="grid-3">
                <div className="quest-card">
                  <div className="fw-600">Step A · Bring Your Data</div>
                  <p className="text-xs muted">Go to <strong>Data → CSV Tables</strong> and paste or upload CSV files. Try copying the 3 mini CSVs in the <strong>Sample CSVs</strong> tab if you want instant practice files.</p>
                </div>
                <div className="quest-card">
                  <div className="fw-600">Step B · Quality &amp; Pipelines</div>
                  <p className="text-xs muted">Create validation rules in <strong>CDQ</strong> to catch bad emails, countries, and outliers. Build visual transforms in <strong>CDI</strong> to cleanse and load curated targets.</p>
                </div>
                <div className="quest-card">
                  <div className="fw-600">Step C · Master &amp; Govern</div>
                  <p className="text-xs muted">Model an entity in <strong>MDM</strong>, ingest CSVs, merge duplicates, practice false-merge <strong>Unmerge Recovery</strong>, and trace columns inside <strong>CDGC Lineage</strong>.</p>
                </div>
              </div>
              <div className="banner banner-info">
                <BookOpen size={16} />
                <div className="text-xs">
                  <strong>Tip — Repeat Labs Easily:</strong> Click the <strong>Snapshots</strong> icon in the top-right bar anytime to export your entire workspace as a <code>.goldiee.json</code> file or <code>.sqlite</code> database, import it later, or wipe everything back to zero!
                </div>
              </div>
            </div>
          )}

          {tab === 'data' && (
            <div className="stack-md">
              <div className="flex-between flex-wrap">
                <h2 style={{ fontSize: 18 }}>CSV-as-Database &amp; SQL Workbench</h2>
                <button className="btn btn-sm btn-dark" onClick={() => navigate('/data/tables')}>
                  <Table2 size={13} /> Open CSV Tables
                </button>
              </div>
              <div className="grid-2">
                <div className="quest-card">
                  <div className="fw-600">Smart Schema &amp; Key Inference</div>
                  <ul className="text-xs muted" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.7 }}>
                    <li>Detects <code>INTEGER</code>, <code>REAL</code>, <code>DATE</code>, <code>BOOLEAN</code>, and <code>TEXT</code>.</li>
                    <li><strong>Preserves leading zeros</strong> on postal codes (<code>07030</code>) and barcodes (<code>0084123456789</code>).</li>
                    <li>Automatically suggests <strong>PK Hints</strong> and cross-table <strong>FK Hints</strong> when values overlap ≥ 70%.</li>
                  </ul>
                </div>
                <div className="quest-card">
                  <div className="fw-600">Versioned Reloads &amp; Time Travel</div>
                  <ul className="text-xs muted" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.7 }}>
                    <li>Click <strong>Versioned Reload</strong> on any table to upload a fresh CSV version without losing prior data.</li>
                    <li>Every reload snapshots the old table so you can jump to <strong>Snapshot History</strong> and restore v1 anytime.</li>
                    <li>Use <strong>Ctrl/⌘ + Enter</strong> inside SQL Workbench to run joins and aggregations fast.</li>
                  </ul>
                </div>
              </div>
              <pre className="code-snippet-box">{`-- Example SQL join once you import ref_countries + portal_suppliers:
SELECT p.source_id, p.supplier_name, p.country_code,
       COALESCE(r.country_name, 'INVALID!') AS country_label
FROM portal_suppliers p
LEFT JOIN ref_countries r ON p.country_code = r.country_code;`}</pre>
            </div>
          )}

          {tab === 'cdq' && (
            <div className="stack-md">
              <div className="flex-between flex-wrap">
                <h2 style={{ fontSize: 18 }}>CDQ — Cloud Data Quality Lab</h2>
                <button className="btn btn-sm btn-cdq" onClick={() => navigate('/cdq/rules')}>
                  <ShieldCheck size={13} /> Open Rule Specs
                </button>
              </div>
              <table className="data-table">
                <thead>
                  <tr><th>Rule Type</th><th>What It Checks</th><th>Example Configuration</th></tr>
                </thead>
                <tbody>
                  <tr><td className="mono fw-600">not_null</td><td>Rejects blanks &amp; placeholders (<code>TBD</code>, <code>UNKNOWN</code>, <code>N/A</code>)</td><td>Column: <code>email</code></td></tr>
                  <tr><td className="mono fw-600">regex</td><td>Matches format pattern</td><td><code>^[^\s@]+@[^\s@]+\.[^\s@]{`{2,}`}$</code></td></tr>
                  <tr><td className="mono fw-600">range</td><td>Numeric min/max bounds</td><td><code>annual_spend</code> between <code>0</code> and <code>25000000</code></td></tr>
                  <tr><td className="mono fw-600">domain</td><td>Allowed enum set</td><td><code>ACTIVE, INACTIVE, ON_HOLD</code></td></tr>
                  <tr><td className="mono fw-600">referential</td><td>Foreign key exists in lookup table</td><td><code>country_code</code> → <code>ref_countries.country_code</code></td></tr>
                  <tr><td className="mono fw-600">custom_expr</td><td>Read-only SQL boolean rule</td><td><code>supplier_name = TRIM(supplier_name)</code></td></tr>
                </tbody>
              </table>
              <div className="banner banner-warn">
                <ShieldCheck size={16} />
                <div className="text-xs">
                  <strong>How CDQ Feeds MDM Trust:</strong> Bundle rules into a <strong>Rule Set</strong> and click <strong>Execute Suite</strong>. Failing rows are quarantined in <strong>Exceptions &amp; Trust</strong>, scorecards publish to <strong>CDGC</strong>, and penalty points automatically downgrade matching source records inside <strong>MDM</strong>!
                </div>
              </div>
            </div>
          )}

          {tab === 'cdi' && (
            <div className="stack-md">
              <div className="flex-between flex-wrap">
                <h2 style={{ fontSize: 18 }}>CDI — Visual Mapping Designer &amp; Taskflows</h2>
                <button className="btn btn-sm btn-cdi" onClick={() => navigate('/cdi/mappings')}>
                  <Workflow size={13} /> Open Mapping Canvas
                </button>
              </div>
              <p className="text-xs muted" style={{ lineHeight: 1.6 }}>
                Create a mapping, drag stages across the dot-grid canvas, wire edges using the stage connector controls, and click <strong>Preview Stage</strong> to inspect exact output rows after any stage before clicking <strong>Run Mapping</strong>.
              </p>
              <div className="grid-2">
                <div className="quest-card">
                  <div className="fw-600">Supported Stages</div>
                  <div className="flex-row flex-wrap" style={{ gap: 5 }}>
                    {['source', 'expression', 'filter', 'lookup', 'joiner', 'router', 'cdq_check', 'target'].map((st) => (
                      <StatusBadge key={st} label={st} tone="orange" />
                    ))}
                  </div>
                  <p className="text-xs muted">Target can write to a new curated SQLite table <strong>or</strong> stage XREF records directly into an MDM entity!</p>
                </div>
                <div className="quest-card">
                  <div className="fw-600">Safe Expression Functions &amp; Params</div>
                  <p className="text-xs muted mono">
                    UPPER(x), LOWER(x), TRIM(x), CONCAT(a,b), COALESCE(a,b), REPLACE(s,from,to), SUBSTR(s,start,len), ROUND(n,d), IF(cond,a,b)
                  </p>
                  <p className="text-xs muted">Define reusable parameters like <code>$$MIN_SPEND</code> in <strong>Params &amp; Schedules</strong> and reference them inside Filter/Expression stages.</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'mdm' && (
            <div className="stack-md">
              <div className="flex-between flex-wrap">
                <h2 style={{ fontSize: 18 }}>MDM — Mastering, Match/Merge &amp; Unmerge Recovery</h2>
                <button className="btn btn-sm btn-primary" onClick={() => navigate('/mdm/entities')}>
                  <Layers size={13} /> Start Modeling
                </button>
              </div>
              <div className="grid-3">
                <div className="quest-card">
                  <div className="fw-600">1. Model &amp; Register Sources</div>
                  <p className="text-xs muted">Create an entity (e.g. <code>Supplier</code>) with attributes matching your CSV headers (<code>supplier_name</code>, <code>tax_id</code>, <code>email</code>, etc.). Register source systems like <code>ERP</code> (rank 1, trust 95) and <code>PRT</code> (rank 2, trust 78).</p>
                </div>
                <div className="quest-card">
                  <div className="fw-600">2. Ingest, Survive &amp; Match</div>
                  <p className="text-xs muted">Use <strong>Sources &amp; Ingest → Ingest CSV Table</strong> to load records directly into Golden Records. Configure field survivorship (highest trust, source ranking, most recent), then run a weighted Match Rule in <strong>Match &amp; Merge</strong>.</p>
                </div>
                <div className="quest-card">
                  <div className="fw-600">3. False-Merge Recovery Lab</div>
                  <p className="text-xs muted">Try intentionally merging <code>ERP-101</code> with <code>PRT-206</code> (different EINs!). Then open the Golden Record → click <strong>Selective Unmerge</strong>, check the before/after diff, tick <strong>Do-Not-Match guard</strong>, execute, and try <strong>1-Click Rollback</strong>!</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'cdgc' && (
            <div className="stack-md">
              <div className="flex-between flex-wrap">
                <h2 style={{ fontSize: 18 }}>CDGC — Governance, Glossary &amp; Column Lineage</h2>
                <button className="btn btn-sm btn-cdgc" onClick={() => navigate('/cdgc/explorer')}>
                  <Database size={13} /> Open Catalog
                </button>
              </div>
              <div className="grid-2">
                <div className="quest-card">
                  <div className="fw-600">Auto-Synced Technical Catalog</div>
                  <p className="text-xs muted">Every CSV table, column, MDM entity, CDI mapping, and CDQ rule set automatically appears in the Asset Explorer. Add <strong>Domains</strong>, <strong>Business Glossary Terms</strong>, <strong>Stakeholders</strong>, and run regex <strong>Auto-Classification Scans</strong> (e.g. pattern <code>email</code> → <code>PII_EMAIL</code>).</p>
                </div>
                <div className="quest-card">
                  <div className="fw-600">Interactive Field Lineage Tracer</div>
                  <p className="text-xs muted">Open <strong>Lineage Graph</strong> and pick any column (like <code>tax_id</code> or <code>email</code>) from the trace selector. Goldiee highlights the exact path across Sources → CDI → CDQ → MDM Survivorship → Curated Targets.</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'recipes' && (
            <div className="stack-md">
              <div className="flex-between flex-wrap">
                <div>
                  <h2 style={{ fontSize: 18 }}>Optional Copy-Paste Sample CSVs</h2>
                  <p className="text-xs muted">These are NOT loaded automatically — copy any snippet below and paste it into <strong>CSV Tables → Import CSV</strong> whenever you want quick practice data.</p>
                </div>
                <button className="btn btn-sm btn-dark" onClick={() => navigate('/data/tables')}>
                  Go to CSV Importer <ArrowRight size={12} />
                </button>
              </div>
              {PRACTICE_CSV_SNIPPETS.map((sn) => (
                <div key={sn.id} className="panel" style={{ boxShadow: 'none' }}>
                  <div className="panel-header">
                    <div>
                      <div className="flex-row">
                        <span className="panel-title">{sn.title}</span>
                        <StatusBadge label={sn.badge} tone="amber" />
                      </div>
                      <div className="text-xs muted" style={{ marginTop: 2 }}>{sn.description}</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-gold"
                      onClick={() => void copySnippet(sn.id, sn.fileName, sn.csv)}
                    >
                      {copiedId === sn.id ? <Check size={12} /> : <Copy size={12} />}
                      {copiedId === sn.id ? 'Copied!' : 'Copy CSV'}
                    </button>
                  </div>
                  <div className="panel-body">
                    <pre className="code-snippet-box">{sn.csv}</pre>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
