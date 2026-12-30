import type { ProjectMeta, ProjectWorkspace } from '../../types/goldiee';

export interface ProjectIndex {
  activeProjectId: string | null;
  projects: ProjectMeta[];
}

export interface StorageAdapter {
  getProjectIndex(): Promise<ProjectIndex>;
  saveProjectIndex(index: ProjectIndex): Promise<void>;
  getWorkspace(projectId: string): Promise<ProjectWorkspace | null>;
  saveWorkspace(projectId: string, workspace: ProjectWorkspace): Promise<void>;
  getSqliteBytes(projectId: string): Promise<Uint8Array | null>;
  saveSqliteBytes(projectId: string, bytes: Uint8Array): Promise<void>;
  deleteProject(projectId: string): Promise<void>;
}
