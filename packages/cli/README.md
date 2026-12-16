# forge614-design

Install a complete forge614-design theme into a React project, and make AI coding agents (Claude Code, Codex and Cursor) build only with it.

The package is private for now and runs from this repository. It will be published to npm together with the registry deployment.

## What `init` installs

- The theme components, in the `components` alias from `components.json` (for lienzo: `@/components/lienzo/*`), including the theme's own `cn` (`@/components/lienzo/cn.ts`).
- The theme stylesheet (`tokens.css`), imported from the global stylesheet named in `components.json` (`tailwind.css`), after Tailwind.
- `.agents/forge614-design/`: `DESIGN.md`, `rules.md`, `catalog.json` and `theme.json`.
- `forge614-design.lock`, with the SHA-256 fingerprint of every installed file.
- A managed block in `AGENTS.md`, between `<!-- forge614-design:start -->` and `<!-- forge614-design:end -->`. When the project has a `CLAUDE.md`, `init` also adds `@AGENTS.md` to it once.
- For each chosen agent:
  - its hooks (pre-edit, post-edit and stop);
  - the theme MCP server;
  - approval for the read-only MCP tools.

  | Agent       | Hooks                   | MCP server           |
  | ----------- | ----------------------- | -------------------- |
  | Claude Code | `.claude/settings.json` | `.mcp.json`          |
  | Codex       | `.codex/hooks.json`     | `.codex/config.toml` |
  | Cursor      | `.cursor/hooks.json`    | `.cursor/mcp.json`   |

Everything is merged with what the project already has. `remove` restores every file byte for byte when nobody changed it, and keeps what the user added later.

## Commands

| Command                | What it does                                                                                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `init <theme>`         | Installs the theme and sets up the chosen agents. On a project with another theme, it switches themes. Run it again with `--agent <id>` to add an agent.         |
| `add <slug>`           | Adds a component of the installed theme. Components from another theme are rejected.                                                                             |
| `check [files]`        | Runs the theme verifier on app code. Exits with 1 when there are violations. Customized theme files are reported as warnings.                                    |
| `status`               | Prints the theme, its version, and the customized and missing theme files.                                                                                       |
| `update`               | Updates to the latest theme version. Untouched files are replaced; for customized files it shows the diff and asks.                                              |
| `remove`               | Undoes `init`. Customized files are kept unless you confirm.                                                                                                     |
| `doctor`               | Checks the lock, the `AGENTS.md` block, the stylesheet import, and each agent's hooks, MCP server and approvals. Reports how early each agent can stop a change. |
| `mcp`                  | Starts the MCP server over stdio. Its tools are `list_components`, `get_component`, `find_component`, `get_rules`, `check_file` and `add`.                       |
| `hook <agent> <event>` | Entry point that the agent hooks call. Not meant to be run by hand.                                                                                              |

## Options

| Option                       | Meaning                                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- |
| `--cwd <dir>`                | Project folder. Defaults to the current folder.                                                          |
| `--registry <url or folder>` | Registry to install from. Defaults to `http://localhost:3001/r`; append `/<version>` to pin one version. |
| `--agent <id>`               | `claude-code`, `codex` or `cursor`. Repeat it for several agents.                                        |
| `--all`                      | Installs for every supported agent.                                                                      |
| `-y`                         | Non-interactive: never overwrites or deletes customized files.                                           |
| `--bin <command>`            | Command that the hooks and the MCP server run instead of `npx forge614-design`, for local testing.       |
| `--json`                     | Machine-readable output for `check`, `status` and `doctor`.                                              |

## How agents are held to the theme

1. **Before a write:** the hook computes the resulting file and runs the verifier on it. A file that breaks the theme is rejected with what to use instead. Agents also cannot edit:
   - the lock and `forge614-design.config.json`;
   - their hook and agent configuration files;
   - the managed `AGENTS.md` block.
2. **After a write:** the hook reports the violations of the file to the model.
3. **When the turn ends:** the agent cannot finish while files it touched still have violations. After three blocks in a row, it may finish and the user sees a warning.

The firm guarantee is `forge614-design check` in CI or in a pre-commit hook, which agents do not control. Edits made through an agent's shell are not inspected.

**Exceptions** are declared only in `forge614-design.config.json`, with a reason:

```json
{
	"exceptions": [
		{
			"rule": "inline-style",
			"path": "src/legacy/**",
			"reason": "Third-party widget"
		}
	]
}
```

## Agent approvals

- **Claude Code** asks you to approve the project MCP server (`.mcp.json`) the first time.
- **Codex** loads `.codex/config.toml` and the project hooks only in trusted projects. Review the hooks with `/hooks`.
- **Cursor** has no documented way to approve MCP tools per project.

## Development

- Tests: `bun run test -- packages/cli`.
- The end-to-end test (`e2e/`) installs the themes into the Next.js and Vite fixtures (`fixtures/next-app`, `fixtures/vite-app`) from a local registry, offline.
- `FORGE614_DESIGN_SKIP_PACKAGE_INSTALL=1` and `FORGE614_DESIGN_STATE_DIR` exist for tests only.
