import type { Violation } from "../check/types";
import type { AgentId } from "../lock";

export type HookEvent = "pre-edit" | "post-edit" | "stop";
export type HookRequest =
	| {
			kind: "edit";
			path: string;
			resultingContent: string | null;
			sessionId?: string;
			patchFiles?: Array<{
				from: string;
				to: string;
				content: string | null;
				unreadable?: boolean;
			}>;
			checkProjectOnStop?: boolean;
			skipContentCheck?: boolean;
	  }
	| {
			kind: "stop";
			sessionId?: string;
			status?: string;
	  };
export type HookResult =
	| { allowed: true; violations?: never; message?: string }
	| {
			allowed: false;
			violations?: Violation[];
			message?: string;
	  };
export interface AgentAdapter {
	id: AgentId;
	configPath: string;
	mcpConfigPath: string;
	mcpConfigFormat: "json" | "toml";
	level: "before" | "after" | "stop";
	detect(cwd: string, home: string): Promise<boolean>;
	install(cwd: string, hookCommand: string): Promise<void>;
	uninstall(
		cwd: string,
		hookCommand?: string,
		original?: string | null,
	): Promise<void>;
	parse(event: HookEvent, stdin: unknown): HookRequest;
	respond(
		event: HookEvent,
		result: HookResult,
	): { stdout: string; exitCode: number };
}
