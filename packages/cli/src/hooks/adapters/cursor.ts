import type {
	AgentAdapter,
	HookEvent,
	HookRequest,
	HookResult,
} from "../types";
import { hooksAdapter } from "./shared";

export const cursorAdapter: AgentAdapter = hooksAdapter({
	id: "cursor",
	configPath: ".cursor/hooks.json",
	mcpConfigPath: ".cursor/mcp.json",
	mcpConfigFormat: "json",
	level: "before",
	events: {
		"pre-edit": ["preToolUse", "Write|Delete"],
		"post-edit": ["postToolUse", "Write|Delete"],
		stop: ["stop", ""],
	},
	parse(event: HookEvent, value: unknown): HookRequest {
		const input = record(value);
		if (event === "stop")
			return {
				kind: "stop",
				sessionId: string(input.conversation_id),
				status: string(input.status),
			};
		const tool = record(input.tool_input);
		const path = [tool.file_path, tool.path, tool.target_file].find(
			(value) => typeof value === "string",
		);
		const content = [tool.content, tool.contents, tool.file_text].find(
			(value) => typeof value === "string",
		);
		return {
			kind: "edit",
			path: string(path) ?? "",
			resultingContent: string(content) ?? null,
			checkProjectOnStop: typeof path !== "string",
			skipContentCheck: typeof path !== "string" || typeof content !== "string",
			sessionId: string(input.conversation_id),
		};
	},
	respond(event: HookEvent, result: HookResult) {
		if (event === "pre-edit" && !result.allowed)
			return {
				stdout: JSON.stringify({
					permission: "deny",
					user_message: result.message,
					agent_message: result.message,
				}),
				exitCode: 0,
			};
		if (event === "post-edit" && !result.allowed)
			return {
				stdout: JSON.stringify({ additional_context: result.message }),
				exitCode: 0,
			};
		if (event === "stop" && !result.allowed)
			return {
				stdout: JSON.stringify({ followup_message: result.message }),
				exitCode: 0,
			};
		return event === "pre-edit"
			? { stdout: JSON.stringify({ permission: "ask" }), exitCode: 0 }
			: { stdout: "{}", exitCode: 0 };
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
