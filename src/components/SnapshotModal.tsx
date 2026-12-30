import React, { useRef, useState } from 'react';
import { Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useWorkspace } from '../state/WorkspaceContext';
import { downloadBlob } from '../engine/utils';
import type { GoldieeSnapshotFile } from '../types/goldiee';
import { Modal } from './ui';

export function SnapshotModal() {
  const {
    snapshotModalOpen,
    setSnapshotModalOpen,
    workspace,
    buildJsonSnapshot,
    importJsonSnapshot,
    exportSqliteBytes,
    importSqliteFile,
    resetActiveProject,
    clearAllAndStartFresh,
    notify,
  } = useWorkspace();

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const sqliteInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  if (!snapshotModalOpen || !workspace) return null;

  const handleExportJson = () => {
    const snap = buildJsonSnapshot();
    if (!snap) return;
    downloadBlob(JSON.stringify(snap, null, 2), `${workspace.meta.code.toLowerCase()}.goldiee.json`, 'application/json');
    notify('success', 'Exported JSON snapshot', 'Includes all workspace metadata and SQLite tables.');
  };

  const handleExportSqlite = () => {
    const bytes = exportSqliteBytes();
    if (!bytes) return;
    downloadBlob(new Uint8Array(bytes), `${workspace.meta.code.toLowerCase()}.sqlite`, 'application/x-sqlite3');
    notify('success', 'Exported SQLite database file');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as GoldieeSnapshotFile;
      await importJsonSnapshot(parsed);
      setSnapshotModalOpen(false);
    } catch (err) {
      notify('error', 'Snapshot import failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleImportSqlite = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      await importSqliteFile(new Uint8Array(buf));
      setSnapshotModalOpen(false);
    } catch (err) {
      notify('error', 'SQLite import failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      await resetActiveProject();
      setSnapshotModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleWipeAll = async () => {
    setBusy(true);
    try {
      await clearAllAndStartFresh();
      setSnapshotModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={snapshotModalOpen}
      onClose={() => setSnapshotModalOpen(false)}
      maxWidth={560}
      title="Snapshots & Fresh Start"
      subtitle={`Workspace: ${workspace.meta.name} (${workspace.meta.code})`}
    >
      <div className="stack-md">
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Save / Load Project Snapshot (JSON)</span>
          </div>
          <div className="panel-body stack-sm">
            <p className="text-xs muted">
              Save everything you built — tables, rules, pipelines, entities, golden records, glossary, and lineage — as a portable snapshot file you can reload anytime.
            </p>
            <div className="flex-row">
              <button className="btn btn-primary btn-sm" onClick={handleExportJson} disabled={busy}>
                <Download size={13} /> Export .goldiee.json
              </button>
              <button className="btn btn-sm" onClick={() => jsonInputRef.current?.click()} disabled={busy}>
                <Upload size={13} /> Import Snapshot
              </button>
              <input ref={jsonInputRef} type="file" accept=".json" hidden onChange={handleImportJson} />
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">SQLite Database File</span>
          </div>
          <div className="panel-body stack-sm">
            <p className="text-xs muted">
              Export or replace your workspace's CSV-backed relational database directly as a standard `.sqlite` binary.
            </p>
            <div className="flex-row">
              <button className="btn btn-sm" onClick={handleExportSqlite} disabled={busy}>
                <Download size={13} /> Export .sqlite
              </button>
              <button className="btn btn-sm" onClick={() => sqliteInputRef.current?.click()} disabled={busy}>
                <Upload size={13} /> Import .sqlite
              </button>
              <input ref={sqliteInputRef} type="file" accept=".sqlite,.db,.sqlite3" hidden onChange={handleImportSqlite} />
            </div>
          </div>
        </div>

        <div className="banner banner-warn">
          <div style={{ flex: 1 }}>
            <div className="fw-600">Clear Active Workspace</div>
            <div className="text-xs" style={{ marginTop: 2 }}>
              Deletes all tables, rules, matches, entities, and mappings in "{workspace.meta.name}" so it returns to a clean blank slate.
            </div>
          </div>
          <button className="btn btn-sm btn-danger-outline" onClick={handleReset} disabled={busy}>
            <RotateCcw size={13} /> Clear &amp; Reset
          </button>
        </div>

        <div className="banner banner-error">
          <div style={{ flex: 1 }}>
            <div className="fw-600">Wipe All Projects &amp; Start Fresh</div>
            <div className="text-xs" style={{ marginTop: 2 }}>
              Removes every project stored locally and creates one clean blank playground.
            </div>
          </div>
          <button className="btn btn-sm btn-danger" onClick={handleWipeAll} disabled={busy}>
            <Trash2 size={13} /> Wipe All
          </button>
        </div>
      </div>
    </Modal>
  );
}
