import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { safeProjectPath } from "../../install/safe-project-path";
import { mergeHooksJson, removeHooksJsonCommand } from "../merge-json";
import type {
	AgentAdapter,
	HookEvent,
	HookRequest,
	HookResult,
} from "../types";

export function hooksAdapter(options: {
	id: AgentAdapter["id"];
	configPath: string;
	mcpConfigPath: string;
	mcpConfigFormat: AgentAdapter["mcpConfigFormat"];
	level: AgentAdapter["level"];
	events: Partial<Record<HookEvent, [string, string]>>;
	parse(event: HookEvent, value: unknown): HookRequest;
	respond(
		event: HookEvent,
		result: HookResult,
	): { stdout: string; exitCode: number };
}): AgentAdapter {
	const claudeReadOnlyMcpTools = [
		"list_components",
		"get_component",
		"find_component",
		"get_rules",
		"check_file",
	].map((tool) => `mcp__forge614-design__${tool}`);
	return {
		...options,
		async detect(cwd, home) {
			const directory = options.configPath.split("/")[0] ?? ".";
			return (
				(await exists(join(cwd, directory))) ||
				(await exists(join(home, directory)))
			);
		},
		async install(cwd, hookCommand) {
			const abs = await safeProjectPath(cwd, options.configPath);
			let existing: string | null = null;
			try {
				existing = await readFile(abs, "utf8");
			} catch (error) {
				if (!isMissing(error)) throw error;
			}
			const ours: Record<string, unknown> = {
				...(options.id === "cursor" ? { version: 1 } : {}),
				hooks: {},
				...(options.id === "claude-code"
					? { permissions: { allow: claudeReadOnlyMcpTools } }
					: {}),
			};
			for (const [event, [name, matcher]] of Object.entries(options.events)) {
				const command = `${hookCommand} hook ${options.id} ${event}`;
				const handler =
					options.id === "claude-code"
						? { type: "command", command }
						: { command };
				const group =
					options.id === "claude-code"
						? { matcher, hooks: [handler] }
						: options.id === "codex"
							? {
									...(matcher ? { matcher } : {}),
									hooks: [{ type: "command", command }],
								}
							: { ...(matcher ? { matcher } : {}), command };
				const existingGroups = (ours.hooks as Record<string, unknown>)[name];
				(ours.hooks as Record<string, unknown>)[name] = [
					...(Array.isArray(existingGroups) ? existingGroups : []),
					group,
				];
			}
			const content = mergeHooksJson(existing, ours);
			await mkdir(dirname(abs), { recursive: true });
			await writeFile(abs, content, "utf8");
		},
		async uninstall(cwd, hookCommand = "forge614-design", original = null) {
			const abs = await safeProjectPath(cwd, options.configPath);
			try {
				const current = await readFile(abs, "utf8");
				let next = removeHooksJsonCommand(
					current,
					`${hookCommand} hook ${options.id} `,
					options.id === "claude-code" ? claudeReadOnlyMcpTools : [],
					options.id === "claude-code" && original !== null
						? claudeReadOnlyMcpTools.filter((rule) => {
								const value = JSON.parse(original) as Record<string, unknown>;
								const permissions = value.permissions as
									| Record<string, unknown>
									| undefined;
								return (
									Array.isArray(permissions?.allow) &&
									permissions.allow.includes(rule)
								);
							})
						: [],
				);
				if (next !== null && original !== null && options.id === "cursor") {
					const before = JSON.parse(original) as Record<string, unknown>;
					const after = JSON.parse(next) as Record<string, unknown>;
					if (!("version" in before) && after.version === 1) {
						delete after.version;
						next = `${JSON.stringify(after, null, 2)}\n`;
					}
				}
				if (next === null) {
					if (original === null) await rm(abs);
					else await writeFile(abs, original, "utf8");
				} else if (original !== null && equivalentJson(next, original))
					await writeFile(abs, original, "utf8");
				else await writeFile(abs, next, "utf8");
			} catch (error) {
				if (!isMissing(error)) throw error;
			}
		},
		parse: options.parse,
		respond: options.respond,
	};
}
function equivalentJson(left: string, right: string): boolean {
	try {
		return (
			JSON.stringify(JSON.parse(left)) === JSON.stringify(JSON.parse(right))
		);
	} catch {
		return false;
	}
}
async function exists(path: string): Promise<boolean> {
	try {
		await access(path);
		return true;
	} catch {
		return false;
	}
}
function isMissing(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		error.code === "ENOENT"
	);
}
