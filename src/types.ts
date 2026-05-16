export type AgentFileName = 'AGENTS.md' | 'CLAUDE.md';
export type AgentMode = 'agnostic' | 'codex' | 'claude';

export interface StageInputSpec {
  source?: string;
  file: string;
  scope?: string;
  why?: string;
}

export interface StageOutputSpec {
  artifact: string;
  location?: string;
  format?: string;
}

export interface StageCheckpointSpec {
  afterStep: string;
  agentPresents: string;
  humanDecides: string;
}

export interface StageAuditSpec {
  check: string;
  passCondition: string;
}

export interface StageSpec {
  name: string;
  description: string;
  taskTypes?: string[];
  inputs?: StageInputSpec[];
  process?: string[];
  outputs?: StageOutputSpec[];
  checkpoints?: StageCheckpointSpec[];
  audit?: StageAuditSpec[];
  references?: ReferenceFileSpec[];
}

export interface ReferenceFileSpec {
  name: string;
  title?: string;
  description?: string;
  content?: string;
}

export interface ContextFolderSpec {
  name: string;
  description: string;
  files?: ReferenceFileSpec[];
}

export interface SkillSpec {
  name: string;
  description?: string;
  content?: string;
}

export interface SharedFileSpec {
  path: string;
  title?: string;
  content?: string;
}

export interface WorkspaceSpec {
  destination: string;
  workspaceName: string;
  description: string;
  agentMode?: AgentMode;
  agentFileName?: AgentFileName;
  stages: StageSpec[];
  contextFolders?: ContextFolderSpec[];
  sharedFiles?: SharedFileSpec[];
  skills?: SkillSpec[];
  includeQuestionnaire?: boolean;
  includeTemplatePack?: boolean;
  overwrite?: boolean;
  dryRun?: boolean;
}

export interface NormalizedStageSpec extends StageSpec {
  index: number;
  folder: string;
  slug: string;
}

export interface NormalizedWorkspaceSpec extends Omit<WorkspaceSpec, 'agentFileName' | 'stages'> {
  agentMode: AgentMode;
  agentFileName: AgentFileName;
  compatibilityAgentFiles: AgentFileName[];
  stages: NormalizedStageSpec[];
}

export interface PlannedFile {
  relativePath: string;
  absolutePath: string;
  bytes: number;
}

export interface ScaffoldResult {
  destination: string;
  dryRun: boolean;
  filesCreated: number;
  files: PlannedFile[];
  nextSteps: string[];
}

export type IssueSeverity = 'error' | 'warning';

export interface ValidationIssue {
  severity: IssueSeverity;
  path: string;
  message: string;
}

export interface ValidationResult {
  root: string;
  valid: boolean;
  errors: number;
  warnings: number;
  issues: ValidationIssue[];
}
