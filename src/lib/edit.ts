import fs from 'fs/promises';
import path from 'path';
import type { NormalizedStageSpec, PlannedFile, StageSpec } from '../types.js';
import { createWorkspaceSnapshot, type SnapshotSummary } from './backups.js';
import { ensureDir, listDirectories, normalizePath, pathExists, safeJoin, safeReadFile, writeFileIfAllowed } from './fs.js';
import { ensureMarkdownFileName, slugify, stageFolder, titleCaseFromSlug } from './naming.js';
import { renderReferenceFile, renderReferencesReadme, renderStageContext } from './templates.js';

export interface AddStageOptions {
  root: string;
  stage: StageSpec;
  createBackup?: boolean;
  backupLabel?: string;
  dryRun?: boolean;
}

export interface AddStageResult {
  root: string;
  dryRun: boolean;
  backup?: SnapshotSummary;
  filesCreated: PlannedFile[];
  filesUpdated: string[];
  nextSteps: string[];
}

interface FileDraft {
  relativePath: string;
  content: string;
}

export async function addStageToWorkspace(options: AddStageOptions): Promise<AddStageResult> {
  const root = path.resolve(process.cwd(), options.root);
  if (!await pathExists(root)) {
    throw new Error(`Workspace root does not exist: ${root}`);
  }

  const existingStages = await readExistingStages(root);
  const nextIndex = existingStages.length + 1;
  const newStage: NormalizedStageSpec = {
    ...options.stage,
    index: nextIndex,
    slug: slugify(options.stage.name),
    folder: stageFolder(nextIndex, options.stage.name),
  };
  const allStages = [...existingStages, newStage];
  const files = buildStageFiles(newStage, allStages);
  const updatedFiles = await buildRoutingUpdates(root, newStage);
  const plannedFiles = files.map(file => ({
    relativePath: normalizePath(file.relativePath),
    absolutePath: normalizePath(safeJoin(root, file.relativePath)),
    bytes: Buffer.byteLength(file.content, 'utf-8'),
  }));

  let backup: SnapshotSummary | undefined;
  const dryRun = options.dryRun ?? false;
  if (!dryRun && (options.createBackup ?? true)) {
    backup = await createWorkspaceSnapshot(root, options.backupLabel ?? `before-add-${newStage.slug}`);
  }

  if (!dryRun) {
    for (const file of files) {
      const absolutePath = safeJoin(root, file.relativePath);
      await writeFileIfAllowed(absolutePath, file.content, false);
    }

    for (const update of updatedFiles) {
      const absolutePath = safeJoin(root, update.relativePath);
      await ensureDir(path.dirname(absolutePath));
      await fs.writeFile(absolutePath, update.content, 'utf-8');
    }
  }

  return {
    root: normalizePath(root),
    dryRun,
    backup,
    filesCreated: plannedFiles,
    filesUpdated: updatedFiles.map(file => normalizePath(file.relativePath)),
    nextSteps: [
      `Review stages/${newStage.folder}/CONTEXT.md`,
      'Run validate_icm_workspace',
      backup ? `Use restore_icm_snapshot with snapshotId "${backup.id}" and deleteFilesNotInSnapshot true to fully revert these edits` : 'No backup was created for this operation',
    ],
  };
}

async function readExistingStages(root: string): Promise<NormalizedStageSpec[]> {
  const stageRoot = safeJoin(root, 'stages');
  const dirs = (await listDirectories(stageRoot))
    .filter(name => /^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))
    .sort();

  return dirs.map((folder, index) => {
    const slug = folder.replace(/^\d{2}-/, '');
    return {
      name: titleCaseFromSlug(slug),
      description: '',
      index: index + 1,
      folder,
      slug,
    };
  });
}

