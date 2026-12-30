import type { ProjectWorkspace } from '../../types/goldiee';
import type { ProjectIndex, StorageAdapter } from './types';

export class MemoryStorageAdapter implements StorageAdapter {
  private index: ProjectIndex = { activeProjectId: null, projects: [] };
  private workspaces = new Map<string, ProjectWorkspace>();
  private dbs = new Map<string, Uint8Array>();

  async getProjectIndex(): Promise<ProjectIndex> {
    return JSON.parse(JSON.stringify(this.index)) as ProjectIndex;
  }

  async saveProjectIndex(index: ProjectIndex): Promise<void> {
    this.index = JSON.parse(JSON.stringify(index)) as ProjectIndex;
  }

  async getWorkspace(projectId: string): Promise<ProjectWorkspace | null> {
    const ws = this.workspaces.get(projectId);
    return ws ? (JSON.parse(JSON.stringify(ws)) as ProjectWorkspace) : null;
  }

  async saveWorkspace(projectId: string, workspace: ProjectWorkspace): Promise<void> {
    this.workspaces.set(projectId, JSON.parse(JSON.stringify(workspace)) as ProjectWorkspace);
  }

  async getSqliteBytes(projectId: string): Promise<Uint8Array | null> {
    const b = this.dbs.get(projectId);
    return b ? new Uint8Array(b) : null;
  }

  async saveSqliteBytes(projectId: string, bytes: Uint8Array): Promise<void> {
    this.dbs.set(projectId, new Uint8Array(bytes));
  }

  async deleteProject(projectId: string): Promise<void> {
    this.workspaces.delete(projectId);
    this.dbs.delete(projectId);
    this.index.projects = this.index.projects.filter((p) => p.id !== projectId);
    if (this.index.activeProjectId === projectId) {
      this.index.activeProjectId = this.index.projects[0]?.id ?? null;
    }
  }
}
