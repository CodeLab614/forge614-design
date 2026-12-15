Fixtures were transcribed from the official Claude Code hooks reference:

- https://code.claude.com/docs/en/hooks (PreToolUse Write/Edit inputs, Stop input, command hook stdin and JSON decision output; accessed 2026-12-15).

The current Stop behavior is documented in the same reference: `decision: "block"` prevents Claude from stopping, and `hookSpecificOutput.additionalContext` keeps the conversation going. The fourth-stop notice therefore uses the common `systemMessage` warning, while omitting `decision` allows the normal stop. A synchronous Stop hook's `systemMessage` is surfaced as a warning; it does not request continuation. The same reference lists `.claude/settings.local.json` as a project hook scope and says a settings file can set `disableAllHooks: true`; both project settings paths are protected.
