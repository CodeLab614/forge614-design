# MCP configuration sources

Checked on 2026-12-15.

## Claude Code

- https://code.claude.com/docs/en/mcp — “An `mcpServers` block written for another MCP client … uses the wrapper key and entry shape Claude Code reads” and example fields `command` and `args` (Add a server from an `mcpServers` JSON block).
- https://code.claude.com/docs/en/mcp — “Pending approval … a project-scoped server from `.mcp.json` that you haven’t approved yet”; run Claude interactively to review and approve it (Server status).
- https://code.claude.com/docs/en/mcp — “Claude Code sets `CLAUDE_PROJECT_DIR` in the spawned server’s environment”; the docs do not define a `.mcp.json` `cwd` property or explicitly state the spawned process working directory. The configuration omits `cwd` and uses the client's project launch context.

## Codex

- https://learn.chatgpt.com/docs/extend/mcp?surface=cli — “Configure each MCP server with a `[mcp_servers.<server-name>]` table”; `command` is required, `args` and `cwd` are optional (STDIO servers).
- https://learn.chatgpt.com/docs/config-file/config-advanced — “Codex loads project-scoped config files only when the project is trusted”; untrusted projects skip project `.codex/` layers.
- `cwd` is optional and documented as the working directory from which to start the server. It is omitted to avoid writing machine-specific absolute paths; Codex uses its inherited launch context.

## Cursor

- https://cursor.com/docs/context/mcp — “type” is required for STDIO servers and its value is `"stdio"`; `command` is also required and `args` is optional (STDIO server configuration). The page redirects (308) to https://docs.grok.com/build/agents-window/mcp.
- https://cursor.com/docs/context/mcp — create `.cursor/mcp.json` for project-specific tools (Configuration locations); local STDIO entries use `command` and optional `args`.
- The current official page does not specify a process `cwd` field or state the exact working directory used for a stdio child. The config omits an undocumented `cwd`; the server is expected to inherit Cursor's project launch context.
