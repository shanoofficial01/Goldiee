import React, { useState } from 'react';
import { Database, KeyRound, Plus, Trash2 } from 'lucide-react';
import { useWorkspace } from '../../state/WorkspaceContext';
import type { MdmAttribute, MdmAttributeType, MdmEntity } from '../../types/goldiee';
import { makeId, nowIso } from '../../engine/utils';
import { Modal, StatusBadge } from '../../components/ui';

export function MdmEntitiesPage() {
  const { workspace, upsertEntity, deleteEntity } = useWorkspace();
  const [selectedId, setSelectedId] = useState<string>(workspace?.mdm.entities[0]?.id ?? '');
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPrefix, setNewPrefix] = useState('GLD-ENT');
  const [newBizKey, setNewBizKey] = useState('business_code');
  const [attrOpen, setAttrOpen] = useState(false);
  const [relOpen, setRelOpen] = useState(false);
  const [relName, setRelName] = useState('');
  const [relToId, setRelToId] = useState('');
  const [relCard, setRelCard] = useState<'1:1' | '1:N' | 'N:M'>('1:N');
  const [relFk, setRelFk] = useState('');
  const [attrDraft, setAttrDraft] = useState<MdmAttribute>({
    name: '',
    label: '',
    dataType: 'string',
    required: false,
    isBusinessKey: false,
    isSurrogateKey: false,
    isCde: false,
  });

  if (!workspace) return null;

  const entity = workspace.mdm.entities.find((e) => e.id === selectedId) ?? workspace.mdm.entities[0];

  const handleCreateEntity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const id = `ent_${makeId('m')}`;
    const ts = nowIso();
    const created: MdmEntity = {
      id,
      name: newName.trim(),
      label: newName.trim(),
      description: `Business entity for ${newName.trim()} master data.`,
      surrogateKeyPrefix: newPrefix.trim().toUpperCase() || 'GLD',
      businessKeyAttribute: newBizKey.trim() || 'code',
      createdAt: ts,
      updatedAt: ts,
      attributes: [
        { name: 'golden_id', label: 'Golden ID', dataType: 'string', required: true, isBusinessKey: false, isSurrogateKey: true, isCde: true },
        { name: newBizKey.trim() || 'code', label: newBizKey.trim() || 'Business Key', dataType: 'string', required: true, isBusinessKey: true, isSurrogateKey: false, isCde: true },
      ],
      relationships: [],
      layout: {
        entityId: id,
        showTrustBadges: true,
        showProvenance: true,
        relatedPanels: { crosswalks: true, quality_exceptions: true, merge_history: true, relationships: false },
        sections: [{ id: makeId('sec'), title: 'General Attributes', columns: 2, fields: ['golden_id', newBizKey.trim() || 'code'] }],
      },
    };
    upsertEntity(created);
    setSelectedId(id);
    setNewName('');
    setNewOpen(false);
  };

  const handleSaveAttr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entity || !attrDraft.name.trim()) return;
    const cleanName = attrDraft.name.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    const nextAttr: MdmAttribute = { ...attrDraft, name: cleanName, label: attrDraft.label.trim() || cleanName };
    const exists = entity.attributes.some((a) => a.name === cleanName);
    const nextAttrs = exists ? entity.attributes.map((a) => (a.name === cleanName ? nextAttr : a)) : [...entity.attributes, nextAttr];
    const nextSections = exists
      ? entity.layout.sections
      : entity.layout.sections.map((s, idx) => (idx === 0 && !s.fields.includes(cleanName) ? { ...s, fields: [...s.fields, cleanName] } : s));
    upsertEntity({
      ...entity,
      attributes: nextAttrs,
      layout: { ...entity.layout, sections: nextSections },
      updatedAt: nowIso(),
    });
    setAttrOpen(false);
  };

  const removeAttr = (name: string) => {
    if (!entity) return;
    upsertEntity({
      ...entity,
      attributes: entity.attributes.filter((a) => a.name !== name),
      layout: {
        ...entity.layout,
        sections: entity.layout.sections.map((s) => ({ ...s, fields: s.fields.filter((f) => f !== name) })),
      },
      updatedAt: nowIso(),
    });
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">
            <Database size={19} color="#6440a2" /> Model &amp; Entity Builder
          </h1>
          <p className="page-subtitle">Define business entities, surrogate vs. business keys, lookups, relationships, and CDE tags synced to CDGC.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setNewOpen(true)}>
          <Plus size={13} /> New Entity
        </button>
      </div>

      <div className="split-sidebar">
        <div className="panel">
          <div className="panel-header"><span className="panel-title">Business Entities ({workspace.mdm.entities.length})</span></div>
          <div className="panel-body flush">
            {workspace.mdm.entities.map((e) => (
              <div
                key={e.id}
                className={`list-row${entity?.id === e.id ? ' active' : ''}`}
                onClick={() => setSelectedId(e.id)}
              >
                <div>
                  <div className="fw-600">{e.name}</div>
                  <div className="text-xs muted">{e.attributes.length} attrs · Prefix {e.surrogateKeyPrefix}</div>
                </div>
                <StatusBadge label={`${workspace.mdm.goldenRecords.filter((g) => g.entityId === e.id).length} GR`} tone="info" />
              </div>
            ))}
          </div>
        </div>

        {entity ? (
          <div className="stack-md">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <div className="panel-title">{entity.name} Entity Schema</div>
                  <div className="text-xs muted">{entity.description}</div>
                </div>
                <div className="flex-row">
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      setAttrDraft({ name: '', label: '', dataType: 'string', required: false, isBusinessKey: false, isSurrogateKey: false, isCde: false });
                      setAttrOpen(true);
                    }}
                  >
                    <Plus size={12} /> Add Attribute
                  </button>
                  {workspace.mdm.entities.length > 1 && (
                    <button className="btn btn-sm btn-danger-outline" onClick={() => deleteEntity(entity.id)}>
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
              <div className="panel-body flush">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Attribute</th>
                      <th>Type</th>
                      <th>Keys &amp; Tags</th>
                      <th>Lookup Ref</th>
                      <th>Required</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entity.attributes.map((a) => (
                      <tr key={a.name}>
                        <td>
                          <div className="fw-600">{a.label}</div>
                          <div className="text-xs muted mono">{a.name}</div>
                        </td>
                        <td><StatusBadge label={a.dataType} tone="neutral" /></td>
                        <td>
                          <div className="flex-row flex-wrap" style={{ gap: 4 }}>
                            {a.isSurrogateKey && <span className="badge badge-info"><KeyRound size={10} /> Surrogate</span>}
                            {a.isBusinessKey && <span className="badge badge-warn"><KeyRound size={10} /> Business Key</span>}
                            {a.isCde && <StatusBadge label="CDE" tone="teal" />}
                          </div>
                        </td>
                        <td className="mono text-xs">{a.lookupTable ? `${a.lookupTable}.${a.lookupColumn}` : '—'}</td>
                        <td>{a.required ? 'Yes' : 'No'}</td>
                        <td>
                          {!a.isSurrogateKey && (
                            <button className="btn btn-ghost btn-sm" onClick={() => removeAttr(a.name)}>
                              <Trash2 size={12} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Entity Relationships ({entity.relationships.length})</span>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setRelName('');
                    setRelToId(workspace.mdm.entities.find((x) => x.id !== entity.id)?.id ?? entity.id);
                    setRelFk(entity.attributes[1]?.name ?? 'id');
                    setRelOpen(true);
                  }}
                >
                  <Plus size={12} /> Add Relationship
                </button>
              </div>
              <div className="panel-body flush">
                {entity.relationships.length === 0 ? (
                  <div className="empty-state">No relationships defined on {entity.name}.</div>
                ) : (
                  <table className="data-table">
                    <thead><tr><th>Name</th><th>Target</th><th>Cardinality</th><th>FK Attribute</th></tr></thead>
                    <tbody>
                      {entity.relationships.map((r) => (
                        <tr key={r.id}>
                          <td className="fw-600">{r.name}</td>
                          <td>{workspace.mdm.entities.find((e) => e.id === r.toEntityId)?.name ?? r.toEntityId}</td>
                          <td><StatusBadge label={r.cardinality} tone="neutral" /></td>
                          <td className="mono">{r.foreignKeyAttr}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="panel"><div className="empty-state">Create an MDM entity to begin modeling.</div></div>
        )}
      </div>

      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        maxWidth={480}
        title="Create Business Entity"
        footer={
          <>
            <button className="btn" onClick={() => setNewOpen(false)}>Cancel</button>
            <button className="btn btn-primary" form="new-ent-form" type="submit">Create Entity</button>
          </>
        }
      >
        <form id="new-ent-form" onSubmit={handleCreateEntity} className="stack-md">
          <div className="field"><label>Entity Name</label><input className="input" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Location" /></div>
          <div className="grid-2">
            <div className="field"><label>Surrogate Key Prefix</label><input className="input mono" value={newPrefix} onChange={(e) => setNewPrefix(e.target.value)} /></div>
            <div className="field"><label>Business Key Attribute</label><input className="input mono" value={newBizKey} onChange={(e) => setNewBizKey(e.target.value)} /></div>
          </div>
        </form>
      </Modal>

      <Modal
        open={attrOpen}
        onClose={() => setAttrOpen(false)}
        maxWidth={500}
        title="Add Attribute"
        footer={
          <>
            <button className="btn" onClick={() => setAttrOpen(false)}>Cancel</button>
            <button className="btn btn-primary" form="new-attr-form" type="submit">Save Attribute</button>
          </>
        }
      >
        <form id="new-attr-form" onSubmit={handleSaveAttr} className="stack-md">
          <div className="grid-2">
            <div className="field"><label>Attribute Name</label><input className="input mono" required value={attrDraft.name} onChange={(e) => setAttrDraft({ ...attrDraft, name: e.target.value })} placeholder="credit_limit" /></div>
            <div className="field"><label>Display Label</label><input className="input" value={attrDraft.label} onChange={(e) => setAttrDraft({ ...attrDraft, label: e.target.value })} placeholder="Credit Limit" /></div>
            <div className="field">
              <label>Data Type</label>
              <select className="select" value={attrDraft.dataType} onChange={(e) => setAttrDraft({ ...attrDraft, dataType: e.target.value as MdmAttributeType })}>
                <option value="string">string</option>
                <option value="number">number</option>
                <option value="date">date</option>
                <option value="boolean">boolean</option>
                <option value="email">email</option>
                <option value="phone">phone</option>
                <option value="lookup">lookup</option>
              </select>
            </div>
            <div className="field">
              <label>Lookup Table (optional)</label>
              <select className="select" value={attrDraft.lookupTable ?? ''} onChange={(e) => setAttrDraft({ ...attrDraft, lookupTable: e.target.value || undefined, lookupColumn: e.target.value ? 'country_code' : undefined })}>
                <option value="">None</option>
                {Object.keys(workspace.tables).map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div className="flex-row flex-wrap" style={{ gap: 16 }}>
            <label className="flex-row text-xs"><input type="checkbox" checked={attrDraft.required} onChange={(e) => setAttrDraft({ ...attrDraft, required: e.target.checked })} /> Required</label>
            <label className="flex-row text-xs"><input type="checkbox" checked={attrDraft.isBusinessKey} onChange={(e) => setAttrDraft({ ...attrDraft, isBusinessKey: e.target.checked })} /> Business Key</label>
            <label className="flex-row text-xs"><input type="checkbox" checked={attrDraft.isCde} onChange={(e) => setAttrDraft({ ...attrDraft, isCde: e.target.checked })} /> CDE (syncs to CDGC)</label>
          </div>
        </form>
      </Modal>

      <Modal
        open={relOpen && Boolean(entity)}
        onClose={() => setRelOpen(false)}
        maxWidth={460}
        title="Add Entity Relationship"
        footer={
          <>
            <button className="btn" onClick={() => setRelOpen(false)}>Cancel</button>
            <button
              className="btn btn-primary"
              onClick={() => {
                if (!entity || !relName.trim()) return;
                upsertEntity({
                  ...entity,
                  relationships: [
                    ...entity.relationships,
                    {
                      id: makeId('rel'),
                      name: relName.trim(),
                      fromEntityId: entity.id,
                      toEntityId: relToId || entity.id,
                      cardinality: relCard,
                      foreignKeyAttr: relFk.trim() || 'id',
                    },
                  ],
                  updatedAt: nowIso(),
                });
                setRelOpen(false);
              }}
            >
              Save Relationship
            </button>
          </>
        }
      >
        <div className="stack-md">
          <div className="field"><label>Relationship Name</label><input className="input" value={relName} onChange={(e) => setRelName(e.target.value)} placeholder="e.g. Parent Subsidiary" /></div>
          <div className="grid-2">
            <div className="field">
              <label>Target Entity</label>
              <select className="select" value={relToId} onChange={(e) => setRelToId(e.target.value)}>
                {workspace.mdm.entities.map((ent) => <option key={ent.id} value={ent.id}>{ent.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Cardinality</label>
              <select className="select" value={relCard} onChange={(e) => setRelCard(e.target.value as '1:1' | '1:N' | 'N:M')}>
                <option value="1:1">1:1</option>
                <option value="1:N">1:N</option>
                <option value="N:M">N:M</option>
              </select>
            </div>
          </div>
          <div className="field"><label>Foreign Key Attribute</label><input className="input mono" value={relFk} onChange={(e) => setRelFk(e.target.value)} placeholder="country_code" /></div>
        </div>
      </Modal>
    </div>
  );
}
