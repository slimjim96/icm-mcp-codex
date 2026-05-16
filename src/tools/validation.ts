import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { validateWorkspace } from '../lib/validation.js';

export function registerValidationTools(server: McpServer): void {
  server.registerTool(
    'validate_icm_workspace',
    {
      description: 'Validate an ICM workspace for required files, stage contracts, output folders, naming, placeholders, and size guardrails.',
      inputSchema: {
        root: z.string().describe('Workspace root to validate'),
      },
    },
    async ({ root }) => {
      try {
        const result = await validateWorkspace(root);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
        };
      } catch (err) {
        return {
          content: [{ type: 'text' as const, text: `Error: ${String(err)}` }],
          isError: true,
        };
      }
    }
  );
}

