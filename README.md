# icm-mcp-codex

MCP server for creating AI-agnostic Interpreted Context Methodology workspaces.

ICM treats folder structure as agent architecture. A workspace contains a Layer 0 agent file, a top-level `CONTEXT.md`, numbered stage folders, stage `CONTEXT.md` contracts, stable reference files, and per-run output folders that act as human-editable handoffs.

This server defaults to `agentMode: "agnostic"`. In that mode it writes a generic canonical `AGENTS.md` file and a small `CLAUDE.md` compatibility entry that points back to it. Use `agentMode: "codex"` or `agentMode: "claude"` when you want a single-environment workspace.

## Tools

| Tool | Purpose |
|------|---------|
| `list_icm_conventions` | Summarize the ICM layers and convention checklist |
| `list_icm_templates` | Show the built-in templates this MCP can create |
| `get_icm_workspace_questions` | Return clarifying questions for designing a new ICM workspace |
| `create_icm_template_pack` | Write reusable `_core/templates` files into a project |
| `create_icm_workspace` | Scaffold a complete workspace from a structured stage plan |
| `add_icm_stage` | Append a stage to an existing workspace and snapshot first |
| `snapshot_icm_workspace` | Create a timestamped workspace snapshot under `.icm/backups/` |
| `list_icm_snapshots` | List available snapshots |
| `restore_icm_snapshot` | Restore files from a snapshot, optionally deleting files created afterward |
| `validate_icm_workspace` | Check a workspace against ICM conventions |
| `get_icm_pipeline_status` | Report which stage output folders are complete or pending |

## Setup

```powershell
npm install
npm run build
npm run smoke
```

Prerequisites:

- Node.js 18 or newer
- npm
- An MCP-capable host that can run a stdio server

The `npm run smoke` command imports the compiled server and verifies that it can be constructed.

If PowerShell prints an npm shim warning about a denied global npm path, check whether the command still completed. During initial setup this warning appeared, but install and build still succeeded.

## MCP Host Config

After building, point your MCP host at:

```json
{
  "mcpServers": {
    "icm-mcp-codex": {
      "command": "node",
      "args": ["C:\\Projects\\icm-mcp-codex\\dist\\index.js"]
    }
  }
}
```

Use the absolute path shown above when running this project from `C:\Projects\icm-mcp-codex`.

## Typical Workflow

1. Build the server:

   ```powershell
   npm install
   npm run build
   ```

2. Add the MCP config to your host.

3. Use `get_icm_workspace_questions` to gather the workflow design inputs.

4. Call `create_icm_workspace` with an ordered `stages` array.

5. Run `validate_icm_workspace` against the generated workspace.

6. Use `get_icm_pipeline_status` to inspect stage output progress.

7. For existing workspaces, use `add_icm_stage`. It snapshots first by default.

8. Use `list_icm_snapshots` and `restore_icm_snapshot` when you need to revert.

For a full revert after adding files, pass:

```json
{
  "deleteFilesNotInSnapshot": true
}
```

## Example Tool Input

```json
{
  "destination": "C:\\Projects\\my-icm-workspace",
  "workspaceName": "Weekly Market Brief",
  "description": "Turn source notes into a reviewed weekly market brief.",
  "agentMode": "agnostic",
  "stages": [
    {
      "name": "intake",
      "description": "Collect source notes and normalize them into a source digest.",
      "process": [
        "Read the user-provided source notes",
        "Extract facts, claims, dates, and unresolved questions",
        "Save a normalized source digest to output/"
      ],
      "outputs": [
        {
          "artifact": "Source digest",
          "location": "output/[slug]-source-digest.md",
          "format": "Markdown with facts, claims, questions, and source links"
        }
      ]
    },
    {
      "name": "draft",
      "description": "Turn the source digest into a publishable first draft.",
      "checkpoints": [
        {
          "afterStep": "2",
          "agentPresents": "Three possible editorial angles",
          "humanDecides": "Which angle to draft"
        }
      ],
      "audit": [
        {
          "check": "Source traceability",
          "passCondition": "Every factual claim points back to the source digest"
        }
      ]
    }
  ],
  "includeTemplatePack": true
}
```

## Notes

- `create_icm_workspace` refuses to overwrite existing files unless `overwrite` is true.
- `add_icm_stage` creates a snapshot by default before changing an existing workspace.
- Use `restore_icm_snapshot` with `deleteFilesNotInSnapshot: true` for a full revert of files added after the snapshot.
- Every generated stage includes `CONTEXT.md`, `references/`, and `output/.gitkeep`.
- Validation treats committed files in `output/` as warnings, because output folders are normally run artifacts.
- Generated template text is intentionally plain Markdown so humans can review and edit it directly.
- Skill handling is intentionally simple: the scaffold can create `skills/[name]/SKILL.md` placeholders or accept explicit skill content. Automatic local skill copying can be added later if it becomes useful.

See `SESSION_SUMMARY.md` for the implementation summary from the initial build session.
