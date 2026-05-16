import type {
  AgentFileName,
  ContextFolderSpec,
  NormalizedStageSpec,
  NormalizedWorkspaceSpec,
  ReferenceFileSpec,
  SkillSpec,
  StageAuditSpec,
  StageCheckpointSpec,
  StageInputSpec,
  StageOutputSpec,
} from '../types.js';
import { ensureMarkdownFileName, slugify, titleCaseFromSlug } from './naming.js';

export function renderRootAgentFile(spec: NormalizedWorkspaceSpec): string {
  const stageMap = spec.stages
    .map(stage => `│   ├── ${stage.folder}/     (${stage.description})`)
    .join('\n');
  const contextMap = getContextFolders(spec)
    .map(folder => `├── ${folder.name}/   (stable Layer 3 context)`)
    .join('\n');

  const routing = spec.stages
    .flatMap(stage => {
      const tasks = stage.taskTypes?.length ? stage.taskTypes : [stage.name];
      return tasks.map(task => `| ${task} | \`stages/${stage.folder}/CONTEXT.md\` |`);
    })
    .join('\n');

  const whatToLoad = spec.stages
    .map((stage, index) => {
      const previous = index === 0 ? 'No previous stage output' : `\`stages/${spec.stages[index - 1].folder}/output/\``;
      return `| ${stage.name} | \`stages/${stage.folder}/CONTEXT.md\`, ${previous} | Unrelated stage folders and older output examples |`;
    })
    .join('\n');

  const compatibilityNote = spec.compatibilityAgentFiles.length
    ? `\nCompatibility entry files: ${spec.compatibilityAgentFiles.map(file => `\`${file}\``).join(', ')} point back to this file.\n`
    : '';

  return `# ${spec.workspaceName}

${spec.description}
${compatibilityNote}
This is the canonical Layer 0 agent file for this ICM workspace. It is intentionally tool-neutral. Use \`CONTEXT.md\` for routing and each stage \`CONTEXT.md\` for scoped execution.

## Folder Map

\`\`\`
${slugify(spec.workspaceName)}/
├── ${spec.agentFileName}          (you are here)
├── CONTEXT.md         (start here for task routing)
├── setup/             (onboarding questionnaire)
├── stages/
${stageMap}
${contextMap}
├── shared/            (cross-stage reference files)
└── skills/            (bundled domain skills, if any)
\`\`\`

## Triggers

| Keyword | Action |
|---------|--------|
| \`setup\` | Run onboarding questionnaire |
| \`status\` | Show pipeline completion for all stages |

## Routing

| Task | Go To |
|------|-------|
${routing}

## What to Load

| Task | Load These | Do NOT Load |
|------|------------|-------------|
${whatToLoad}

## Stage Handoffs

Each stage writes its artifact to its own \`output/\` folder. The next stage reads that folder. If a human edits an output file before the next stage runs, the agent uses the edited file.
`;
}

export function renderWorkspaceContext(spec: NormalizedWorkspaceSpec): string {
  const routingRows = spec.stages
    .flatMap(stage => {
      const tasks = stage.taskTypes?.length ? stage.taskTypes : [stage.name];
      return tasks.map(task => `| ${task} | \`stages/${stage.folder}/CONTEXT.md\` | ${stage.description} |`);
    })
    .join('\n');

  const contextRows = getContextFolders(spec)
    .map(folder => `| ${folder.name} | \`${folder.name}/CONTEXT.md\` | ${folder.description} |`)
    .join('\n');

  const skillRows = spec.skills?.length
    ? spec.skills.map(skill => `| ${skill.name} | \`skills/${slugify(skill.name)}/SKILL.md\` | ${skill.description ?? 'Domain knowledge for this workspace'} |`).join('\n')
    : '| Skills | `skills/` | Optional bundled domain knowledge |';

  return `# ${spec.workspaceName}

${spec.description}

## Task Routing

| Task Type | Go To | Description |
|-----------|-------|-------------|
${routingRows}

## Shared Resources

| Resource | Location | Contains |
|----------|----------|----------|
${contextRows}
| Shared files | \`shared/\` | Cross-stage reference files and constants |
${skillRows}
`;
}

