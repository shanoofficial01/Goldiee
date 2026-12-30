import { useState } from 'react';
import { ArrowDown, ArrowUp, LayoutTemplate, Plus, Save, Trash2 } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { PageLayoutConfig, RelatedPanelId } from '../../types/goldiee';
import { makeId } from '../../engine/utils';
import { StatusBadge, trustTone } from '../../components/ui';

export function MdmPageBuilderPage() {
  const { workspace, updatePageLayout } = useWorkspace();
  const [entityId, setEntityId] = useState(workspace?.mdm.entities[0]?.id ?? '');
  const entity = workspace?.mdm.entities.find((e) => e.id === entityId) ?? workspace?.mdm.entities[0];
  const [draft, setDraft] = useState<PageLayoutConfig | null>(entity ? JSON.parse(JSON.stringify(entity.layout)) as PageLayoutConfig : null);

  if (!workspace || !entity || !draft) {
    return (
      <div className="page-container">
        <div className="panel"><div className="empty-state">Create an MDM entity first to customize its record layout.</div></div>
      </div>
    );
  }

  const switchEntity = (id: string) => {
    setEntityId(id);
    const nextEnt = workspace.mdm.entities.find((e) => e.id === id);
    if (nextEnt) setDraft(JSON.parse(JSON.stringify(nextEnt.layout)) as PageLayoutConfig);
  };

  const sampleRecord = workspace.mdm.goldenRecords.find((g) => g.entityId === entity.id);

  const moveSection = (idx: number, dir: -1 | 1) => {
    const secs = [...draft.sections];
    const t = idx + dir;
    if (t < 0 || t >= secs.length) return;
    [secs[idx], secs[t]] = [secs[t], secs[idx]];
    setDraft({ ...draft, sections: secs });
  };

  const addSection = () => {
    setDraft({
      ...draft,
      sections: [...draft.sections, { id: makeId('sec'), title: 'New Field Section', columns: 2, fields: [] }],
    });
  };

  const toggleFieldInSection = (secId: string, fieldName: string) => {
    setDraft({
      ...draft,
      sections: draft.sections.map((s) => {
        if (s.id !== secId) {
          return { ...s, fields: s.fields.filter((f) => f !== fieldName) };
        }
        return s.fields.includes(fieldName)
          ? { ...s, fields: s.fields.filter((f) => f !== fieldName) }
          : { ...s, fields: [...s.fields, fieldName] };
      }),
    });
  };

  const panelLabels: Record<RelatedPanelId, string> = {
    crosswalks: 'Crosswalks (XREF) Panel',
    quality_exceptions: 'CDQ Quality Exceptions Panel',
    merge_history: 'Merge & Unmerge Audit Panel',
    relationships: 'Related Entities Panel',
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <LayoutTemplate size={19} color="#1d4ed8" /> Page / UI Layout Builder
          </h1>
          <p className="page-subtitle">Customize how entity records render inside Golden Records: sections, columns, field groupings, and related panels.</p>
        </div>
        <div className="page-actions">
          <select className="select" style={{ width: 170 }} value={entity.id} onChange={(e) => switchEntity(e.target.value)}>
            {workspace.mdm.entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <button className="btn" onClick={addSection}><Plus size={13} /> Add Section</button>
          <button className="btn btn-primary" onClick={() => updatePageLayout(entity.id, draft)}>
            <Save size={13} /> Save Layout
          </button>
        </div>
      </div>

      <div className="split-2">
        {/* Builder Controls */}
        <div className="stack-md">
          <div className="panel">
            <div className="panel-header"><span className="panel-title">Display Options &amp; Related Panels</span></div>
            <div className="panel-body stack-sm">
              <div className="flex-row flex-wrap" style={{ gap: 16 }}>
                <label className="flex-row text-xs fw-600"><input type="checkbox" checked={draft.showTrustBadges} onChange={(e) => setDraft({ ...draft, showTrustBadges: e.target.checked })} /> Show Trust Score Badges</label>
                <label className="flex-row text-xs fw-600"><input type="checkbox" checked={draft.showProvenance} onChange={(e) => setDraft({ ...draft, showProvenance: e.target.checked })} /> Show Rule Provenance</label>
              </div>
              <div className="grid-2" style={{ gap: 6, marginTop: 6 }}>
                {(Object.keys(panelLabels) as RelatedPanelId[]).map((pid) => (
                  <label key={pid} className="flex-row text-xs">
                    <input
                      type="checkbox"
                      checked={draft.relatedPanels[pid]}
                      onChange={(e) => setDraft({ ...draft, relatedPanels: { ...draft.relatedPanels, [pid]: e.target.checked } })}
                    />
                    {panelLabels[pid]}
                  </label>
                ))}
              </div>
            </div>
          </div>

          {draft.sections.map((sec, idx) => (
            <div key={sec.id} className="panel">
              <div className="panel-header">
                <input
                  className="input"
                  style={{ width: 220, height: 26, fontWeight: 600 }}
                  value={sec.title}
                  onChange={(e) => setDraft({ ...draft, sections: draft.sections.map((s) => (s.id === sec.id ? { ...s, title: e.target.value } : s)) })}
                />
                <div className="flex-row" style={{ gap: 4 }}>
                  <select
                    className="select"
                    style={{ width: 92, height: 26 }}
                    value={sec.columns}
                    onChange={(e) => setDraft({ ...draft, sections: draft.sections.map((s) => (s.id === sec.id ? { ...s, columns: Number(e.target.value) as 1 | 2 } : s)) })}
                  >
                    <option value={1}>1 Column</option>
                    <option value={2}>2 Cols</option>
                  </select>
                  <button className="btn btn-ghost btn-sm" disabled={idx === 0} onClick={() => moveSection(idx, -1)}><ArrowUp size={12} /></button>
                  <button className="btn btn-ghost btn-sm" disabled={idx === draft.sections.length - 1} onClick={() => moveSection(idx, 1)}><ArrowDown size={12} /></button>
                  {draft.sections.length > 1 && (
                    <button className="btn btn-ghost btn-sm" onClick={() => setDraft({ ...draft, sections: draft.sections.filter((s) => s.id !== sec.id) })}><Trash2 size={12} /></button>
                  )}
                </div>
              </div>
              <div className="panel-body flex-row flex-wrap" style={{ gap: 6 }}>
                {entity.attributes.map((a) => {
                  const inHere = sec.fields.includes(a.name);
                  return (
                    <button
                      key={a.name}
                      type="button"
                      className={`btn btn-sm${inHere ? ' btn-primary' : ''}`}
                      onClick={() => toggleFieldInSection(sec.id, a.name)}
                    >
                      {a.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Live Record Preview */}
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Live Golden Record Preview</span>
            {sampleRecord && <span className="badge badge-neutral mono">{sampleRecord.goldenId}</span>}
          </div>
          <div className="panel-body stack-md">
            {draft.sections.map((sec) => (
              <div key={sec.id} className="panel" style={{ boxShadow: 'none' }}>
                <div className="panel-header" style={{ padding: '7px 12px' }}>
                  <span className="panel-title" style={{ fontSize: 12 }}>{sec.title}</span>
                </div>
                <div
                  className="panel-body"
                  style={{ display: 'grid', gridTemplateColumns: sec.columns === 2 ? 'repeat(2, minmax(0, 1fr))' : '1fr', gap: 10 }}
                >
                  {sec.fields.length === 0 ? (
                    <span className="text-xs muted">Click attribute chips on the left to place fields here.</span>
                  ) : (
                    sec.fields.map((fn) => {
                      const val = sampleRecord?.resolvedAttributes[fn];
                      const prov = sampleRecord?.fieldProvenance[fn];
                      return (
                        <div key={fn} style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: 5 }}>
                          <div className="flex-between">
                            <span className="text-xs muted fw-600">{fn}</span>
                            {draft.showTrustBadges && prov && <StatusBadge label={`${prov.effectiveTrust}%`} tone={trustTone(prov.effectiveTrust)} />}
                          </div>
                          <div className="fw-600" style={{ marginTop: 2 }}>{val !== undefined && val !== null ? String(val) : 'Sample Value'}</div>
                          {draft.showProvenance && prov && <div className="text-xs muted">{prov.winningSourceCode} · {prov.strategyUsed}</div>}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))}
            <div className="flex-row flex-wrap" style={{ gap: 6 }}>
              {(Object.keys(panelLabels) as RelatedPanelId[]).filter((p) => draft.relatedPanels[p]).map((p) => (
                <StatusBadge key={p} label={`Panel: ${p}`} tone="info" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
