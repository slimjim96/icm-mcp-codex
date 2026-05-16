# Session Summary

Date: 2026-05-14

## Request

Create an MCP server under `C:\Projects\icm-mcp-codex` that helps create templates and folder structures for projects following the Interpreted Context Methodology concepts.

The source methodology was reviewed from:

- `C:\Projects\Interpreted-Context-Methdology`

Note: the folder name on disk uses `Interpreted-Context-Methdology`, not `interpret-context-methodology`.

## Methodology Findings

ICM structures an AI workflow as a filesystem:

- Layer 0: agent entry file, such as `AGENTS.md` or `CLAUDE.md`
- Layer 1: workspace `CONTEXT.md` for routing
- Layer 2: numbered stage `CONTEXT.md` contracts
- Layer 3: stable references in `references/`, `project-context/`, `shared/`, and `skills/`
- Layer 4: per-run artifacts in stage `output/` folders

The important implementation rules are:

- One stage, one job
- Markdown and folders are the interface
- Stage folders are ordered with zero-padded prefixes
- Every stage has `CONTEXT.md`, `references/`, and `output/`
- Stage contracts contain `Inputs`, `Process`, and `Outputs`
- Creative stages may include `Checkpoints` and `Audit`
- Output folders are human-editable handoff points
- Setup questionnaires configure the reusable system, not one run

## Implementation Completed

Built a TypeScript stdio MCP server with these tools:

- `list_icm_conventions`
- `list_icm_templates`
- `get_icm_workspace_questions`
- `create_icm_template_pack`
- `create_icm_workspace`
- `add_icm_stage`
- `snapshot_icm_workspace`
- `list_icm_snapshots`
- `restore_icm_snapshot`
- `validate_icm_workspace`
- `get_icm_pipeline_status`

The server defaults to `agentMode: "agnostic"`:

- Writes a generic canonical `AGENTS.md`
- Writes a small `CLAUDE.md` compatibility file pointing back to `AGENTS.md`
- Supports `agentMode: "codex"` or `agentMode: "claude"` for single-environment workspaces

Existing workspace edits are versioned through filesystem snapshots:

- Snapshots are written under `.icm/backups/`
- `add_icm_stage` snapshots before writing by default
- `restore_icm_snapshot` can do a non-destructive restore
- `restore_icm_snapshot` with `deleteFilesNotInSnapshot: true` performs a fuller revert of files added after the snapshot

Skill handling is intentionally simple:

- The scaffold can create `skills/[name]/SKILL.md` placeholders
- The tool also accepts explicit skill content
- Automatic local skill copying was deferred

## Important Files

- `README.md`: setup and usage documentation
- `.mcp.json`: local MCP server config example
- `package.json`: package metadata and build scripts
- `src/index.ts`: stdio server entry point
- `src/server.ts`: MCP server registration
- `src/tools/scaffold.ts`: scaffold tools
- `src/tools/edit.ts`: existing-workspace edit tools
- `src/tools/snapshots.ts`: snapshot and restore tools
- `src/tools/validation.ts`: validation tool
- `src/tools/status.ts`: pipeline status tool
- `src/lib/scaffold.ts`: scaffold implementation
- `src/lib/backups.ts`: snapshot implementation
- `src/lib/edit.ts`: stage append implementation
- `src/lib/validation.ts`: convention validation

## Verification Performed

Installed and built:

```powershell
npm install
npm run build
```

Smoke checks passed:

- Direct server import returned `McpServer`
- Scaffolded temporary sample workspaces under `C:\tmp`
- Validated scaffolded workspaces with zero errors
- Appended a stage with automatic snapshot creation
- Restored a snapshot with `deleteFilesNotInSnapshot: true`
- Confirmed the added stage was removed after full revert
- Confirmed validation still passed after restore

PowerShell repeatedly printed an npm shim warning:

```text
Access to the path 'C:\Users\jimva\AppData\Roaming\npm\node_modules\npm\bin\npm-cli.js' is denied.
```

Despite that warning, `npm install`, `npm run build`, and the smoke checks completed successfully.

## Current Limitations

- The project folder is not initialized as a git repository.
- `add_icm_stage` appends stages. It does not yet reorder, rename, or remove stages directly.
- Full restore deletes files absent from the snapshot, but leaves snapshot history under `.icm/backups/`.
- Automatic skill discovery/copying is not implemented yet.

## Recommended Next Work

- Add tools for renaming, reordering, or removing stages.
- Add a dry-run diff view for edits and restores.
- Add optional Git integration if this project is initialized as a repository.
- Add optional local skill discovery and copying from known skill folders.

