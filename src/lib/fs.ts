import fs from 'fs/promises';
import path from 'path';

export function normalizePath(filePath: string): string {
  return filePath.replace(/\\/g, '/');
}

export function isInsidePath(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function safeJoin(basePath: string, relativePath: string): string {
  if (path.isAbsolute(relativePath)) {
    throw new Error(`Expected a relative path, got absolute path: ${relativePath}`);
  }

  const resolved = path.resolve(basePath, relativePath);
  if (!isInsidePath(resolved, path.resolve(basePath))) {
    throw new Error(`Path escapes destination: ${relativePath}`);
  }
  return resolved;
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function safeReadFile(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, 'utf-8');
  } catch (err: unknown) {
    if (isNodeError(err) && err.code === 'ENOENT') return null;
    throw err;
  }
}

export async function writeFileIfAllowed(filePath: string, content: string, overwrite: boolean): Promise<void> {
  if (!overwrite && await pathExists(filePath)) {
    throw new Error(`Refusing to overwrite existing file: ${filePath}`);
  }

  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, content, 'utf-8');
}

export async function listFilesRecursive(root: string, excludeDirs: string[] = []): Promise<string[]> {
  const results: string[] = [];

  async function walk(dir: string): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.isDirectory() && excludeDirs.includes(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else {
        results.push(fullPath);
      }
    }
  }

  await walk(root);
  return results;
}

export async function listDirectories(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries.filter(entry => entry.isDirectory()).map(entry => entry.name);
  } catch {
    return [];
  }
}

export async function listFiles(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries.filter(entry => entry.isFile()).map(entry => entry.name);
  } catch {
    return [];
  }
}

function isNodeError(err: unknown): err is NodeJS.ErrnoException {
  return err instanceof Error && 'code' in err;
}

