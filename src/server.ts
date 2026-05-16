import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerGuidanceTools } from './tools/guidance.js';
import { registerScaffoldTools } from './tools/scaffold.js';
import { registerEditTools } from './tools/edit.js';
import { registerSnapshotTools } from './tools/snapshots.js';
import { registerStatusTools } from './tools/status.js';
import { registerValidationTools } from './tools/validation.js';

export function createServer(): McpServer {
  const server = new McpServer({
    name: 'icm-mcp-codex',
    version: '0.2.0',
  });

  registerGuidanceTools(server);
  registerScaffoldTools(server);
  registerEditTools(server);
  registerSnapshotTools(server);
  registerValidationTools(server);
  registerStatusTools(server);

  return server;
}
