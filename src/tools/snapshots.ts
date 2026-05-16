import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { createWorkspaceSnapshot, listWorkspaceSnapshots, restoreWorkspaceSnapshot } from '../lib/backups.js';

export function registerSnapshotTools(server: McpServer): void {
  server.registerTool(
    'snapshot_icm_workspace',
    {
      description: 'Create a timestamped filesystem snapshot of an ICM workspace under .icm/backups.',
      inputSchema: {
        root: z.string().describe('ICM workspace root'),
        label: z.string().default('manual-snapshot').describe('Short label for the snapshot folder'),
      },
    },
    async ({ root, label }) => {
      try {
        return json(await createWorkspaceSnapshot(root, label));
      } catch (err) {
        return error(err);
      }
    }
  );

  server.registerTool(
    'list_icm_snapshots',
    {
      description: 'List available .icm/backups snapshots for an ICM workspace.',
      inputSchema: {
        root: z.string().describe('ICM workspace root'),
      },
    },
    async ({ root }) => {
      try {
        return json({ snapshots: await listWorkspaceSnapshots(root) });
      } catch (err) {
        return error(err);
      }
    }
  );

  server.registerTool(
    'restore_icm_snapshot',
    {
      description: 'Restore files from a snapshot over the current workspace. This does not delete newer files that are absent from the snapshot.',
      inputSchema: {
        root: z.string().describe('ICM workspace root'),
        snapshotId: z.string().describe('Snapshot id from list_icm_snapshots'),
        deleteFilesNotInSnapshot: z.boolean().default(false).describe('When true, delete files created after the snapshot before restoring. This is the full-revert mode.'),
      },
    },
    async ({ root, snapshotId, deleteFilesNotInSnapshot }) => {
      try {
        const result = await restoreWorkspaceSnapshot(root, snapshotId, { deleteFilesNotInSnapshot });
        return json({
          snapshotId: result.manifest.id,
          restoredFiles: result.restoredFiles,
          restoredCount: result.restoredFiles.length,
          deletedFiles: result.deletedFiles,
          deletedCount: result.deletedFiles.length,
          note: deleteFilesNotInSnapshot
            ? 'Files absent from the snapshot were deleted before restore.'
            : 'Files were copied from the snapshot. Newer files not present in the snapshot were left in place.',
        });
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
