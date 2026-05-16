import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { createTemplatePack, scaffoldWorkspace } from '../lib/scaffold.js';

const stageInputSchema = z.object({
  source: z.string().optional(),
  file: z.string(),
  scope: z.string().optional(),
  why: z.string().optional(),
});

const stageOutputSchema = z.object({
  artifact: z.string(),
  location: z.string().optional(),
  format: z.string().optional(),
});

const checkpointSchema = z.object({
  afterStep: z.string(),
  agentPresents: z.string(),
  humanDecides: z.string(),
});

const auditSchema = z.object({
  check: z.string(),
  passCondition: z.string(),
});

const referenceFileSchema = z.object({
  name: z.string(),
  title: z.string().optional(),
  description: z.string().optional(),
  content: z.string().optional(),
});

const stageSchema = z.object({
  name: z.string(),
  description: z.string(),
  taskTypes: z.array(z.string()).optional(),
  inputs: z.array(stageInputSchema).optional(),
  process: z.array(z.string()).optional(),
  outputs: z.array(stageOutputSchema).optional(),
  checkpoints: z.array(checkpointSchema).optional(),
  audit: z.array(auditSchema).optional(),
  references: z.array(referenceFileSchema).optional(),
});

export function registerScaffoldTools(server: McpServer): void {
  server.registerTool(
    'create_icm_workspace',
    {
      description: 'Scaffold a complete ICM workspace with Layer 0 agent file, CONTEXT.md, setup questionnaire, numbered stages, references, output folders, and optional template pack.',
      inputSchema: {
        destination: z.string().describe('Absolute or relative destination folder for the workspace'),
        workspaceName: z.string().describe('Human-readable workspace name'),
        description: z.string().describe('One-sentence description of what the workspace produces'),
        agentMode: z.enum(['agnostic', 'codex', 'claude']).default('agnostic').describe('Layer 0 style. agnostic writes a generic canonical file plus a compatibility shim.'),
        agentFileName: z.enum(['AGENTS.md', 'CLAUDE.md']).optional().describe('Optional canonical Layer 0 file override. Defaults from agentMode.'),
        stages: z.array(stageSchema).min(1).describe('Ordered stage contracts. Folders are generated as 01-name, 02-name, and so on.'),
        contextFolders: z.array(z.object({
          name: z.string(),
          description: z.string(),
          files: z.array(referenceFileSchema).optional(),
        })).optional().describe('Stable Layer 3 context folders. Defaults to project-context.'),
        sharedFiles: z.array(z.object({
          path: z.string(),
          title: z.string().optional(),
          content: z.string().optional(),
        })).optional().describe('Cross-stage files to write under shared/.'),
        skills: z.array(z.object({
          name: z.string(),
          description: z.string().optional(),
          content: z.string().optional(),
        })).optional().describe('Optional bundled skill placeholders under skills/[name]/SKILL.md.'),
        includeQuestionnaire: z.boolean().default(true).describe('Write setup/questionnaire.md'),
        includeTemplatePack: z.boolean().default(false).describe('Also write _core/templates into the workspace'),
        overwrite: z.boolean().default(false).describe('Allow overwriting existing files'),
        dryRun: z.boolean().default(false).describe('Return planned files without writing anything'),
      },
    },
    async (args) => {
      try {
        const result = await scaffoldWorkspace(args);
        return json(result);
      } catch (err) {
        return error(err);
      }
    }
  );

  server.registerTool(
    'create_icm_template_pack',
    {
      description: 'Write reusable ICM core templates to _core/templates and _core/placeholder-syntax.md under a destination.',
      inputSchema: {
        destination: z.string().describe('Absolute or relative destination folder'),
        agentFileName: z.enum(['AGENTS.md', 'CLAUDE.md']).default('AGENTS.md').describe('Layer 0 agent file flavor for the template pack'),
        overwrite: z.boolean().default(false).describe('Allow overwriting existing template files'),
        dryRun: z.boolean().default(false).describe('Return planned files without writing anything'),
      },
    },
    async ({ destination, agentFileName, overwrite, dryRun }) => {
      try {
        const result = await createTemplatePack(destination, agentFileName, overwrite, dryRun);
        return json(result);
      } catch (err) {
        return error(err);
      }
    }
  );
}

function json(value: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
  };
}

function error(err: unknown) {
  return {
    content: [{ type: 'text' as const, text: `Error: ${String(err)}` }],
    isError: true,
  };
}
