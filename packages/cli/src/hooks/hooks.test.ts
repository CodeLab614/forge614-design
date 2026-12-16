import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { initTheme } from "../install/init";
import { makeTestRegistry } from "../install/test-registry";
import { mergeHooksJson } from "./merge-json";
import { applyCodexPatch, codexPatchHeaders } from "./patch";
import { runHook } from "./run";

let registry: Awaited<ReturnType<typeof makeTestRegistry>>;
const roots: string[] = [];
const stateRoot = mkdtempSync(join(tmpdir(), "forge614-hooks-state-"));
const originalStateDirectory = process.env.FORGE614_DESIGN_STATE_DIR;
process.env.FORGE614_DESIGN_STATE_DIR = stateRoot;
beforeAll(async () => {
	registry = await makeTestRegistry();
}, 120_000);
afterAll(async () => {
	await registry?.cleanup();
	await Promise.all(
		roots.map((path) => rm(path, { recursive: true, force: true })),
	);
	if (originalStateDirectory === undefined)
		delete process.env.FORGE614_DESIGN_STATE_DIR;
	else process.env.FORGE614_DESIGN_STATE_DIR = originalStateDirectory;
	await rm(stateRoot, { recursive: true, force: true });
});
async function project() {
	const cwd = mkdtempSync(join(tmpdir(), "forge614-hooks-"));
	roots.push(cwd);
	mkdirSync(join(cwd, "src/styles"), { recursive: true });
	writeFileSync(
		join(cwd, "src/styles/tailwind.css"),
		'@import "tailwindcss";\n',
	);
	writeFileSync(
		join(cwd, "components.json"),
		JSON.stringify({
			tailwind: { css: "src/styles/tailwind.css" },
			aliases: { components: "@/components", utils: "@/lib/utils" },
		}),
	);
	writeFileSync(
		join(cwd, "tsconfig.json"),
		JSON.stringify({
			compilerOptions: { baseUrl: ".", paths: { "@/*": ["src/*"] } },
		}),
	);
	await initTheme({
		cwd,
		theme: "lienzo",
		registry: registry.root,
		agents: [],
		hookCommand: "forge614-design",
	});
	return cwd;
}

