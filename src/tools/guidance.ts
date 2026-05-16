import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getTemplatePack } from '../lib/templates.js';

export function registerGuidanceTools(server: McpServer): void {
  server.registerTool(
    'list_icm_conventions',
    {
      description: 'Summarize the Interpreted Context Methodology layers and convention checklist for building ICM workspaces.',
      inputSchema: {
        includeDetails: z.boolean().default(false).describe('Include a fuller convention checklist'),
      },
    },
    async ({ includeDetails }) => {
      const summary = {
        layers: [
          { layer: 0, file: 'AGENTS.md or CLAUDE.md', purpose: 'Where am I?', loading: 'Always loaded by the agent environment' },
          { layer: 1, file: 'CONTEXT.md', purpose: 'Where do I go?', loading: 'Read when entering the workspace' },
          { layer: 2, file: 'stages/*/CONTEXT.md', purpose: 'What do I do?', loading: 'Read per stage' },
          { layer: 3, file: 'references, project-context, shared, skills', purpose: 'What rules apply?', loading: 'Loaded selectively from Inputs tables' },
          { layer: 4, file: 'stages/*/output', purpose: 'What am I working with?', loading: 'Per-run artifacts and human-edited handoffs' },
        ],
        essentials: [
          'One stage, one job',
          'Plain text as the interface',
          'Layered context loading',
          'Every output is an edit surface',
          'Configure the factory, not the product',
        ],
        details: includeDetails ? [
          'Every stage CONTEXT.md includes Inputs, Process, and Outputs',
          'Stage folders use zero-padded prefixes such as 01-discovery',
          'Each stage has output/ and references/',
          'Inputs tables specify file and section scope',
          'Reference files are canonical sources, not duplicated across stages',
          'Creative stages should have checkpoints and audit checks',
          'Questionnaires are flat, all-at-once, and system-level only',
          'Output folders normally contain only .gitkeep before a run',
          'CONTEXT.md files should stay under 80 lines',
          'Reference files should stay under 200 lines',
        ] : undefined,
      };

      return json(summary);
    }
  );

  server.registerTool(
    'list_icm_templates',
    {
      description: 'List built-in template files available through create_icm_template_pack.',
      inputSchema: {
        agentFileName: z.enum(['AGENTS.md', 'CLAUDE.md']).default('AGENTS.md').describe('Layer 0 agent file flavor'),
        includeContent: z.boolean().default(false).describe('Include full template content in the response'),
      },
    },
    async ({ agentFileName, includeContent }) => {
      const templates = getTemplatePack(agentFileName);
      return json({
        agentFileName,
        templates: Object.entries(templates).map(([path, content]) => ({
          path,
          bytes: Buffer.byteLength(content, 'utf-8'),
          content: includeContent ? content : undefined,
        })),
      });
    }
  );

  server.registerTool(
    'get_icm_workspace_questions',
    {
      description: 'Return the key clarifying questions an agent should ask before scaffolding an ICM workspace.',
      inputSchema: {
        includeExamples: z.boolean().default(true).describe('Include example answers for each question'),
      },
    },
    async ({ includeExamples }) => {
      const questions = [
        {
          id: 'workflow_goal',
          question: 'What repeatable workflow should this workspace automate?',
          example: 'Turn source notes into a reviewed weekly market brief.',
        },
        {
          id: 'stage_boundaries',
          question: 'What are the natural human-review points between start and final deliverable?',
          example: 'Intake, analysis, draft, review, publish.',
        },
        {
          id: 'stable_context',
          question: 'What stable rules should persist across every run?',
          example: 'Voice rules, quality bar, audience assumptions, design system, output format.',
        },
        {
          id: 'run_artifacts',
          question: 'What files change every run and should live in stage output folders?',
          example: 'Source digest, analysis notes, first draft, final brief.',
        },
        {
          id: 'skills_and_tools',
          question: 'What domain skills or external tools should the workspace reference or bundle?',
          example: 'Presentation generation, Remotion, spreadsheet analysis, source retrieval.',
        },
        {
          id: 'agent_file',
          question: 'Should Layer 0 be agnostic, single-file AGENTS.md, or single-file CLAUDE.md?',
          example: 'Use agnostic mode unless the workspace is intended for one agent environment only.',
        },
      ].map(item => includeExamples ? item : { id: item.id, question: item.question });

      return json({ questions });
    }
  );
}

function json(value: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
  };
}
