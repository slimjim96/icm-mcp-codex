import path from 'path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { listDirectories, listFiles, normalizePath } from '../lib/fs.js';

export function registerStatusTools(server: McpServer): void {
  server.registerTool(
    'get_icm_pipeline_status',
    {
      description: 'Show ICM pipeline completion by scanning each stages/*/output folder.',
      inputSchema: {
        root: z.string().describe('Workspace root to inspect'),
        includeAscii: z.boolean().default(true).describe('Include an ASCII pipeline diagram'),
      },
    },
    async ({ root, includeAscii }) => {
      try {
        const rootAbs = path.resolve(process.cwd(), root);
        const stageRoot = path.join(rootAbs, 'stages');
        const stageDirs = (await listDirectories(stageRoot))
          .filter(name => /^\d{2}-/.test(name))
          .sort();

        const stages = [];
        for (const stage of stageDirs) {
          const outputDir = path.join(stageRoot, stage, 'output');
          const files = (await listFiles(outputDir)).filter(file => file !== '.gitkeep');
          stages.push({
            stage,
            status: files.length ? 'COMPLETE' : 'PENDING',
            outputFiles: files,
          });
        }

        const ascii = includeAscii ? renderAscii(path.basename(rootAbs), stages) : undefined;
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              root: normalizePath(rootAbs),
              stages,
              ascii,
            }, null, 2),
          }],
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

function renderAscii(workspace: string, stages: Array<{ stage: string; status: string; outputFiles: string[] }>): string {
  if (!stages.length) return `Pipeline Status: ${workspace}\n\n  No stages found`;

  const labels = stages.map(stage => `[${stage.stage}]`).join('  -->  ');
  const statuses = stages
    .map(stage => stage.status.padStart(Math.ceil((stage.stage.length + stage.status.length) / 2)).padEnd(stage.stage.length + 2))
    .join('       ');
  const files = stages
    .map(stage => {
      if (!stage.outputFiles.length) return '(empty)';
      if (stage.outputFiles.length === 1) return `(${stage.outputFiles[0]})`;
      return `(${stage.outputFiles.length} files)`;
    })
    .join('       ');

  return `Pipeline Status: ${workspace}\n\n  ${labels}\n  ${statuses}\n  ${files}`;
}