describe("hook adapters", () => {
	it("stores hook state under FORGE614_DESIGN_STATE_DIR", async () => {
		const cwd = await project();
		await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				session_id: "state-dir-test",
				tool_name: "Write",
				tool_input: { file_path: "src/page.tsx", content: "<div />" },
			}),
			cwd,
		);
		expect(readdirSync(stateRoot).length).toBeGreaterThan(0);
	});
	it("claude pre-edit denies a Write with border-2 and lists the suggestion", async () => {
		const cwd = await project();
		const r = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: {
					file_path: "src/page.tsx",
					content: '<div className="border-2" />',
				},
			}),
			cwd,
		);
		expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision).toBe(
			"deny",
		);
		expect(r.stdout).toContain("Suggestion:");
	});
	it("claude pre-edit allows a clean Edit", async () => {
		const cwd = await project();
		writeFileSync(join(cwd, "src/page.tsx"), "const page = 'old';");
		const r = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Edit",
				tool_input: {
					file_path: "src/page.tsx",
					old_string: "old",
					new_string: "new",
				},
			}),
			cwd,
		);
		expect(r.stdout).toBe("");
	});
	it("Edit with old_string not found is allowed", async () => {
		const cwd = await project();
		writeFileSync(join(cwd, "src/page.tsx"), "const page = 'old';");
		const r = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Edit",
				tool_input: {
					file_path: "src/page.tsx",
					old_string: "absent",
					new_string: "border-2",
				},
			}),
			cwd,
		);
		expect(r.stdout).toBe("");
	});
	it("Write of a new file is verified", async () => {
		const cwd = await project();
		const r = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: {
					file_path: "fresh.tsx",
					content: '<div className="border-2" />',
				},
			}),
			cwd,
		);
		expect(r.stdout).toContain("deny");
	});
	it("editing forge614-design.lock is denied", async () => {
		const cwd = await project();
		const r = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: { file_path: "forge614-design.lock", content: "{}" },
			}),
			cwd,
		);
		expect(r.stdout).toContain("deny");
	});
	it("editing .claude/settings.json is denied", async () => {
		const cwd = await project();
		const r = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: { file_path: ".claude/settings.json", content: "{}" },
			}),
			cwd,
		);
		expect(r.stdout).toContain("deny");
	});
	it("editing agent hook override settings is denied", async () => {
		const cwd = await project();
		for (const file_path of [
			".claude/settings.local.json",
			".codex/config.toml",
			".codex/requirements.toml",
			"requirements.toml",
		]) {
			const r = await runHook(
				"codex",
				"pre-edit",
				JSON.stringify({
					tool_name: "Write",
					tool_input: { file_path, content: "{}" },
				}),
				cwd,
			);
			expect(r.stdout).toContain("deny");
		}
	});
	it("codex apply_patch is checked in memory", async () => {
		const cwd = await project();
		const command =
			'*** Begin Patch\n*** Add File: src/new.tsx\n+<div className="border-2" />\n*** End Patch';
		const r = await runHook(
			"codex",
			"pre-edit",
			JSON.stringify({ tool_name: "apply_patch", tool_input: { command } }),
			cwd,
		);
		expect(r.stdout).toContain("deny");
	});
	it("Codex post-edit apply_patch reads each target file from disk", async () => {
		const cwd = await project();
		writeFileSync(join(cwd, "src/updated.tsx"), '<div className="border-2" />');
		const result = await runHook(
			"codex",
			"post-edit",
			JSON.stringify({
				tool_name: "apply_patch",
				session_id: "codex-post-patch",
				tool_input: {
					command:
						'*** Begin Patch\n*** Update File: src/updated.tsx\n@@\n+<div className="border-2" />\n*** End Patch',
				},
			}),
			cwd,
		);
		expect(result.stdout).toContain("additionalContext");
		expect(result.stdout).toContain("src/updated.tsx");
		expect(result.stderr ?? "").not.toContain("EISDIR");
	});
	it("cursor preToolUse denies and postToolUse reports violations", async () => {
		const cwd = await project();
		const denied = await runHook(
			"cursor",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: {
					file_path: "src/page.tsx",
					content: '<div className="border-2" />',
				},
			}),
			cwd,
		);
		expect(JSON.parse(denied.stdout).permission).toBe("deny");
		writeFileSync(join(cwd, "src/page.tsx"), '<div className="border-2" />');
		const r = await runHook(
			"cursor",
			"post-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: { file_path: "src/page.tsx" },
				conversation_id: "cursor-post",
			}),
			cwd,
		);
		expect(JSON.parse(r.stdout).additional_context).toContain("border");
	});
	it("allowed hook responses do not elevate the agent's existing permissions", async () => {
		const cwd = await project();
		const input = JSON.stringify({
			tool_name: "Write",
			tool_input: { file_path: "ok.tsx", content: "<div />" },
		});
		expect((await runHook("claude-code", "pre-edit", input, cwd)).stdout).toBe(
			"",
		);
		expect((await runHook("codex", "pre-edit", input, cwd)).stdout).toBe("");
		expect(
			JSON.parse((await runHook("cursor", "pre-edit", input, cwd)).stdout),
		).toMatchObject({ permission: "ask" });
	});
	it("stop blocks while violations remain and passes after the fix", async () => {
		const cwd = await project();
		writeFileSync(join(cwd, "src/page.tsx"), '<div className="border-2" />');
		await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				session_id: "s1",
				tool_name: "Write",
				tool_input: { file_path: "src/page.tsx", content: "<div />" },
			}),
			cwd,
		);
		const bad = await runHook(
			"claude-code",
			"stop",
			JSON.stringify({
				session_id: "s1",
				hook_event_name: "Stop",
				stop_hook_active: false,
			}),
			cwd,
		);
		expect(JSON.parse(bad.stdout).decision).toBe("block");
		writeFileSync(join(cwd, "src/page.tsx"), "<div />");
		const good = await runHook(
			"claude-code",
			"stop",
			JSON.stringify({
				session_id: "s1",
				hook_event_name: "Stop",
				stop_hook_active: false,
			}),
			cwd,
		);
		expect(good.stdout).toBe("");
	});
	it("mergeHooksJson keeps the user's own Stop hook", () => {
		const r = JSON.parse(
			mergeHooksJson(
				'{"hooks":{"Stop":[{"hooks":[{"type":"command","command":"mine"}]}]}}',
				{
					hooks: { Stop: [{ hooks: [{ type: "command", command: "ours" }] }] },
				},
			),
		);
		expect(JSON.stringify(r)).toContain("mine");
	});
	it("mergeHooksJson preserves deny rules and deduplicates our MCP permissions", () => {
		const ours = [
			"mcp__forge614-design__list_components",
			"mcp__forge614-design__get_component",
		];
		const merged = JSON.parse(
			mergeHooksJson(
				JSON.stringify({ permissions: { allow: [ours[0]], deny: ["Bash"] } }),
				{ permissions: { allow: ours } },
			),
		);
		expect(merged.permissions).toEqual({ allow: ours, deny: ["Bash"] });
	});
	it("mergeHooksJson refuses a non-array user permissions.allow", () => {
		expect(() =>
			mergeHooksJson('{"permissions":{"allow":"Bash"}}', {
				permissions: { allow: ["mcp__forge614-design__list_components"] },
			}),
		).toThrow(/permissions\.allow must be an array/i);
	});
	it("init aborts without writing anything when .claude/settings.json is invalid JSON", async () => {
		const cwd = await project();
		mkdirSync(join(cwd, ".claude"), { recursive: true });
		writeFileSync(join(cwd, ".claude/settings.json"), "{");
		const before = readFileSync(join(cwd, "AGENTS.md"), "utf8");
		await expect(
			initTheme({
				cwd,
				theme: "lienzo",
				registry: registry.root,
				agents: ["claude-code"],
				hookCommand: "forge614-design",
			}),
		).rejects.toThrow();
		expect(readFileSync(join(cwd, "AGENTS.md"), "utf8")).toBe(before);
	});
	it("doctor reports level per agent and flags a removed hook", async () => {
		const cwd = await project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: ["claude-code"],
			hookCommand: "forge614-design",
		});
		rmSync(join(cwd, ".claude/settings.json"));
		const { doctor } = await import("../doctor");
		const r = await doctor(cwd);
		expect(r.agents[0]).toMatchObject({
			id: "claude-code",
			level: "before",
			installed: false,
		});
		expect(r.issues.join(" ")).toContain(".claude/settings.json");
	});
	it("init --agent codex installs only codex hooks", async () => {
		const cwd = await project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: ["codex"],
			hookCommand: "forge614-design",
		});
		expect(readFileSync(join(cwd, ".codex/hooks.json"), "utf8")).toContain(
			"PreToolUse",
		);
		expect(() => readFileSync(join(cwd, ".claude/settings.json"))).toThrow();
	});
	it("init --agent cursor on an installed project adds cursor and leaves the rest untouched", async () => {
		const cwd = await project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: ["claude-code"],
			hookCommand: "forge614-design",
		});
		const before = readFileSync(join(cwd, ".claude/settings.json"), "utf8");
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: ["cursor"],
			hookCommand: "forge614-design",
		});
		expect(readFileSync(join(cwd, ".claude/settings.json"), "utf8")).toBe(
			before,
		);
		expect(readFileSync(join(cwd, ".cursor/hooks.json"), "utf8")).toContain(
			"preToolUse",
		);
	});
	it("init prints how to add forge614-design check to CI or pre-commit without writing it", async () => {
		const cwd = await project();
		const { runCli } = await import("../bin");
		const output: string[] = [];
		const original = console.log;
		console.log = (message?: unknown) => output.push(String(message ?? ""));
		try {
			await runCli(
				[
					"init",
					"lienzo",
					"--cwd",
					cwd,
					"--registry",
					registry.root,
					"--agent",
					"cursor",
					"--bin",
					"forge614-design",
				],
				{ installPackages: () => async () => {} },
			);
		} finally {
			console.log = original;
		}
		expect(output.join("\n")).toContain("forge614-design check");
		expect(() => readFileSync(join(cwd, ".github/workflows/ci.yml"))).toThrow();
	});
	it("remove after init with hooks restores all three hook files byte-for-byte or removes them", async () => {
		const { removeTheme } = await import("../install/remove");
		for (const existing of [true, false]) {
			const cwd = await project();
			const paths = [
				".claude/settings.json",
				".codex/hooks.json",
				".cursor/hooks.json",
			];
			const original =
				' {"hooks":{"Stop":[{"hooks":[{"type":"command","command":"mine"}]}]}}\r\n';
			if (existing)
				for (const path of paths) {
					mkdirSync(join(cwd, path.split("/")[0] ?? "."), { recursive: true });
					writeFileSync(join(cwd, path), original);
				}
			await initTheme({
				cwd,
				theme: "lienzo",
				registry: registry.root,
				agents: ["claude-code", "codex", "cursor"],
				hookCommand: "forge614-design",
			});
			await removeTheme(cwd, { yes: true });
			for (const path of paths) {
				if (existing)
					expect(readFileSync(join(cwd, path))).toEqual(Buffer.from(original));
				else expect(() => readFileSync(join(cwd, path))).toThrow();
			}
		}
	});
	it("stop checks only files touched in the session", async () => {
		const cwd = await project();
		writeFileSync(join(cwd, "src/other.tsx"), '<div className="border-2" />');
		const r = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				session_id: "s2",
				tool_name: "Write",
				tool_input: { file_path: "src/clean.tsx", content: "<div />" },
			}),
			cwd,
		);
		expect(r.stdout).toBe("");
		const stopped = await runHook(
			"claude-code",
			"stop",
			JSON.stringify({ session_id: "s2" }),
			cwd,
		);
		expect(stopped.stdout).toBe("");
	});
	it("AGENTS.md changes outside the managed block pass and managed block changes are denied", async () => {
		const cwd = await project();
		const original = readFileSync(join(cwd, "AGENTS.md"), "utf8");
		const outside = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: {
					file_path: "AGENTS.md",
					content: `# New heading\n${original}`,
				},
			}),
			cwd,
		);
		expect(outside.stdout).toBe("");
		const inside = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: {
					file_path: "AGENTS.md",
					content: original.replace(
						"Use only this theme's tokens",
						"Use any theme tokens",
					),
				},
			}),
			cwd,
		);
		expect(
			JSON.parse(inside.stdout).hookSpecificOutput.permissionDecision,
		).toBe("deny");
	});
	it("hook command emits documented Claude JSON and exit code in a subprocess", async () => {
		const cwd = await project();
		const { spawnSync } = await import("node:child_process");
		const result = spawnSync(
			"bun",
			[
				new URL("../bin.ts", import.meta.url).pathname,
				"hook",
				"claude-code",
				"pre-edit",
				"--cwd",
				cwd,
			],
			{
				cwd,
				input:
					'{"tool_name":"Write","tool_input":{"file_path":"x.tsx","content":"<div />"}}',
				encoding: "utf8",
			},
		);
		expect(result.status).toBe(0);
		expect(result.stdout).toBe("");
		const invoke = (event: string, input: string) =>
			spawnSync(
				"bun",
				[
					new URL("../bin.ts", import.meta.url).pathname,
					"hook",
					"claude-code",
					event,
					"--cwd",
					cwd,
				],
				{ cwd, input, encoding: "utf8" },
			);
		const denied = invoke(
			"pre-edit",
			'{"tool_name":"Write","tool_input":{"file_path":"x.tsx","content":"<div className=\\"border-2\\" />"}}',
		);
		expect(denied.status).toBe(0);
		expect(
			JSON.parse(denied.stdout).hookSpecificOutput.permissionDecision,
		).toBe("deny");
		const tracked = invoke(
			"pre-edit",
			'{"session_id":"subprocess","tool_name":"Write","tool_input":{"file_path":"x.tsx","content":"<div />"}}',
		);
		expect(tracked.status).toBe(0);
		writeFileSync(join(cwd, "x.tsx"), '<div className="border-2" />');
		const blocked = invoke("stop", '{"session_id":"subprocess"}');
		expect(blocked.status).toBe(0);
		expect(JSON.parse(blocked.stdout).decision).toBe("block");
	});
	it("Codex apply_patch denies protected deletions, moves, later protected files, and attributes later violations", async () => {
		const cwd = await project();
		writeFileSync(join(cwd, "src/a.tsx"), "<div />\n");
		const call = (command: string) =>
			runHook(
				"codex",
				"pre-edit",
				JSON.stringify({ tool_name: "apply_patch", tool_input: { command } }),
				cwd,
			);
		expect(
			(
				await call(
					"*** Begin Patch\n*** Delete File: forge614-design.lock\n*** End Patch",
				)
			).stdout,
		).toContain("deny");
		expect(
			(
				await call(
					"*** Begin Patch\n*** Update File: src/a.tsx\n*** Move to: .claude/settings.json\n@@\n-<div />\n+{}\n*** End Patch",
				)
			).stdout,
		).toContain("deny");
		expect(
			(
				await call(
					"*** Begin Patch\n*** Add File: src/a.tsx\n+<div />\n*** Delete File: .codex/hooks.json\n*** End Patch",
				)
			).stdout,
		).toContain("deny");
		expect(
			(
				await call(
					'*** Begin Patch\n*** Add File: src/a.tsx\n+<div />\n*** Add File: src/b.tsx\n+<div className="border-2" />\n*** End Patch',
				)
			).stdout,
		).toContain("src/b.tsx");
	});
	it("protected paths are case insensitive and symlinks are checked at their destinations", async () => {
		const { symlinkSync } = await import("node:fs");
		const cwd = await project();
		for (const file_path of [".CLAUDE/settings.json", "FORGE614-DESIGN.LOCK"]) {
			const r = await runHook(
				"claude-code",
				"pre-edit",
				JSON.stringify({
					tool_name: "Write",
					tool_input: { file_path, content: "{}" },
				}),
				cwd,
			);
			expect(r.stdout).toContain("deny");
		}
		symlinkSync(join(cwd, "forge614-design.lock"), join(cwd, "src/link.lock"));
		const protectedLink = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: { file_path: "src/link.lock", content: "{}" },
			}),
			cwd,
		);
		expect(protectedLink.stdout).toContain("deny");
		symlinkSync(
			join(cwd, "src/missing-target.tsx"),
			join(cwd, "src/dangling.tsx"),
		);
		const dangling = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: { file_path: "src/dangling.tsx", content: "<div />" },
			}),
			cwd,
		);
		expect(dangling.stdout).toContain("deny");
		symlinkSync(join(cwd, "src/page.tsx"), join(cwd, "src/alias.tsx"));
		const tsxLink = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: {
					file_path: "src/alias.tsx",
					content: '<div className="border-2" />',
				},
			}),
			cwd,
		);
		expect(tsxLink.stdout).toContain("deny");
	});
	it("Cursor denies protected files when route or content fields are unknown", async () => {
		const cwd = await project();
		for (const pathKey of ["file_path", "path", "target_file"])
			for (const contentKey of ["content", "contents", "file_text"]) {
				const r = await runHook(
					"cursor",
					"pre-edit",
					JSON.stringify({
						tool_name: "Write",
						tool_input: {
							[pathKey]: "forge614-design.lock",
							[contentKey]: "{}",
						},
					}),
					cwd,
				);
				expect(r.stdout).toContain("deny");
			}
		const routeOnly = await runHook(
			"cursor",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: { target_file: ".claude/settings.local.json" },
			}),
			cwd,
		);
		expect(routeOnly.stdout).toContain("deny");
		const deletion = await runHook(
			"cursor",
			"pre-edit",
			JSON.stringify({
				tool_name: "Delete",
				tool_input: { file_path: "forge614-design.lock" },
			}),
			cwd,
		);
		expect(deletion.stdout).toContain("deny");
		const missing = await runHook(
			"cursor",
			"pre-edit",
			JSON.stringify({
				conversation_id: "unknown-fields",
				tool_name: "Write",
				tool_input: { unknown_path: "x.tsx", text: "bad" },
			}),
			cwd,
		);
		expect(JSON.parse(missing.stdout)).toMatchObject({ permission: "ask" });
		expect(missing.stderr).toContain("undocumented");
		writeFileSync(
			join(cwd, "src/project-bad.tsx"),
			'<div className="border-2" />',
		);
		const stopped = await runHook(
			"cursor",
			"stop",
			JSON.stringify({
				conversation_id: "unknown-fields",
				status: "completed",
			}),
			cwd,
		);
		expect(stopped.stdout).toContain("followup_message");
	});
	it("all agents protect the project root when the event cwd is a subdirectory", async () => {
		const cwd = await project();
		const nested = join(cwd, "packages/app");
		mkdirSync(nested, { recursive: true });
		for (const agent of ["claude-code", "codex", "cursor"] as const) {
			const invoke = (file_path: string, content = "{}") =>
				runHook(
					agent,
					"pre-edit",
					JSON.stringify({
						cwd: nested,
						tool_name: "Write",
						tool_input: { file_path, content },
					}),
					nested,
				);
			expect((await invoke("../../forge614-design.lock")).stdout).toContain(
				"deny",
			);
			expect(
				(await invoke(join(cwd, ".claude/settings.json"))).stdout,
			).toContain("deny");
			expect(
				(
					await invoke(
						"../../src/root-page.tsx",
						'<div className="border-2" />',
					)
				).stdout,
			).toContain("deny");
		}
	});
	it("warns and allows hooks when no installed project lock exists", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "forge614-no-lock-"));
		roots.push(cwd);
		const result = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: { file_path: "x.tsx", content: "<div />" },
			}),
			cwd,
		);
		expect(result.stdout).toBe("");
		expect(result.stderr).toContain("forge614-design.lock");
	});
	it("keeps the stop limit across allowed edits and releases on the fourth stop", async () => {
		const cwd = await project();
		writeFileSync(join(cwd, "src/page.tsx"), '<div className="border-2" />');
		const input = JSON.stringify({
			session_id: "edit-between-stops",
			tool_name: "Write",
			tool_input: { file_path: "src/page.tsx", content: "<div />" },
		});
		await runHook("claude-code", "pre-edit", input, cwd);
		for (let index = 0; index < 3; index++) {
			const stop = await runHook(
				"claude-code",
				"stop",
				JSON.stringify({ session_id: "edit-between-stops" }),
				cwd,
			);
			expect(JSON.parse(stop.stdout).decision).toBe("block");
			await runHook("claude-code", "pre-edit", input, cwd);
		}
		const released = await runHook(
			"claude-code",
			"stop",
			JSON.stringify({ session_id: "edit-between-stops" }),
			cwd,
		);
		expect(released.stdout).toContain("systemMessage");
		expect(JSON.parse(released.stdout).decision).toBeUndefined();
	});
	it("caps stop blocks without a session id using the project root", async () => {
		const cwd = await project();
		writeFileSync(join(cwd, "src/page.tsx"), '<div className="border-2" />');
		for (let index = 0; index < 3; index++)
			expect(
				JSON.parse((await runHook("claude-code", "stop", "{}", cwd)).stdout)
					.decision,
			).toBe("block");
		const released = await runHook("claude-code", "stop", "{}", cwd);
		expect(JSON.parse(released.stdout).decision).toBeUndefined();
	});
	it("breaks a stale session lock", async () => {
		const { createHash } = await import("node:crypto");
		const { utimesSync } = await import("node:fs");
		const cwd = await project();
		const id = "stale-lock";
		const root = await import("node:fs/promises").then(({ realpath }) =>
			realpath(cwd),
		);
		const key = join(
			stateRoot,
			"forge614-design",
			createHash("sha256").update(root).digest("hex"),
			`${createHash("sha256").update(id).digest("hex")}.json.lock`,
		);
		const orphan = `${key}.orphan.lock`;
		mkdirSync(orphan, { recursive: true });
		mkdirSync(key, { recursive: true });
		const old = new Date(Date.now() - 6000);
		utimesSync(orphan, old, old);
		utimesSync(key, old, old);
		const result = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				session_id: id,
				tool_name: "Write",
				tool_input: { file_path: "src/page.tsx", content: "<div />" },
			}),
			cwd,
		);
		expect(result.stderr ?? "").not.toContain("timed out");
		expect(existsSync(key)).toBe(false);
		expect(existsSync(orphan)).toBe(false);
	});
	it("times out on a recent session lock but still checks the proposed theme", async () => {
		const { createHash } = await import("node:crypto");
		const cwd = await project();
		const id = "recent-lock";
		const root = await import("node:fs/promises").then(({ realpath }) =>
			realpath(cwd),
		);
		const key = join(
			stateRoot,
			"forge614-design",
			createHash("sha256").update(root).digest("hex"),
			`${createHash("sha256").update(id).digest("hex")}.json.lock`,
		);
		mkdirSync(key, { recursive: true });
		const started = Date.now();
		const result = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				session_id: id,
				tool_name: "Write",
				tool_input: { file_path: "src/page.tsx", content: "<div />" },
			}),
			cwd,
		);
		expect(Date.now() - started).toBeLessThan(2600);
		expect(result.stderr).toContain("timed out");
		expect(result.stdout).toBe("");
		const violation = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				session_id: id,
				tool_name: "Write",
				tool_input: {
					file_path: "src/page.tsx",
					content: '<div className="border-2" />',
				},
			}),
			cwd,
		);
		expect(
			JSON.parse(violation.stdout).hookSpecificOutput.permissionDecision,
		).toBe("deny");
	});
	it("Cursor returns a non-granting documented response when preToolUse allows", async () => {
		const cwd = await project();
		const allowed = await runHook(
			"cursor",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: { file_path: "clean.tsx", content: "<div />" },
			}),
			cwd,
		);
		expect(JSON.parse(allowed.stdout)).toMatchObject({ permission: "ask" });
	});
	it("Cursor checks every unknown string path field against protected paths", async () => {
		const cwd = await project();
		for (const field of ["relative_workspace_path", "filePath", "file"]) {
			const result = await runHook(
				"cursor",
				"pre-edit",
				JSON.stringify({
					tool_name: "Write",
					tool_input: { [field]: "forge614-design.lock", content: "{}" },
				}),
				cwd,
			);
			expect(result.stdout).toContain("deny");
		}
	});
	it("Edit replacement strings treat dollar tokens literally", async () => {
		const cwd = await project();
		writeFileSync(join(cwd, "src/page.tsx"), '<div className="ok" /> border-2');
		const result = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Edit",
				tool_input: {
					file_path: "src/page.tsx",
					old_string: 'className="ok"',
					new_string: 'className="$\'"',
				},
			}),
			cwd,
		);
		expect(result.stdout).toBe("");
	});
	it("post-edit folder paths do not emit EISDIR", async () => {
		const cwd = await project();
		mkdirSync(join(cwd, "src/folder"));
		const result = await runHook(
			"claude-code",
			"post-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: { file_path: "src/folder" },
				session_id: "folder-post",
			}),
			cwd,
		);
		expect(result.stderr ?? "").not.toContain("EISDIR");
	});
	it("Cursor hooks put version first and match Write and Delete", async () => {
		const cwd = await project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: ["cursor"],
			hookCommand: "forge614-design",
		});
		const source = readFileSync(join(cwd, ".cursor/hooks.json"), "utf8");
		expect(source.indexOf('"version"')).toBeLessThan(source.indexOf('"hooks"'));
		expect(source).toContain('"matcher": "Write|Delete"');
	});
	it("stop allows after three blocks with a visible warning and clean turns reset", async () => {
		const cwd = await project();
		const pre = (session_id: string) =>
			runHook(
				"claude-code",
				"pre-edit",
				JSON.stringify({
					session_id,
					tool_name: "Write",
					tool_input: { file_path: "src/page.tsx", content: "<div />" },
				}),
				cwd,
			);
		const stop = (session_id: string) =>
			runHook("claude-code", "stop", JSON.stringify({ session_id }), cwd);
		await pre("limit");
		writeFileSync(join(cwd, "src/page.tsx"), '<div className="border-2" />');
		for (let i = 0; i < 3; i++)
			expect(JSON.parse((await stop("limit")).stdout).decision).toBe("block");
		expect(JSON.parse((await stop("limit")).stdout).systemMessage).toContain(
			"CI is the final guarantee",
		);
		expect((await stop("limit")).stdout).toBe("");
		await pre("limit");
		expect(JSON.parse((await stop("limit")).stdout).decision).toBe("block");
		await pre("reset");
		writeFileSync(join(cwd, "src/page.tsx"), '<div className="border-2" />');
		await stop("reset");
		await stop("reset");
		writeFileSync(join(cwd, "src/page.tsx"), "<div />");
		await stop("reset");
		writeFileSync(join(cwd, "src/page.tsx"), '<div className="border-2" />');
		expect(JSON.parse((await stop("reset")).stdout).decision).toBe("block");
	});
	it("Codex stop releases after three blocks and a new edit begins another cycle", async () => {
		const cwd = await project();
		const stop = () =>
			runHook(
				"codex",
				"stop",
				JSON.stringify({ session_id: "codex-limit" }),
				cwd,
			);
		await runHook(
			"codex",
			"pre-edit",
			JSON.stringify({
				session_id: "codex-limit",
				tool_name: "Write",
				tool_input: { file_path: "src/release.tsx", content: "<div />" },
			}),
			cwd,
		);
		writeFileSync(join(cwd, "src/release.tsx"), '<div className="border-2" />');
		for (let index = 0; index < 3; index++)
			expect(JSON.parse((await stop()).stdout).decision).toBe("block");
		expect(JSON.parse((await stop()).stdout).systemMessage).toContain(
			"CI is the final guarantee",
		);
		expect((await stop()).stdout).toBe("");
		await runHook(
			"codex",
			"post-edit",
			JSON.stringify({
				session_id: "codex-limit",
				tool_name: "Write",
				tool_input: { file_path: "src/release.tsx", content: "<div />" },
			}),
			cwd,
		);
		writeFileSync(join(cwd, "src/release.tsx"), '<div className="border-2" />');
		expect(JSON.parse((await stop()).stdout).decision).toBe("block");
	});
	it("Cursor releases after three stop follow-ups, then a new edit starts a cycle", async () => {
		const cwd = await project();
		const pre = () =>
			runHook(
				"cursor",
				"pre-edit",
				JSON.stringify({
					conversation_id: "cursor-limit",
					tool_name: "Write",
					tool_input: { file_path: "src/cursor-limit.tsx", content: "<div />" },
				}),
				cwd,
			);
		const stop = () =>
			runHook(
				"cursor",
				"stop",
				JSON.stringify({
					conversation_id: "cursor-limit",
					status: "completed",
				}),
				cwd,
			);
		await pre();
		writeFileSync(
			join(cwd, "src/cursor-limit.tsx"),
			'<div className="border-2" />',
		);
		for (let index = 0; index < 3; index++)
			expect(JSON.parse((await stop()).stdout).followup_message).toContain(
				"border",
			);
		const fourth = await stop();
		expect(fourth.stdout).toBe("{}");
		expect(fourth.stderr).toContain("CI is the final guarantee");
		const fifth = await stop();
		expect(fifth.stdout).toBe("{}");
		expect(fifth.stderr).toBeUndefined();
		await pre();
		expect(JSON.parse((await stop()).stdout).followup_message).toContain(
			"border",
		);
	});
	it("Cursor aborted stop allows without checking violations", async () => {
		const cwd = await project();
		await runHook(
			"cursor",
			"pre-edit",
			JSON.stringify({
				conversation_id: "aborted",
				tool_name: "Write",
				tool_input: { file_path: "src/page.tsx", content: "<div />" },
			}),
			cwd,
		);
		writeFileSync(join(cwd, "src/page.tsx"), '<div className="border-2" />');
		expect(
			(
				await runHook(
					"cursor",
					"stop",
					JSON.stringify({
						conversation_id: "aborted",
						status: "aborted",
						loop_count: 0,
					}),
					cwd,
				)
			).stdout,
		).toBe("{}");
	});
	it("forty concurrent pre-edits retain their independent session state", async () => {
		const cwd = await project();
		await Promise.all(
			Array.from({ length: 40 }, (_, i) =>
				runHook(
					"claude-code",
					"pre-edit",
					JSON.stringify({
						session_id: `many-${i}`,
						tool_name: "Write",
						tool_input: { file_path: `src/${i}.tsx`, content: "<div />" },
					}),
					cwd,
				),
			),
		);
		for (let i = 0; i < 40; i++)
			writeFileSync(join(cwd, `src/${i}.tsx`), '<div className="border-2" />');
		const results = await Promise.all(
			Array.from({ length: 40 }, (_, i) =>
				runHook(
					"claude-code",
					"stop",
					JSON.stringify({ session_id: `many-${i}` }),
					cwd,
				),
			),
		);
		expect(
			results.every((r) => JSON.parse(r.stdout).decision === "block"),
		).toBe(true);
	});
	it("twenty-four simultaneous post-edit subprocesses retain every annotation", async () => {
		const cwd = await project();
		const { spawn } = await import("node:child_process");
		const invoke = (file_path: string) =>
			new Promise<void>((resolve, reject) => {
				const child = spawn(
					"bun",
					[
						new URL("../bin.ts", import.meta.url).pathname,
						"hook",
						"claude-code",
						"post-edit",
						"--cwd",
						cwd,
					],
					{ cwd, stdio: ["pipe", "ignore", "pipe"] },
				);
				let stderr = "";
				child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
					stderr += chunk;
				});
				child.on("error", reject);
				child.on("close", (code) =>
					code === 0 ? resolve() : reject(new Error(stderr)),
				);
				child.stdin.end(
					JSON.stringify({
						session_id: "shared-session",
						tool_name: "Write",
						tool_input: { file_path },
					}),
				);
			});
		await Promise.all(
			Array.from({ length: 24 }, (_, i) => {
				const file_path = `src/concurrent-${i}.tsx`;
				writeFileSync(join(cwd, file_path), '<div className="border-2" />');
				return invoke(file_path);
			}),
		);
		const stopped = await runHook(
			"claude-code",
			"stop",
			JSON.stringify({ session_id: "shared-session" }),
			cwd,
		);
		expect(JSON.parse(stopped.stdout).decision).toBe("block");
		expect(stopped.stdout.match(/src\/concurrent-/g)).toHaveLength(24);
	});
	it("Codex patch headers protect every file before applying fragile hunks", async () => {
		const cwd = await project();
		writeFileSync(
			join(cwd, "src/patch.tsx"),
			"<div />\r\n\r\n  <span />  \r\n",
		);
		const patches = [
			'*** Update File: src/patch.tsx\n@@\n <div />\n \n-  <span />  \n+  <span className="border-2" />  \n*** Delete File: forge614-design.lock',
			'  *** Update File:   src/patch.tsx  \n  @@\n  <div />\n   \n  -  <span />  \n  +  <span className="border-2" />  \n  *** Delete File: forge614-design.lock',
			"*** Update File: missing.tsx\n@@\n-old\n+new\n*** Delete File: forge614-design.lock",
		];
		for (const command of patches) {
			const result = await runHook(
				"codex",
				"pre-edit",
				JSON.stringify({ tool_name: "apply_patch", tool_input: { command } }),
				cwd,
			);
			expect(result.stdout).toContain("deny");
		}
	});
	it("Codex patch parser normalizes CRLF, empty context, trailing spaces, and header indentation", async () => {
		const cwd = await project();
		writeFileSync(
			join(cwd, "src/patch.tsx"),
			"<div />\r\n\r\n  <span />  \r\n",
		);
		const command =
			'*** Begin Patch\n  *** Update File:   src/patch.tsx  \n@@\n <div />\n \n-  <span />  \n+<span className="border-2" />  \n*** End Patch';
		const headers = codexPatchHeaders(command);
		expect(headers).toEqual([
			{ kind: "Update", from: "src/patch.tsx", to: "src/patch.tsx" },
		]);
		const [result] = (await applyCodexPatch(cwd, command, headers)) ?? [];
		expect(result?.content).toBe(
			'<div />\n\n<span className="border-2" />  \n',
		);
		const missing = await applyCodexPatch(
			cwd,
			"*** Begin Patch\n*** Update File: missing.tsx\n@@\n-old\n+new\n*** End Patch",
		);
		expect(missing?.[0]?.content).toBeNull();
	});
	it("unreadable apply_patch content warns or denies by file type and keeps project review", async () => {
		const cwd = await project();
		writeFileSync(join(cwd, "src/unreadable.tsx"), "<div />");
		const mismatched = await runHook(
			"codex",
			"pre-edit",
			JSON.stringify({
				session_id: "unreadable-patch",
				tool_name: "apply_patch",
				tool_input: {
					command:
						"*** Begin Patch\n*** Update File: src/unreadable.tsx\n@@\n-absent\n+new\n*** End Patch",
				},
			}),
			cwd,
		);
		expect(mismatched.stdout).toContain("deny");
		expect(mismatched.stdout).toContain("Could not calculate");
		const unknown = await runHook(
			"codex",
			"pre-edit",
			JSON.stringify({
				session_id: "unreadable-patch",
				tool_name: "apply_patch",
				tool_input: { command: "unrecognized patch input" },
			}),
			cwd,
		);
		expect(unknown.stdout).toBe("");
		expect(unknown.stderr).toContain("file headers");
		writeFileSync(
			join(cwd, "src/unreadable.tsx"),
			'<div className="border-2" />',
		);
		expect(
			JSON.parse(
				(
					await runHook(
						"codex",
						"stop",
						JSON.stringify({ session_id: "unreadable-patch" }),
						cwd,
					)
				).stdout,
			).decision,
		).toBe("block");
	});
	it("MultiEdit honors replace_all on each edit", async () => {
		const cwd = await project();
		writeFileSync(
			join(cwd, "src/page.tsx"),
			'<div className="border-2 border-2" />',
		);
		const r = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "MultiEdit",
				tool_input: {
					file_path: "src/page.tsx",
					edits: [
						{ old_string: "border-2", new_string: "p-page", replace_all: true },
						{ old_string: "p-page", new_string: "p-zero", replace_all: false },
					],
				},
			}),
			cwd,
		);
		expect(r.stdout).toBe("");
	});
	it("init repeated with Codex restores a missing original on remove", async () => {
		const { removeTheme } = await import("../install/remove");
		const cwd = await project();
		for (let i = 0; i < 2; i++)
			await initTheme({
				cwd,
				theme: "lienzo",
				registry: registry.root,
				agents: ["codex"],
				hookCommand: "forge614-design",
			});
		await removeTheme(cwd, { yes: true });
		expect(() => readFileSync(join(cwd, ".codex/hooks.json"))).toThrow();
	});
	it("repeated init with a different --bin updates hooks once and remains removable", async () => {
		const cwd = await project();
		const { runCli } = await import("../bin");
		for (const bin of ["old-bin", "new-bin"])
			await runCli(
				[
					"init",
					"lienzo",
					"--cwd",
					cwd,
					"--registry",
					registry.root,
					"--agent",
					"codex",
					"--bin",
					bin,
				],
				{ installPackages: () => async () => {} },
			);
		const lock = JSON.parse(
			readFileSync(join(cwd, "forge614-design.lock"), "utf8"),
		);
		expect(lock.hookCommand).toBe("new-bin");
		const config = readFileSync(join(cwd, ".codex/hooks.json"), "utf8");
		expect(config.match(/new-bin hook codex/g)).toHaveLength(3);
		expect(config).not.toContain("old-bin hook codex");
		const { doctor } = await import("../doctor");
		expect((await doctor(cwd)).agents[0]?.installed).toBe(true);
		const { removeTheme } = await import("../install/remove");
		await removeTheme(cwd, { yes: true });
		expect(existsSync(join(cwd, ".codex/hooks.json"))).toBe(false);
	});
	it("remove deletes only empty hook directories created through an aliased tmpdir", async () => {
		const { removeTheme } = await import("../install/remove");
		const cwd = await project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: ["claude-code", "codex", "cursor"],
			hookCommand: "forge614-design",
		});
		await removeTheme(cwd, { yes: true });
		for (const directory of [".claude", ".codex", ".cursor"])
			expect(existsSync(join(cwd, directory))).toBe(false);
	});
	it("remove keeps a user Stop hook added after init", async () => {
		const { removeTheme } = await import("../install/remove");
		const cwd = await project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: ["codex"],
			hookCommand: "forge614-design",
		});
		const file = join(cwd, ".codex/hooks.json");
		const config = JSON.parse(readFileSync(file, "utf8"));
		config.hooks.Stop.push({
			hooks: [{ type: "command", command: "user-stop" }],
		});
		writeFileSync(file, JSON.stringify(config));
		await removeTheme(cwd, { yes: true });
		expect(readFileSync(file, "utf8")).toContain("user-stop");
	});
	it("doctor fingerprints hook events and options", async () => {
		const cwd = await project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: ["codex"],
			hookCommand: "forge614-design",
		});
		const file = join(cwd, ".codex/hooks.json");
		const config = JSON.parse(readFileSync(file, "utf8"));
		config.hooks.PreToolUse[0].matcher = "Write";
		writeFileSync(file, JSON.stringify(config));
		const { doctor } = await import("../doctor");
		expect((await doctor(cwd)).agents[0]?.installed).toBe(false);
	});
	it("denied pre-edits are not added to the stop session", async () => {
		const cwd = await project();
		await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				session_id: "denied",
				tool_name: "Write",
				tool_input: {
					file_path: "src/page.tsx",
					content: '<div className="border-2" />',
				},
			}),
			cwd,
		);
		writeFileSync(join(cwd, "src/page.tsx"), '<div className="border-2" />');
		expect(
			(
				await runHook(
					"claude-code",
					"stop",
					JSON.stringify({ session_id: "denied" }),
					cwd,
				)
			).stdout,
		).toBe("");
	});
	it("state directory has private permissions and prunes sessions older than seven days", async () => {
		const { createHash } = await import("node:crypto");
		const { stat } = await import("node:fs/promises");
		const cwd = await project();
		const root = await import("node:fs/promises").then(({ realpath }) =>
			realpath(cwd),
		);
		const dir = join(
			stateRoot,
			"forge614-design",
			createHash("sha256").update(root).digest("hex"),
		);
		await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				session_id: "fresh",
				tool_name: "Write",
				tool_input: { file_path: "src/page.tsx", content: "<div />" },
			}),
			cwd,
		);
		expect((await stat(dir)).mode & 0o777).toBe(0o700);
		const stale = join(
			dir,
			`${createHash("sha256").update("stale").digest("hex")}.json`,
		);
		writeFileSync(
			stale,
			JSON.stringify({
				files: [],
				consecutiveBlocks: 0,
				updatedAt: Date.now() - 8 * 24 * 60 * 60 * 1000,
			}),
		);
		await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				session_id: "newer",
				tool_name: "Write",
				tool_input: { file_path: "src/other.tsx", content: "<div />" },
			}),
			cwd,
		);
		expect(() => readFileSync(stale)).toThrow();
	});
	it("missing check context allows with a stderr reason", async () => {
		const cwd = await project();
		rmSync(join(cwd, "forge614-design.lock"));
		const result = await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: {
					file_path: "src/page.tsx",
					content: '<div className="border-2" />',
				},
			}),
			cwd,
		);
		expect(result.stdout).toBe("");
		expect(result.stderr).toContain("forge614-design.lock was not found");
	});
	it("runHook pre-edit on a 600-line file < 1000 ms", async () => {
		const cwd = await project();
		const content = Array.from(
			{ length: 600 },
			() => '<div className="p-2" />',
		).join("\n");
		const start = performance.now();
		await runHook(
			"claude-code",
			"pre-edit",
			JSON.stringify({
				tool_name: "Write",
				tool_input: { file_path: "large.tsx", content },
			}),
			cwd,
		);
		const elapsed = performance.now() - start;
		expect(elapsed).toBeLessThan(1000);
	});
});
