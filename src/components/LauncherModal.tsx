import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Compass, Database, Layers, Plus, ShieldCheck, Table2, Trash2, Workflow } from 'lucide-react';
import { useWorkspace } from '../state/WorkspaceContext';
import { formatShortTime } from '../engine/utils';
import { Modal, StatusBadge } from './ui';

export function LauncherModal() {
  const { launcherOpen, setLauncherOpen, workspace, projects, switchProject, createProject, deleteProject } = useWorkspace();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [domain, setDomain] = useState('Data Engineering Lab');
  const [owner, setOwner] = useState('Builder');
  const [description, setDescription] = useState('');

  if (!launcherOpen || !workspace) return null;

  const openRoute = (path: string) => {
    setLauncherOpen(false);
    navigate(path);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await createProject({ name, code, domain, description, owner });
    setName('');
    setCode('');
    setDescription('');
    setCreating(false);
    setLauncherOpen(false);
    navigate('/');
  };

  const openExceptions = workspace.cdq.exceptions.filter((x) => x.status === 'open').length;

  const services = [
    {
      id: 'mdm',
      short: 'MDM',
      subtitle: 'Master Data Studio',
      desc: 'Build entities, register sources, ingest CSVs, match & merge, unmerge & recover, and design record layouts.',
      color: '#6440a2',
      tileBg: '#6440a2',
      tileInk: '#ffffd4',
      icon: Layers,
      route: '/mdm/entities',
      stat: `${workspace.mdm.entities.length} entities · ${workspace.mdm.goldenRecords.length} golden`,
    },
    {
      id: 'cdgc',
      short: 'CDGC',
      subtitle: 'Governance & Catalog',
      desc: 'Index assets automatically, write glossary terms, tag CDEs, run classifications, and trace column lineage.',
      color: '#4d7c0f',
      tileBg: '#ccec1c',
      tileInk: '#2d1754',
      icon: BookOpen,
      route: '/cdgc/explorer',
      stat: `${workspace.cdgc.assets.length} assets · ${workspace.cdgc.glossaryTerms.length} terms`,
    },
    {
      id: 'cdi',
      short: 'CDI',
      subtitle: 'Integration Studio',
      desc: 'Design visual node pipelines, write expressions with $$ params, preview stage outputs, and orchestrate taskflows.',
      color: '#8e4ec6',
      tileBg: '#8e4ec6',
      tileInk: '#ffffff',
      icon: Workflow,
      route: '/cdi/mappings',
      stat: `${workspace.cdi.mappings.length} mappings · ${workspace.cdi.taskflows.length} taskflows`,
    },
    {
      id: 'cdq',
      short: 'CDQ',
      subtitle: 'Data Quality Lab',
      desc: 'Create 6 rule types, profile columns for anomalies, quarantine bad rows, and feed trust penalties to MDM.',
      color: '#c0267a',
      tileBg: '#c0267a',
      tileInk: '#ffffff',
      icon: ShieldCheck,
      route: '/cdq/rules',
      stat: `${workspace.cdq.rules.length} rules · ${openExceptions} issues`,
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
      title={creating ? 'Create Fresh Blank Project' : 'Goldiee Studio Launcher'}
      subtitle={
        creating
          ? 'Starts completely clean — add your own CSV tables, quality rules, pipelines, entities, and glossary.'
          : `Active playground: ${workspace.meta.name} (${workspace.meta.code})`
      }
      footer={
        creating ? (
          <>
            <button className="btn" onClick={() => setCreating(false)}>
              Back
            </button>
            <button className="btn btn-gold" form="launcher-create-form" type="submit">
              Create Clean Project
            </button>
          </>
        ) : (
          <div className="flex-between" style={{ width: '100%', flexWrap: 'wrap', gap: 8 }}>
            <div className="flex-row">
              <button className="btn btn-sm" onClick={() => openRoute('/guide')}>
                <Compass size={14} /> Open Practice Guide
              </button>
              <button className="btn btn-sm" onClick={() => openRoute('/data/tables')}>
                <Table2 size={14} /> CSV Tables
              </button>
              <button className="btn btn-sm" onClick={() => openRoute('/data/sql')}>
                <Database size={14} /> SQL Workbench
              </button>
            </div>
            <button className="btn btn-gold btn-sm" onClick={() => setCreating(true)}>
              <Plus size={14} /> New Blank Project
            </button>
          </div>
        )
      }
    >
      {creating ? (
        <form id="launcher-create-form" onSubmit={handleCreate} className="stack-md">
          <div className="banner banner-info">
            <Compass size={16} />
            <div className="text-xs">
              Every new project starts <strong>100% blank</strong> — zero preloaded tables, rules, matches, or entities. Need sample CSVs to practice? Copy them anytime from the <strong>Guide</strong>!
            </div>
          </div>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="proj-name-in">Project Name</label>
              <input id="proj-name-in" className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Supplier Lab 101" />
            </div>
            <div className="field">
              <label htmlFor="proj-code-in">Short Code</label>
              <input id="proj-code-in" className="input mono" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="SUP1" maxLength={8} />
            </div>
            <div className="field">
              <label htmlFor="proj-domain-in">Domain</label>
              <input id="proj-domain-in" className="input" value={domain} onChange={(e) => setDomain(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="proj-owner-in">Owner</label>
              <input id="proj-owner-in" className="input" value={owner} onChange={(e) => setOwner(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="proj-desc-in">Description</label>
            <textarea id="proj-desc-in" className="textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What do you want to build or practice in this workspace?" />
          </div>
        </form>
      ) : (
        <div className="stack-md">
          <div>
            <div className="text-xs fw-600 muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
              Jump to a Studio
            </div>
            <div className="grid-2">
              {services.map((s) => {
                const Icon = s.icon;
                return (
                  <button
                    key={s.id}
                    type="button"
                    className="service-card"
                    style={{ textAlign: 'left', borderTop: `3.5px solid ${s.color}` }}
                    onClick={() => openRoute(s.route)}
                  >
                    <div className="flex-between" style={{ width: '100%' }}>
                      <div className="flex-row" style={{ gap: 10 }}>
                        <div className="service-icon-tile" style={{ background: s.tileBg, color: s.tileInk }}>
                          <Icon size={18} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13.5, fontFamily: 'var(--font-display)' }}>{s.short}</div>
                          <div className="text-xs muted">{s.subtitle}</div>
                        </div>
                      </div>
                      <StatusBadge label={s.stat} tone="neutral" />
                    </div>
                    <p className="text-xs muted" style={{ lineHeight: 1.5 }}>{s.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs fw-600 muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
              Your Workspaces ({projects.length})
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
                      <span className="badge badge-amber mono">{p.code}</span>
                      <div style={{ minWidth: 0 }}>
                        <div className="fw-600" style={{ fontSize: 12.5 }}>{p.name}</div>
                        <div className="text-xs muted">
                          {p.domain} · Updated {formatShortTime(p.updatedAt)}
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
        </div>
      )}
    </Modal>
  );
}
