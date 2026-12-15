import type {
	AgentAdapter,
	HookEvent,
	HookRequest,
	HookResult,
} from "../types";
import { hooksAdapter } from "./shared";

export const codexAdapter: AgentAdapter = hooksAdapter({
	id: "codex",
	configPath: ".codex/hooks.json",
	mcpConfigPath: ".codex/config.toml",
	mcpConfigFormat: "toml",
	level: "before",
	events: {
		"pre-edit": ["PreToolUse", "^(apply_patch|Edit|Write)$"],
		"post-edit": ["PostToolUse", "^(apply_patch|Edit|Write)$"],
		stop: ["Stop", ""],
	},
	parse(event: HookEvent, value: unknown): HookRequest {
		const input = record(value);
		const tool = record(input.tool_input);
		if (event === "stop")
			return {
				kind: "stop",
				sessionId: string(input.session_id),
			};
		const path = string(tool.file_path) ?? "";
		let resultingContent =
			event === "post-edit"
				? (string(tool.content) ?? string(input.content) ?? null)
				: null;
		if (event === "pre-edit" && input.tool_name === "Write")
			resultingContent = string(tool.content) ?? null;
		return {
			kind: "edit",
			path: path ?? "",
			resultingContent,
			sessionId: string(input.session_id),
		};
	},
	respond(event: HookEvent, result: HookResult) {
		if (event === "pre-edit" && !result.allowed)
			return {
				stdout: JSON.stringify({
					hookSpecificOutput: {
						hookEventName: "PreToolUse",
						permissionDecision: "deny",
						permissionDecisionReason: result.message,
					},
				}),
				exitCode: 0,
			};
		if (event === "post-edit" && !result.allowed)
			return {
				stdout: JSON.stringify({
					decision: "block",
					reason: result.message,
					hookSpecificOutput: {
						hookEventName: "PostToolUse",
						additionalContext: result.message,
					},
				}),
				exitCode: 0,
			};
		if (event === "stop" && !result.allowed)
			return {
				stdout: JSON.stringify({ decision: "block", reason: result.message }),
				exitCode: 0,
			};
		if (event === "stop" && result.allowed && result.message)
			return {
				stdout: JSON.stringify({ systemMessage: result.message }),
				exitCode: 0,
			};
		return { stdout: "", exitCode: 0 };
	},
});
function record(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null
		? (value as Record<string, unknown>)
		: {};
}
function string(value: unknown): string | undefined {
	return typeof value === "string" ? value : undefined;
}