export function renderStageContext(stage: NormalizedStageSpec, stages: NormalizedStageSpec[]): string {
  const inputs = renderStageInputs(stage, stages);
  const process = renderProcess(stage);
  const checkpoints = renderCheckpoints(stage.checkpoints);
  const audit = renderAudit(stage.audit);
  const outputs = renderOutputs(stage.outputs, stage.slug);

  return `# Stage ${String(stage.index).padStart(2, '0')}: ${titleCaseFromSlug(stage.slug)}

${stage.description}

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|---------------|---------------|-----|
${inputs}

## Process

${process}
${checkpoints}${audit}
## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
${outputs}
`;
}

export function renderReferencesReadme(stage: NormalizedStageSpec): string {
  return `# ${titleCaseFromSlug(stage.slug)} References

Stable Layer 3 material for this stage lives here.

Keep these files focused and under 200 lines. Put run-specific material in \`../output/\`, not in references.
`;
}

export function renderReferenceFile(ref: ReferenceFileSpec): string {
  if (ref.content) return ensureTrailingNewline(ref.content);

  const title = ref.title ?? titleCaseFromSlug(slugify(ref.name));
  const description = ref.description ?? 'Replace this placeholder with stable reference material for the workspace.';

  return `# ${title}

${description}

## Rules

- {{QUALITY_BAR}}

## Examples

- Positive example: {{POSITIVE_EXAMPLE}}
- Negative example: {{NEGATIVE_EXAMPLE}}
`;
}

export function renderContextFolderContext(folder: ContextFolderSpec): string {
  const files = folder.files?.length
    ? folder.files.map(file => `| ${file.title ?? titleCaseFromSlug(slugify(file.name))} | \`${ensureMarkdownFileName(file.name)}\` | ${file.description ?? 'Stable project context'} |`).join('\n')
    : '| Identity | `identity.md` | Project identity and audience |';

  return `# ${titleCaseFromSlug(slugify(folder.name))}

${folder.description}

## Routing

| Resource | File | Contains |
|----------|------|----------|
${files}
`;
}

export function renderDefaultContextFile(name: string): string {
  if (name === 'identity.md') {
    return `# Project Identity

## What This Workspace Produces

{{PROJECT_IDENTITY}}

## Default Audience

{{DEFAULT_AUDIENCE}}
`;
  }

  if (name === 'quality-bar.md') {
    return `# Quality Bar

## Hard Constraints

- {{QUALITY_BAR}}

## Review Questions

- Does the output satisfy the stage contract?
- Does each output have a clear handoff to the next stage?
- Did the agent avoid loading unrelated context?
`;
  }

  if (name === 'workflow-preferences.md') {
    return `# Workflow Preferences

## Review Cadence

{{REVIEW_CADENCE}}

## Voice Examples

- Sounds right: {{VOICE_POSITIVE_EXAMPLE}}
- Sounds wrong: {{VOICE_NEGATIVE_EXAMPLE}}
`;
  }

  return `# ${titleCaseFromSlug(slugify(name))}

{{PROJECT_CONTEXT}}
`;
}

export function renderQuestionnaire(spec: NormalizedWorkspaceSpec): string {
  const agentFileNote = spec.agentMode === 'agnostic'
    ? `This workspace uses ${spec.agentFileName} as the canonical Layer 0 file and compatibility shims for other agent environments.`
    : `This workspace uses ${spec.agentFileName} as the Layer 0 agent file.`;

  return `# Onboarding Questionnaire

Agent instructions: Read this file when the user types \`setup\`. Ask all questions in one pass. The user should be able to answer everything in one message. Replace placeholders across the workspace, then verify no \`{{PLACEHOLDER}}\` patterns remain.

${agentFileNote}

### Q1: What does this workspace reliably produce?
- Placeholder: \`{{PROJECT_IDENTITY}}\`
- Files: \`project-context/identity.md\`
- Type: free text
- Default: ${spec.description}

### Q2: Who is the default audience or reviewer?
- Placeholder: \`{{DEFAULT_AUDIENCE}}\`
- Files: \`project-context/identity.md\`
- Type: free text
- Default: Internal reviewer

### Q3: What quality rule should every stage preserve?
- Placeholder: \`{{QUALITY_BAR}}\`
- Files: \`project-context/quality-bar.md\`, \`stages/*/references/*.md\`
- Type: free text
- Default: Outputs are specific, source-aware, and ready for the next stage.

### Q4: How often should a human review stage outputs?
- Placeholder: \`{{REVIEW_CADENCE}}\`
- Files: \`project-context/workflow-preferences.md\`
- Type: selection
- Options: After every stage, only before final delivery, only when the agent flags uncertainty

### Q5: Give one sentence that sounds right and one that sounds wrong for this workspace.
- Placeholders: \`{{VOICE_POSITIVE_EXAMPLE}}\`, \`{{VOICE_NEGATIVE_EXAMPLE}}\`
- Files: \`project-context/workflow-preferences.md\`
- Type: free text
- Default: Use the examples only if voice or style matters for this workflow.

## After Onboarding

Scan the entire workspace for remaining \`{{\` patterns. If any remain, ask for the missing information before running the pipeline.
`;
}

