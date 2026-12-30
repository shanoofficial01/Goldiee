import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useWorkspace } from '../state/WorkspaceContext';
import { Modal, StatusBadge } from './ui';

interface SearchResult {
  id: string;
  label: string;
  meta: string;
  module: string;
  tone: 'info' | 'teal' | 'orange' | 'rose' | 'neutral';
  route: string;
}

export function GlobalSearchModal() {
  const { searchOpen, setSearchOpen, workspace } = useWorkspace();
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const results = useMemo<SearchResult[]>(() => {
    if (!workspace) return [];
    const q = query.trim().toLowerCase();
    const all: SearchResult[] = [];

    for (const t of Object.values(workspace.tables)) {
      all.push({ id: `t:${t.name}`, label: t.name, meta: `${t.rowCount} rows · CSV table v${t.currentVersion}`, module: 'DATA', tone: 'neutral', route: `/data/tables?table=${encodeURIComponent(t.name)}` });
    }
    for (const e of workspace.mdm.entities) {
      all.push({ id: `e:${e.id}`, label: e.name, meta: `${e.attributes.length} attributes · MDM Entity`, module: 'MDM', tone: 'info', route: '/mdm/entities' });
    }
    for (const g of workspace.mdm.goldenRecords) {
      const name = String(g.resolvedAttributes.supplier_name ?? g.resolvedAttributes.company_name ?? g.resolvedAttributes.product_name ?? g.goldenId);
      all.push({ id: `g:${g.goldenId}`, label: `${g.goldenId} — ${name}`, meta: `Trust ${g.overallTrust}% · ${g.xrefIds.length} XREF(s)${g.status === 'false_merge_alert' ? ' · FALSE MERGE ALERT' : ''}`, module: 'MDM', tone: 'info', route: `/mdm/golden?id=${encodeURIComponent(g.goldenId)}` });
    }
    for (const t of workspace.cdgc.glossaryTerms) {
      all.push({ id: `gt:${t.id}`, label: t.name, meta: t.definition.slice(0, 72), module: 'CDGC', tone: 'teal', route: '/cdgc/glossary' });
    }
    for (const a of workspace.cdgc.assets.filter((x) => x.isCde)) {
      all.push({ id: `cde:${a.id}`, label: a.qualifiedName, meta: 'Critical Data Element (CDE)', module: 'CDGC', tone: 'teal', route: '/cdgc/classifications' });
    }
    for (const m of workspace.cdi.mappings) {
      all.push({ id: `m:${m.id}`, label: m.name, meta: `${m.nodes.length} stages · CDI Mapping`, module: 'CDI', tone: 'orange', route: `/cdi/mappings?id=${encodeURIComponent(m.id)}` });
    }
    for (const r of workspace.cdq.rules) {
      all.push({ id: `r:${r.id}`, label: r.name, meta: `${r.tableName}.${r.columnName} (${r.ruleType})`, module: 'CDQ', tone: 'rose', route: '/cdq/rules' });
    }

    if (!q) return all.slice(0, 14);
    return all.filter((x) => x.label.toLowerCase().includes(q) || x.meta.toLowerCase().includes(q) || x.module.toLowerCase().includes(q)).slice(0, 20);
  }, [workspace, query]);

  if (!searchOpen) return null;

  return (
    <Modal
      open={searchOpen}
      onClose={() => setSearchOpen(false)}
      maxWidth={620}
      title="Search Active Workspace"
      subtitle={workspace ? `Searching tables, golden records, glossary, mappings & rules in "${workspace.meta.name}"` : ''}
    >
      <div className="stack-md">
        <div style={{ position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 9, color: 'var(--text-muted)' }} />
          <input
            autoFocus
            className="input"
            style={{ paddingLeft: 32, height: 34 }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search GLD-SUP-1001, tax_id, raw_ariba_suppliers, Ariba..."
          />
        </div>
        <div className="panel" style={{ maxHeight: 360, overflowY: 'auto' }}>
          {results.length === 0 ? (
            <div className="empty-state">No matches found for "{query}".</div>
          ) : (
            results.map((r) => (
              <button
                type="button"
                key={r.id}
                className="list-row"
                style={{ width: '100%', borderLeft: 'none', borderRight: 'none', borderTop: 'none', textAlign: 'left' }}
                onClick={() => {
                  setSearchOpen(false);
                  navigate(r.route);
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="fw-600" style={{ fontSize: 12.5 }}>{r.label}</div>
                  <div className="text-xs muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.meta}</div>
                </div>
                <StatusBadge label={r.module} tone={r.tone} />
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
