import path from 'path';
import type {
  AgentFileName,
  AgentMode,
  NormalizedWorkspaceSpec,
  PlannedFile,
  ScaffoldResult,
  WorkspaceSpec,
} from '../types.js';
import { ensureMarkdownFileName, slugify, stageFolder } from './naming.js';
import { normalizePath, safeJoin, writeFileIfAllowed } from './fs.js';
import {
  getContextFolders,
  getTemplatePack,
  renderContextFolderContext,
  renderDefaultContextFile,
  renderQuestionnaire,
  renderReferenceFile,
  renderReferencesReadme,
  renderRootAgentFile,
  renderSharedReadme,
  renderSkillPlaceholder,
  renderStageContext,
  renderWorkspaceConfig,
  renderWorkspaceContext,
} from './templates.js';

interface FileDraft {
  relativePath: string;
  content: string;
}

export function normalizeWorkspaceSpec(input: WorkspaceSpec): NormalizedWorkspaceSpec {
  if (!input.stages.length) {
    throw new Error('At least one stage is required');
  }

  const stages = input.stages.map((stage, index) => ({
    ...stage,
    index: index + 1,
    slug: slugify(stage.name),
    folder: stageFolder(index + 1, stage.name),
  }));
  const agentMode = resolveAgentMode(input.agentMode, input.agentFileName);
  const agentFileName = resolveAgentFileName(agentMode, input.agentFileName);
  const compatibilityAgentFiles = resolveCompatibilityAgentFiles(agentMode, agentFileName);

  return {
    ...input,
    agentMode,
    agentFileName,
    compatibilityAgentFiles,
    stages,
  };
}

export async function scaffoldWorkspace(input: WorkspaceSpec): Promise<ScaffoldResult> {
  const spec = normalizeWorkspaceSpec(input);
  const destination = path.resolve(process.cwd(), spec.destination);
  const overwrite = spec.overwrite ?? false;
  const dryRun = spec.dryRun ?? false;
  const files = buildWorkspaceFiles(spec);
  const planned = toPlannedFiles(destination, files);

  if (!dryRun) {
    for (const file of files) {
      const absolutePath = safeJoin(destination, file.relativePath);
      await writeFileIfAllowed(absolutePath, file.content, overwrite);
    }
  }

  return {
    destination: normalizePath(destination),
    dryRun,
    filesCreated: planned.length,
    files: planned,
    nextSteps: [
      `Review ${spec.agentFileName} and CONTEXT.md`,
      'Run setup to replace placeholders in project-context files',
      'Run validate_icm_workspace against the new workspace',
      'Start at the first stage CONTEXT.md and write outputs to output/',
    ],
  };
}

export async function createTemplatePack(destinationInput: string, agentFileName = 'AGENTS.md', overwrite = false, dryRun = false): Promise<ScaffoldResult> {
  if (agentFileName !== 'AGENTS.md' && agentFileName !== 'CLAUDE.md') {
    throw new Error('agentFileName must be AGENTS.md or CLAUDE.md');
  }

  const destination = path.resolve(process.cwd(), destinationInput);
  const files = Object.entries(getTemplatePack(agentFileName)).map(([relativePath, content]) => ({ relativePath, content }));
  const planned = toPlannedFiles(destination, files);

  if (!dryRun) {
    for (const file of files) {
      const absolutePath = safeJoin(destination, file.relativePath);
      await writeFileIfAllowed(absolutePath, file.content, overwrite);
    }
  }

  return {
    destination: normalizePath(destination),
    dryRun,
    filesCreated: planned.length,
    files: planned,
    nextSteps: [
      'Review _core/templates before using them in a workspace',
      'Use create_icm_workspace to create a concrete workspace from a stage plan',
    ],
  };
}

