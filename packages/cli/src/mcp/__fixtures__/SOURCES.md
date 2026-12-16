# MCP configuration sources

Checked on 2026-12-16.

## Claude Code

- https://code.claude.com/docs/en/mcp — “An `mcpServers` block written for another MCP client … uses the wrapper key and entry shape Claude Code reads” and example fields `command` and `args` (Add a server from an `mcpServers` JSON block).
- https://code.claude.com/docs/en/mcp — “Pending approval … a project-scoped server from `.mcp.json` that you haven’t approved yet”; run Claude interactively to review and approve it (Server status).
- https://code.claude.com/docs/en/mcp — “Claude Code sets `CLAUDE_PROJECT_DIR` in the spawned server’s environment”; the docs do not define a `.mcp.json` `cwd` property or explicitly state the spawned process working directory. The configuration omits `cwd` and uses the client's project launch context.
- https://code.claude.com/docs/en/permissions — “To match every tool from an MCP server, write `mcp__<server>__*`. To match one tool, write its full name, `mcp__<server>__<tool>`.” The project `.claude/settings.json` allows only `list_components`, `get_component`, `find_component`, `get_rules`, and `check_file`; `add` remains unapproved.

## Codex

- https://learn.chatgpt.com/docs/extend/mcp?surface=cli — “Configure each MCP server with a `[mcp_servers.<server-name>]` table”; `command` is required, `args` and `cwd` are optional (STDIO servers).
- https://learn.chatgpt.com/docs/config-file/config-advanced — “Codex loads project-scoped config files only when the project is trusted”; untrusted projects skip project `.codex/` layers.
- `cwd` is optional and documented as the working directory from which to start the server. It is omitted to avoid writing machine-specific absolute paths; Codex uses its inherited launch context.
- https://learn.chatgpt.com/docs/config-file/config-reference — “`mcp_servers.<id>.tools.<tool>.approval_mode` | `auto | prompt | writes | approve` | Per-tool approval behavior override for one MCP tool on this server.”
- https://github.com/openai/codex/blob/main/codex-rs/config/src/mcp_types.rs#L23-L30 — `AppToolApproval` defines `Auto` as the default and includes the distinct `Approve` mode.
- https://github.com/openai/codex/blob/main/codex-rs/core/src/mcp_tool_call.rs#L2969-L2994 — `requires_mcp_tool_approval` returns false for `read_only_hint`; the mode match delegates `Auto` to that check and returns false unconditionally for `Approve`.

## Cursor

- https://cursor.com/docs/mcp — “Use `.cursor/mcp.json` in a project for project-specific tools” and “Tool allowlists restrict which tools from an approved server can run automatically.” The allowlist is configured in team/admin MCP configuration; the documentation does not define a project-level approval setting, so `init` does not add one.
- https://cursor.com/docs/mcp — `type` is required for STDIO servers and its value is `"stdio"`; `command` is also required and `args` is optional (STDIO server configuration). The page currently redirects to https://docs.grok.com/build/agents-window/mcp.
- The current official page does not specify a process `cwd` field or state the exact working directory used for a stdio child. The config omits an undocumented `cwd`; the server is expected to inherit Cursor's project launch context.
