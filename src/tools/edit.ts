import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { addStageToWorkspace } from '../lib/edit.js';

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
  inputs: z.array(z.object({
    source: z.string().optional(),
    file: z.string(),
    scope: z.string().optional(),
    why: z.string().optional(),
  })).optional(),
  process: z.array(z.string()).optional(),
  outputs: z.array(z.object({
    artifact: z.string(),
    location: z.string().optional(),
    format: z.string().optional(),
  })).optional(),
  checkpoints: z.array(z.object({
    afterStep: z.string(),
    agentPresents: z.string(),
    humanDecides: z.string(),
  })).optional(),
  audit: z.array(z.object({
    check: z.string(),
    passCondition: z.string(),
  })).optional(),
  references: z.array(referenceFileSchema).optional(),
});

export function registerEditTools(server: McpServer): void {
  server.registerTool(
    'add_icm_stage',
    {
      description: 'Append a new stage to an existing ICM workspace, update routing tables, and create a snapshot first by default.',
      inputSchema: {
        root: z.string().describe('Existing ICM workspace root'),
        stage: stageSchema.describe('Stage contract to append'),
        createBackup: z.boolean().default(true).describe('Create .icm/backups snapshot before writing'),
        backupLabel: z.string().optional().describe('Optional snapshot label'),
        dryRun: z.boolean().default(false).describe('Return planned changes without writing anything'),
      },
    },
    async (args) => {
      try {
        const result = await addStageToWorkspace(args);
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