export function renderSkillPlaceholder(skill: SkillSpec): string {
  if (skill.content) return ensureTrailingNewline(skill.content);

  return `# ${skill.name}

${skill.description ?? 'Bundled domain knowledge for this workspace.'}

Replace this placeholder with the real skill content before relying on it at runtime.
`;
}

export function renderSharedReadme(): string {
  return `# Shared

Cross-stage Layer 3 files live here.

Use this folder for stable constants, shared definitions, and reference material needed by more than one stage. Keep run-specific artifacts in stage \`output/\` folders.
`;
}

export function renderWorkspaceConfig(spec: NormalizedWorkspaceSpec): string {
  return JSON.stringify({
    schema: 'icm-mcp-codex.workspace.v1',
    workspaceName: spec.workspaceName,
    description: spec.description,
    agentMode: spec.agentMode,
    agentFileName: spec.agentFileName,
    compatibilityAgentFiles: spec.compatibilityAgentFiles,
    stages: spec.stages.map(stage => ({
      name: stage.name,
      folder: stage.folder,
      description: stage.description,
      taskTypes: stage.taskTypes ?? [stage.name],
    })),
  }, null, 2) + '\n';
}

export function getTemplatePack(agentFileName: AgentFileName): Record<string, string> {
  const agentTitle = agentFileName === 'AGENTS.md' ? 'Generic Agent File Template' : 'Claude Compatibility Agent File Template';

  return {
    '_core/templates/agent-file-template.md': `# ${agentTitle}

Use this as Layer 0. Rename it to ${agentFileName}.

## Folder Map

\`\`\`
workspace/
├── ${agentFileName}
├── CONTEXT.md
├── setup/
├── stages/
├── project-context/
├── shared/
└── skills/
\`\`\`

## Triggers

| Keyword | Action |
|---------|--------|
| \`setup\` | Run onboarding questionnaire |
| \`status\` | Show pipeline completion |
`,
    '_core/templates/workspace-context-template.md': `# [Workspace Name]

[One sentence describing the workspace.]

## Task Routing

| Task Type | Go To | Description |
|-----------|-------|-------------|
| [Task] | \`stages/01-stage/CONTEXT.md\` | [What this stage does] |

## Shared Resources

| Resource | Location | Contains |
|----------|----------|----------|
| Project context | \`project-context/CONTEXT.md\` | Stable Layer 3 context |
| Shared files | \`shared/\` | Cross-stage references |
`,
    '_core/templates/stage-context-template.md': `# Stage 01: [Stage Name]

[One sentence describing this stage.]

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|---------------|---------------|-----|
| Previous stage | \`../00-prev/output/\` | Full file | Source artifact |

## Process

1. Read the listed inputs
2. Complete the stage-specific work
3. Run the audit checks
4. Save to output/

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| [Artifact] | \`output/[slug]-[type].md\` | Markdown |
`,
    '_core/templates/questionnaire-template.md': `# Onboarding Questionnaire

Ask all setup questions in one pass. Replace placeholders after collecting answers. Verify no \`{{PLACEHOLDER}}\` patterns remain.

### Q1: [Question text]
- Placeholder: \`{{PLACEHOLDER_NAME}}\`
- Files: \`path/to/file.md\`
- Type: free text
- Default: [Default]
`,
    '_core/placeholder-syntax.md': `# Placeholder Syntax

Use double braces and screaming snake case:

\`\`\`
{{PROJECT_IDENTITY}}
{{DEFAULT_AUDIENCE}}
\`\`\`

Conditional section syntax:

\`\`\`
{{?SECTION_NAME}}
## Optional Section
Content
{{/SECTION_NAME}}
\`\`\`

Conditional blocks should wrap whole sections, not inline fragments.
`,
  };
}

