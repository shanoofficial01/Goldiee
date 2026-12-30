import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Database, GitMerge, Layers, Plus, ShieldCheck, Table2, Trash2, Workflow } from 'lucide-react';
import { useWorkspace } from '../state/WorkspaceContext';
import type { ProjectMeta } from '../types/goldiee';
import { formatShortTime } from '../engine/utils';
import { Modal, StatusBadge } from './ui';

export function LauncherModal() {
  const { launcherOpen, setLauncherOpen, workspace, projects, switchProject, createProject, deleteProject } = useWorkspace();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [domain, setDomain] = useState('Supply Chain');
  const [owner, setOwner] = useState('Data Lead');
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState<ProjectMeta['template']>('vendor_customer_360');

  if (!launcherOpen || !workspace) return null;

  const openRoute = (path: string) => {
    setLauncherOpen(false);
    navigate(path);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await createProject({ name, code, domain, description, owner, template });
    setName('');
    setCode('');
    setDescription('');
    setCreating(false);
    setLauncherOpen(false);
    navigate('/');
  };

  const openAlerts = workspace.mdm.stewardshipTasks.filter((t) => t.status === 'open').length;
  const openExceptions = workspace.cdq.exceptions.filter((x) => x.status === 'open').length;

  const services = [
    {
      id: 'mdm',
      title: 'MDM — Master Data Management',
      short: 'MDM',
      desc: 'Entity modeling, crosswalks, survivorship, match/merge, unmerge & false-merge recovery, page builder, stewardship.',
      color: '#1d4ed8',
      icon: Layers,
      route: '/mdm/golden',
      stat: `${workspace.mdm.goldenRecords.length} golden · ${openAlerts} tasks`,
    },
    {
      id: 'cdgc',
      title: 'CDGC — Data Governance & Catalog',
      short: 'CDGC',
      desc: 'Catalog explorer, business glossary, CDEs, classification policies, column lineage, scorecards, change workflows.',
      color: '#0f766e',
      icon: BookOpen,
      route: '/cdgc/explorer',
      stat: `${workspace.cdgc.assets.length} assets · ${workspace.cdgc.glossaryTerms.length} terms`,
    },
    {
      id: 'cdi',
      title: 'CDI — Data Integration',
      short: 'CDI',
      desc: 'Connections, visual node mapping designer, live stage preview, taskflows, logs, parameterization, and schedules.',
      color: '#c2410c',
      icon: Workflow,
      route: '/cdi/mappings',
      stat: `${workspace.cdi.mappings.length} mappings · ${workspace.cdi.taskflows.length} taskflows`,
    },
    {
      id: 'cdq',
      title: 'CDQ — Data Quality',
      short: 'CDQ',
      desc: 'Rule specifications, profiling, anomaly detection, reusable rule sets, quarantine triage, and MDM trust feed.',
      color: '#be123c',
      icon: ShieldCheck,
      route: '/cdq/rules',
      stat: `${workspace.cdq.rules.length} rules · ${openExceptions} open issues`,
    },
  ];

  return (
    <Modal
      open={launcherOpen}
      onClose={() => {
        setCreating(false);
        setLauncherOpen(false);
      }}
      maxWidth={880}
      title={creating ? 'Create Shared Project Workspace' : 'Goldiee Application Launcher'}
      subtitle={creating ? 'All four modules share datasets, entities, rules, and lineage inside this workspace.' : `Active project: ${workspace.meta.name} (${workspace.meta.code})`}
      footer={
        creating ? (
          <>
            <button className="btn" onClick={() => setCreating(false)}>
              Back
            </button>
            <button className="btn btn-primary" form="launcher-create-form" type="submit">
              Create Project
            </button>
          </>
        ) : (
          <div className="flex-between" style={{ width: '100%' }}>
            <button className="btn btn-sm" onClick={() => openRoute('/data/tables')}>
              <Table2 size={14} /> Open CSV Tables &amp; SQL Hub
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}>
              <Plus size={14} /> New Project
            </button>
          </div>
        )
      }
    >
      {creating ? (
        <form id="launcher-create-form" onSubmit={handleCreate} className="stack-md">
          <div className="grid-2">
            <div className="field">
              <label htmlFor="proj-name-in">Project Name</label>
              <input id="proj-name-in" className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. APAC Supplier Consolidation" />
            </div>
            <div className="field">
              <label htmlFor="proj-code-in">Workspace Code</label>
              <input id="proj-code-in" className="input mono" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="APAC" maxLength={8} />
            </div>
            <div className="field">
              <label htmlFor="proj-domain-in">Business Domain</label>
              <input id="proj-domain-in" className="input" value={domain} onChange={(e) => setDomain(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="proj-owner-in">Project Owner</label>
              <input id="proj-owner-in" className="input" value={owner} onChange={(e) => setOwner(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="proj-desc-in">Description</label>
            <textarea id="proj-desc-in" className="textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the master data entities, source systems, and governance goals..." />
          </div>
          <div className="field">
            <label>Starting Template</label>
            <div className="grid-3">
              {[
                { id: 'vendor_customer_360' as const, title: 'Vendor & Customer 360', desc: 'Full supplier/customer seed with duplicates & false-merge alert.' },
                { id: 'retail_product_hub' as const, title: 'Retail Product Hub', desc: 'POS & E-Commerce SKU catalog with GTIN checks.' },
                { id: 'blank' as const, title: 'Blank Workspace', desc: 'Empty project ready for custom CSV uploads.' },
              ].map((tpl) => (
                <button
                  type="button"
                  key={tpl.id}
                  className="panel"
                  style={{
                    padding: 10,
                    textAlign: 'left',
                    cursor: 'pointer',
                    borderColor: template === tpl.id ? 'var(--accent-mdm)' : 'var(--border-default)',
                    background: template === tpl.id ? 'var(--accent-mdm-soft)' : 'var(--bg-surface)',
                  }}
                  onClick={() => setTemplate(tpl.id)}
                >
                  <div className="fw-600" style={{ fontSize: 12 }}>{tpl.title}</div>
                  <div className="text-xs muted" style={{ marginTop: 3 }}>{tpl.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </form>
      ) : (
        <div className="stack-md">
          <div>
            <div className="text-xs fw-600 muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
              Core Platform Services
            </div>
            <div className="grid-2">
              {services.map((s) => {
                const Icon = s.icon;
                return (
                  <button
                    key={s.id}
                    type="button"
                    className="service-card"
                    style={{ textAlign: 'left' }}
                    onClick={() => openRoute(s.route)}
                  >
                    <div className="flex-between" style={{ width: '100%' }}>
                      <div className="flex-row" style={{ gap: 10 }}>
                        <div className="service-icon-tile" style={{ background: s.color }}>
                          <Icon size={18} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{s.short}</div>
                          <div className="text-xs muted">{s.title.split('—')[1]?.trim()}</div>
                        </div>
                      </div>
                      <StatusBadge label={s.stat} tone="neutral" />
                    </div>
                    <p className="text-xs muted" style={{ lineHeight: 1.45 }}>{s.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex-between" style={{ marginBottom: 8 }}>
              <div className="text-xs fw-600 muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Recent &amp; Active Projects ({projects.length})
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => openRoute('/data/sql')}>
                <Database size={13} /> SQL Workbench
              </button>
            </div>
            <div className="panel" style={{ overflow: 'hidden' }}>
              {projects.map((p) => {
                const isActive = p.id === workspace.meta.id;
                return (
                  <div
                    key={p.id}
                    className={`list-row${isActive ? ' active' : ''}`}
                    onClick={async () => {
                      if (!isActive) await switchProject(p.id);
                      setLauncherOpen(false);
                    }}
                  >
                    <div className="flex-row" style={{ gap: 10, minWidth: 0 }}>
                      <span className="badge badge-neutral mono">{p.code}</span>
                      <div style={{ minWidth: 0 }}>
                        <div className="fw-600" style={{ fontSize: 12.5 }}>{p.name}</div>
                        <div className="text-xs muted">
                          {p.domain} · Owner: {p.owner} · Updated {formatShortTime(p.updatedAt)}
                        </div>
                      </div>
                    </div>
                    <div className="flex-row">
                      {isActive && <StatusBadge label="Active" tone="success" />}
                      {projects.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Delete project"
                          onClick={(e) => {
                            e.stopPropagation();
                            void deleteProject(p.id);
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex-row flex-wrap" style={{ gap: 6 }}>
            <span className="text-xs muted fw-600">Quick Lab Jumps:</span>
            <button className="btn btn-sm" onClick={() => openRoute('/mdm/golden')}>
              <GitMerge size={12} /> Unmerge Recovery
            </button>
            <button className="btn btn-sm" onClick={() => openRoute('/cdgc/lineage')}>
              Interactive Lineage
            </button>
            <button className="btn btn-sm" onClick={() => openRoute('/cdq/exceptions')}>
              CDQ Quarantine
            </button>
            <button className="btn btn-sm" onClick={() => openRoute('/data/tables')}>
              Import CSV Table
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
