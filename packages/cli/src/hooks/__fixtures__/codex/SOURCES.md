Fixtures were transcribed from the official Codex hooks reference:

- https://developers.openai.com/codex/hooks (hooks.json format, PreToolUse/apply_patch, Stop stdin/output and `/hooks` trust review; accessed 2026-12-15).

The Stop reference says `decision: "block"` creates a continuation prompt; the common `systemMessage` is surfaced as a UI/event-stream warning. The fourth-stop notice uses `systemMessage` alone, with no continuation decision, so Codex can finish the turn. Exit 0 with no output is successful. Hooks can also be disabled or supplemented through `config.toml`; the project `.codex/config.toml` is protected. Administrators can disable or supply managed hooks through `requirements.toml`, but the reference does not assign that file a project-relative path. The project-relative `.codex/requirements.toml` and `requirements.toml` paths are protected conservatively.

Codex publishes the apply-patch grammar in its official parser source: https://github.com/openai/codex/blob/main/codex-rs/apply-patch/src/parser.rs. It defines Add/Update/Delete/Move headers and prefixed hunk lines, and says its lenient parser permits leading/trailing whitespace around patch markers. Header paths are trimmed consistently; `\r` is stripped before parsing. Its grammar has no standalone empty hunk line, but this hook treats one as empty context as required by the review.