function buildWorkspaceFiles(spec: NormalizedWorkspaceSpec): FileDraft[] {
  const files: FileDraft[] = [
    { relativePath: spec.agentFileName, content: renderRootAgentFile(spec) },
    { relativePath: 'CONTEXT.md', content: renderWorkspaceContext(spec) },
    { relativePath: 'icm-workspace.config.json', content: renderWorkspaceConfig(spec) },
    { relativePath: 'shared/README.md', content: renderSharedReadme() },
    { relativePath: 'skills/.gitkeep', content: '' },
  ];

  for (const agentFile of spec.compatibilityAgentFiles) {
    files.push({
      relativePath: agentFile,
      content: renderCompatibilityAgentFile(agentFile, spec.agentFileName),
    });
  }

  if (spec.includeQuestionnaire ?? true) {
    files.push({ relativePath: 'setup/questionnaire.md', content: renderQuestionnaire(spec) });
  }

  for (const folder of getContextFolders(spec)) {
    const folderName = slugify(folder.name);
    files.push({
      relativePath: `${folderName}/CONTEXT.md`,
      content: renderContextFolderContext({ ...folder, name: folderName }),
    });

    const folderFiles = folder.files?.length
      ? folder.files
      : [
          { name: 'identity.md' },
          { name: 'quality-bar.md' },
          { name: 'workflow-preferences.md' },
        ];

    for (const ref of folderFiles) {
      const fileName = ensureMarkdownFileName(ref.name);
      const content = ref.content ? renderReferenceFile(ref) : renderDefaultContextFile(fileName);
      files.push({ relativePath: `${folderName}/${fileName}`, content });
    }
  }

  for (const stage of spec.stages) {
    files.push({
      relativePath: `stages/${stage.folder}/CONTEXT.md`,
      content: renderStageContext(stage, spec.stages),
    });
    files.push({
      relativePath: `stages/${stage.folder}/references/README.md`,
      content: renderReferencesReadme(stage),
    });
    files.push({
      relativePath: `stages/${stage.folder}/output/.gitkeep`,
      content: '',
    });

    for (const ref of stage.references ?? []) {
      files.push({
        relativePath: `stages/${stage.folder}/references/${ensureMarkdownFileName(ref.name)}`,
        content: renderReferenceFile(ref),
      });
    }
  }

  for (const shared of spec.sharedFiles ?? []) {
    const relativePath = shared.path.startsWith('shared/') ? shared.path : `shared/${shared.path}`;
    files.push({
      relativePath,
      content: shared.content ?? `# ${shared.title ?? shared.path}\n\n{{PROJECT_CONTEXT}}\n`,
    });
  }

  for (const skill of spec.skills ?? []) {
    files.push({
      relativePath: `skills/${slugify(skill.name)}/SKILL.md`,
      content: renderSkillPlaceholder(skill),
    });
  }

  if (spec.includeTemplatePack) {
    for (const [relativePath, content] of Object.entries(getTemplatePack(spec.agentFileName))) {
      files.push({ relativePath, content });
    }
  }

  return files;
}

function resolveAgentMode(agentMode: AgentMode | undefined, agentFileName: AgentFileName | undefined): AgentMode {
  if (agentMode) return agentMode;
  if (agentFileName === 'CLAUDE.md') return 'claude';
  return 'agnostic';
}

function resolveAgentFileName(agentMode: AgentMode, agentFileName: AgentFileName | undefined): AgentFileName {
  if (agentFileName) return agentFileName;
  return agentMode === 'claude' ? 'CLAUDE.md' : 'AGENTS.md';
}

function resolveCompatibilityAgentFiles(agentMode: AgentMode, agentFileName: AgentFileName): AgentFileName[] {
  if (agentMode !== 'agnostic') return [];
  return agentFileName === 'AGENTS.md' ? ['CLAUDE.md'] : ['AGENTS.md'];
}

function renderCompatibilityAgentFile(fileName: AgentFileName, canonicalFileName: AgentFileName): string {
  return `# Agent Compatibility Entry

This workspace keeps its canonical Layer 0 instructions in \`${canonicalFileName}\`.

Read \`${canonicalFileName}\` first, then follow \`CONTEXT.md\` for task routing.

This file exists so environments that auto-load \`${fileName}\` can enter the same ICM workspace without duplicating instructions.
`;
}

function toPlannedFiles(destination: string, files: FileDraft[]): PlannedFile[] {
  return files.map(file => {
    const absolutePath = safeJoin(destination, file.relativePath);
    return {
      relativePath: normalizePath(file.relativePath),
      absolutePath: normalizePath(absolutePath),
      bytes: Buffer.byteLength(file.content, 'utf-8'),
    };
  });
}
