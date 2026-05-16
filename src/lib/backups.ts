import fs from 'fs/promises';
import path from 'path';
import { ensureDir, isInsidePath, listDirectories, listFilesRecursive, normalizePath, pathExists, safeJoin, safeReadFile } from './fs.js';
import { slugify } from './naming.js';

export interface SnapshotManifest {
  schema: 'icm-mcp-codex.snapshot.v1';
  id: string;
  label: string;
  root: string;
  createdAt: string;
  files: string[];
}

export interface SnapshotSummary {
  id: string;
  label: string;
  createdAt: string;
  path: string;
  fileCount: number;
}

const BACKUP_DIR = '.icm/backups';
const SNAPSHOT_EXCLUDE_DIRS = ['.git', 'node_modules', 'dist', '.icm'];

export async function createWorkspaceSnapshot(rootInput: string, labelInput = 'snapshot'): Promise<SnapshotSummary> {
  const root = path.resolve(process.cwd(), rootInput);
  if (!await pathExists(root)) {
    throw new Error(`Workspace root does not exist: ${root}`);
  }

  const createdAt = new Date().toISOString();
  const stamp = createdAt.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const label = slugify(labelInput);
  const id = `${stamp}-${label}`;
  const snapshotRoot = safeJoin(root, `${BACKUP_DIR}/${id}`);
  const filesRoot = path.join(snapshotRoot, 'files');
  await ensureDir(filesRoot);

  const files = await listFilesRecursive(root, SNAPSHOT_EXCLUDE_DIRS);
  const relativeFiles = files
    .map(file => normalizePath(path.relative(root, file)))
    .filter(rel => !rel.startsWith('../') && rel !== '');

  for (const rel of relativeFiles) {
    const src = safeJoin(root, rel);
    const dest = safeJoin(filesRoot, rel);
    await ensureDir(path.dirname(dest));
    await fs.copyFile(src, dest);
  }

  const manifest: SnapshotManifest = {
    schema: 'icm-mcp-codex.snapshot.v1',
    id,
    label,
    root: normalizePath(root),
    createdAt,
    files: relativeFiles,
  };

  await fs.writeFile(path.join(snapshotRoot, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf-8');

  return {
    id,
    label,
    createdAt,
    path: normalizePath(snapshotRoot),
    fileCount: relativeFiles.length,
  };
}

export async function listWorkspaceSnapshots(rootInput: string): Promise<SnapshotSummary[]> {
  const root = path.resolve(process.cwd(), rootInput);
  const backupsRoot = safeJoin(root, BACKUP_DIR);
  const snapshotIds = await listDirectories(backupsRoot);
  const summaries: SnapshotSummary[] = [];

  for (const id of snapshotIds.sort().reverse()) {
    const manifest = await readSnapshotManifest(root, id);
    if (!manifest) continue;
    summaries.push({
      id: manifest.id,
      label: manifest.label,
      createdAt: manifest.createdAt,
      path: normalizePath(safeJoin(root, `${BACKUP_DIR}/${id}`)),
      fileCount: manifest.files.length,
    });
  }

  return summaries;
}

export async function restoreWorkspaceSnapshot(
  rootInput: string,
  snapshotId: string,
  options: { deleteFilesNotInSnapshot?: boolean } = {},
): Promise<{ restoredFiles: string[]; deletedFiles: string[]; manifest: SnapshotManifest }> {
  const root = path.resolve(process.cwd(), rootInput);
  const snapshotRoot = safeJoin(root, `${BACKUP_DIR}/${snapshotId}`);
  if (!isInsidePath(snapshotRoot, safeJoin(root, BACKUP_DIR))) {
    throw new Error('Snapshot id resolves outside the backup directory');
  }

  const manifest = await readSnapshotManifest(root, snapshotId);
  if (!manifest) {
    throw new Error(`Snapshot manifest not found: ${snapshotId}`);
  }

  const filesRoot = path.join(snapshotRoot, 'files');
  const restoredFiles: string[] = [];
  const deletedFiles: string[] = [];

  if (options.deleteFilesNotInSnapshot) {
    const snapshotFileSet = new Set(manifest.files.map(file => normalizePath(file)));
    const currentFiles = await listFilesRecursive(root, SNAPSHOT_EXCLUDE_DIRS);
    for (const file of currentFiles) {
      const rel = normalizePath(path.relative(root, file));
      if (snapshotFileSet.has(rel)) continue;
      await fs.rm(file, { force: true });
      deletedFiles.push(rel);
    }
  }

  for (const rel of manifest.files) {
    const src = safeJoin(filesRoot, rel);
    if (!await pathExists(src)) continue;
    const dest = safeJoin(root, rel);
    await ensureDir(path.dirname(dest));
    await fs.copyFile(src, dest);
    restoredFiles.push(normalizePath(rel));
  }

  if (options.deleteFilesNotInSnapshot) {
    await pruneEmptyDirs(root);
  }

  return { restoredFiles, deletedFiles, manifest };
}

async function readSnapshotManifest(root: string, snapshotId: string): Promise<SnapshotManifest | null> {
  const manifestPath = safeJoin(root, `${BACKUP_DIR}/${snapshotId}/manifest.json`);
  const content = await safeReadFile(manifestPath);
  if (!content) return null;

  const parsed = JSON.parse(content) as SnapshotManifest;
  if (parsed.schema !== 'icm-mcp-codex.snapshot.v1') {
    throw new Error(`Unsupported snapshot schema in ${manifestPath}`);
  }
  return parsed;
}

async function pruneEmptyDirs(root: string): Promise<void> {
  const protectedNames = new Set(['.git', 'node_modules', 'dist', '.icm']);

  async function walk(dir: string): Promise<boolean> {
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    let hasContent = false;

    for (const entry of entries) {
      if (protectedNames.has(entry.name)) {
        hasContent = true;
        continue;
      }

      const child = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const childHasContent = await walk(child);
        if (!childHasContent) {
          await fs.rmdir(child).catch(() => undefined);
        } else {
          hasContent = true;
        }
      } else {
        hasContent = true;
      }
    }

    return dir === root || hasContent;
  }

  await walk(root);
}