function buildStageFiles(stage: NormalizedStageSpec, allStages: NormalizedStageSpec[]): FileDraft[] {
  const files: FileDraft[] = [
    {
      relativePath: `stages/${stage.folder}/CONTEXT.md`,
      content: renderStageContext(stage, allStages),
    },
    {
      relativePath: `stages/${stage.folder}/references/README.md`,
      content: renderReferencesReadme(stage),
    },
    {
      relativePath: `stages/${stage.folder}/output/.gitkeep`,
      content: '',
    },
  ];

  for (const ref of stage.references ?? []) {
    files.push({
      relativePath: `stages/${stage.folder}/references/${ensureMarkdownFileName(ref.name)}`,
      content: renderReferenceFile(ref),
    });
  }

  return files;
}

async function buildRoutingUpdates(root: string, stage: NormalizedStageSpec): Promise<FileDraft[]> {
  const updates: FileDraft[] = [];
  const tasks = stage.taskTypes?.length ? stage.taskTypes : [stage.name];

  const workspaceContextPath = 'CONTEXT.md';
  const workspaceContext = await safeReadFile(safeJoin(root, workspaceContextPath));
  if (workspaceContext) {
    const rows = tasks.map(task => `| ${task} | \`stages/${stage.folder}/CONTEXT.md\` | ${stage.description} |`);
    updates.push({
      relativePath: workspaceContextPath,
      content: appendRowsToSectionTable(workspaceContext, '## Task Routing', rows),
    });
  }

  for (const agentFile of ['AGENTS.md', 'CLAUDE.md']) {
    const content = await safeReadFile(safeJoin(root, agentFile));
    if (!content || !content.includes('## Routing')) continue;

    const routingRows = tasks.map(task => `| ${task} | \`stages/${stage.folder}/CONTEXT.md\` |`);
    const previousFolder = stage.index > 1 ? `stages/${String(stage.index - 1).padStart(2, '0')}-*/output/` : 'No previous stage output';
    const loadRows = [`| ${stage.name} | \`stages/${stage.folder}/CONTEXT.md\`, ${previousFolder} | Unrelated stage folders and older output examples |`];
    let updated = appendRowsToSectionTable(content, '## Routing', routingRows);
    updated = appendRowsToSectionTable(updated, '## What to Load', loadRows);
    updates.push({ relativePath: agentFile, content: updated });
  }

  const configPath = 'icm-workspace.config.json';
  const config = await safeReadFile(safeJoin(root, configPath));
  if (config) {
    try {
      const parsed = JSON.parse(config) as { stages?: unknown[] };
      parsed.stages = [
        ...(Array.isArray(parsed.stages) ? parsed.stages : []),
        {
          name: stage.name,
          folder: stage.folder,
          description: stage.description,
          taskTypes: tasks,
        },
      ];
      updates.push({ relativePath: configPath, content: JSON.stringify(parsed, null, 2) + '\n' });
    } catch {
      // Leave invalid JSON untouched. Validation can report it if needed later.
    }
  }

  return dedupeUpdates(updates);
}

function appendRowsToSectionTable(content: string, heading: string, rows: string[]): string {
  const lines = content.split(/\r?\n/);
  const headingIndex = lines.findIndex(line => line.trim() === heading);
  if (headingIndex === -1) {
    const prefix = content.endsWith('\n') ? content : `${content}\n`;
    return `${prefix}\n${heading}\n\n${rows.join('\n')}\n`;
  }

  let sectionEnd = lines.length;
  for (let i = headingIndex + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) {
      sectionEnd = i;
      break;
    }
  }

  let insertAt = -1;
  for (let i = headingIndex + 1; i < sectionEnd; i += 1) {
    if (lines[i].trim().startsWith('|')) insertAt = i + 1;
  }

  if (insertAt === -1) insertAt = headingIndex + 1;

  const existing = new Set(lines.map(line => line.trim()));
  const newRows = rows.filter(row => !existing.has(row.trim()));
  if (!newRows.length) return content;

  lines.splice(insertAt, 0, ...newRows);
  return lines.join('\n');
}

function dedupeUpdates(updates: FileDraft[]): FileDraft[] {
  const map = new Map<string, FileDraft>();
  for (const update of updates) {
    map.set(update.relativePath, update);
  }
  return [...map.values()];
}
