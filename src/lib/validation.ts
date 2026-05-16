import path from 'path';
import { listDirectories, listFiles, listFilesRecursive, normalizePath, pathExists, safeReadFile } from './fs.js';
import { isLowercaseHyphenName } from './naming.js';
import type { ValidationIssue, ValidationResult } from '../types.js';

const ALLOWED_UPPERCASE_FILES = new Set([
  'AGENTS.md',
  'CLAUDE.md',
  'CONTEXT.md',
  'README.md',
  'SKILL.md',
  'LICENSE',
]);

const ALLOWED_SPECIAL_NAMES = new Set([
  '_core',
]);

export async function validateWorkspace(rootInput: string): Promise<ValidationResult> {
  const root = path.resolve(process.cwd(), rootInput);
  const issues: ValidationIssue[] = [];

  if (!await pathExists(root)) {
    issues.push(issue('error', root, 'Workspace root does not exist'));
    return summarize(root, issues);
  }

  const hasAgentFile = await pathExists(path.join(root, 'AGENTS.md')) || await pathExists(path.join(root, 'CLAUDE.md'));
  if (!hasAgentFile) {
    issues.push(issue('error', '.', 'Missing Layer 0 agent file: expected AGENTS.md or CLAUDE.md'));
  }

  if (!await pathExists(path.join(root, 'CONTEXT.md'))) {
    issues.push(issue('error', 'CONTEXT.md', 'Missing top-level CONTEXT.md'));
  }

  if (!await pathExists(path.join(root, 'setup', 'questionnaire.md'))) {
    issues.push(issue('warning', 'setup/questionnaire.md', 'Missing onboarding questionnaire'));
  }

  const stageRoot = path.join(root, 'stages');
  const stageDirs = (await listDirectories(stageRoot)).sort();
  if (!stageDirs.length) {
    issues.push(issue('error', 'stages/', 'No stage folders found'));
  }

  for (const stageDir of stageDirs) {
    const relStage = normalizePath(path.join('stages', stageDir));
    if (!/^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(stageDir)) {
      issues.push(issue('error', relStage, 'Stage folder must use zero-padded numeric prefix and lowercase hyphens'));
    }

    const contextPath = path.join(stageRoot, stageDir, 'CONTEXT.md');
    const outputDir = path.join(stageRoot, stageDir, 'output');
    const referencesDir = path.join(stageRoot, stageDir, 'references');

    const context = await safeReadFile(contextPath);
    if (!context) {
      issues.push(issue('error', `${relStage}/CONTEXT.md`, 'Missing stage CONTEXT.md'));
    } else {
      for (const heading of ['## Inputs', '## Process', '## Outputs']) {
        if (!context.includes(heading)) {
          issues.push(issue('error', `${relStage}/CONTEXT.md`, `Missing required section: ${heading}`));
        }
      }

      const lines = countLines(context);
      if (lines > 80) {
        issues.push(issue('warning', `${relStage}/CONTEXT.md`, `CONTEXT.md has ${lines} lines; ICM target is 80 or fewer`));
      }
    }

    if (!await pathExists(outputDir)) {
      issues.push(issue('error', `${relStage}/output/`, 'Missing output folder'));
    } else {
      const outputFiles = await listFiles(outputDir);
      if (!outputFiles.includes('.gitkeep')) {
        issues.push(issue('warning', `${relStage}/output/.gitkeep`, 'Output folder should contain .gitkeep'));
      }
      const committedOutputs = outputFiles.filter(file => file !== '.gitkeep');
      if (committedOutputs.length) {
        issues.push(issue('warning', `${relStage}/output/`, `Output folder contains run artifacts: ${committedOutputs.join(', ')}`));
      }
    }

    if (!await pathExists(referencesDir)) {
      issues.push(issue('error', `${relStage}/references/`, 'Missing references folder'));
    }
  }

  const allFiles = await listFilesRecursive(root, ['.git', 'node_modules', 'dist', '.icm']);
  for (const file of allFiles) {
    const rel = normalizePath(path.relative(root, file));
    validateName(rel, issues);

    if (file.endsWith('.md')) {
      const content = await safeReadFile(file);
      if (!content) continue;

      const basename = path.basename(file);
      if (basename !== 'CONTEXT.md') {
        const lines = countLines(content);
        if (rel.includes('/references/') && lines > 200) {
          issues.push(issue('warning', rel, `Reference file has ${lines} lines; ICM target is 200 or fewer`));
        }
      }

      for (const placeholder of findInvalidPlaceholders(content)) {
        issues.push(issue('error', rel, `Invalid placeholder syntax: ${placeholder}`));
      }
    }
  }

  return summarize(root, issues);
}

function validateName(relativePath: string, issues: ValidationIssue[]): void {
  const parts = relativePath.split('/');
  for (const part of parts) {
    if (!part || ALLOWED_UPPERCASE_FILES.has(part) || ALLOWED_SPECIAL_NAMES.has(part)) continue;
    if (!isLowercaseHyphenName(part) && !/^[a-z0-9-]+\.[a-z0-9.]+$/.test(part)) {
      issues.push(issue('warning', relativePath, `Name does not follow lowercase-with-hyphens convention: ${part}`));
      return;
    }
  }
}

function findInvalidPlaceholders(content: string): string[] {
  const invalid: string[] = [];
  const pattern = /{{([^{}]+)}}/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(content)) !== null) {
    const raw = match[0];
    const body = match[1].trim();
    const name = body.startsWith('?') || body.startsWith('/') ? body.slice(1) : body;
    if (!/^[A-Z][A-Z0-9_]*$/.test(name)) {
      invalid.push(raw);
    }
  }

  return invalid;
}

function countLines(content: string): number {
  if (!content) return 0;
  return content.split(/\r?\n/).length;
}

function issue(severity: 'error' | 'warning', issuePath: string, message: string): ValidationIssue {
  return {
    severity,
    path: normalizePath(issuePath),
    message,
  };
}

function summarize(root: string, issues: ValidationIssue[]): ValidationResult {
  const errors = issues.filter(item => item.severity === 'error').length;
  const warnings = issues.filter(item => item.severity === 'warning').length;

  return {
    root: normalizePath(root),
    valid: errors === 0,
    errors,
    warnings,
    issues,
  };
}