function renderStageInputs(stage: NormalizedStageSpec, stages: NormalizedStageSpec[]): string {
  const explicit = stage.inputs ?? [];
  const rows: StageInputSpec[] = [...explicit];

  if (rows.length === 0) {
    if (stage.index > 1) {
      const previous = stages[stage.index - 2];
      rows.push({
        source: 'Previous stage',
        file: `../${previous.folder}/output/`,
        scope: 'Full file',
        why: 'Human-reviewed artifact from the prior stage',
      });
    }

    rows.push({
      source: 'Project context',
      file: '../../project-context/CONTEXT.md',
      scope: 'Routing table, then load referenced sections as needed',
      why: 'Stable Layer 3 project constraints',
    });
  }

  return rows
    .map(input => `| ${input.source ?? 'Reference'} | \`${input.file}\` | ${input.scope ?? 'Full file'} | ${input.why ?? 'Required by this stage'} |`)
    .join('\n');
}

function renderProcess(stage: NormalizedStageSpec): string {
  const process = stage.process?.length
    ? stage.process
    : [
        'Read only the files listed in the Inputs table',
        `Complete the ${stage.name} work described above`,
        'Run the audit checks if this stage defines them',
        'Save the stage artifact to output/',
      ];

  return process.map((step, index) => `${index + 1}. ${step}`).join('\n') + '\n';
}

function renderCheckpoints(checkpoints?: StageCheckpointSpec[]): string {
  if (!checkpoints?.length) return '';

  const rows = checkpoints
    .map(checkpoint => `| ${checkpoint.afterStep} | ${checkpoint.agentPresents} | ${checkpoint.humanDecides} |`)
    .join('\n');

  return `
## Checkpoints

| After Step | Agent Presents | Human Decides |
|------------|----------------|---------------|
${rows}
`;
}

function renderAudit(audit?: StageAuditSpec[]): string {
  if (!audit?.length) return '';

  const rows = audit
    .map(check => `| ${check.check} | ${check.passCondition} |`)
    .join('\n');

  return `
## Audit

| Check | Pass Condition |
|-------|----------------|
${rows}
`;
}

function renderOutputs(outputs: StageOutputSpec[] | undefined, stageSlug: string): string {
  const rows = outputs?.length
    ? outputs
    : [{
        artifact: `${titleCaseFromSlug(stageSlug)} artifact`,
        location: `output/[slug]-${stageSlug}.md`,
        format: 'Markdown stage output',
      }];

  return rows
    .map(output => `| ${output.artifact} | \`${output.location ?? `output/[slug]-${stageSlug}.md`}\` | ${output.format ?? 'Markdown'} |`)
    .join('\n');
}

export function getContextFolders(spec: NormalizedWorkspaceSpec): ContextFolderSpec[] {
  const defaultFolder: ContextFolderSpec = {
    name: 'project-context',
    description: 'Stable Layer 3 context shared by the whole workspace',
    files: [
      { name: 'identity.md', title: 'Project Identity', description: 'What this workspace produces and who it serves' },
      { name: 'quality-bar.md', title: 'Quality Bar', description: 'Non-negotiable quality constraints' },
      { name: 'workflow-preferences.md', title: 'Workflow Preferences', description: 'Human review cadence and voice examples' },
    ],
  };

  const customFolders = spec.contextFolders ?? [];
  const hasProjectContext = customFolders.some(folder => slugify(folder.name) === 'project-context');

  return hasProjectContext
    ? customFolders
    : [defaultFolder, ...customFolders];
}

function ensureTrailingNewline(content: string): string {
  return content.endsWith('\n') ? content : `${content}\n`;
}
