import { spawnSync } from "node:child_process";
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeTestRegistry } from "../src/install/test-registry";

const repositoryRoot = resolve(import.meta.dirname, "../../..");
const cliPath = join(repositoryRoot, "packages/cli/src/bin.ts");
const agents = ["claude-code", "codex", "cursor"] as const;
let registry: Awaited<ReturnType<typeof makeTestRegistry>>;
const temporaryRoots: string[] = [];

beforeAll(async () => {
	registry = await makeTestRegistry();
}, 30_000);

afterAll(async () => {
	if (registry) await registry.cleanup();
	for (const path of temporaryRoots)
		rmSync(path, { recursive: true, force: true });
});

it("keeps the Next.js and Vite fixtures out of Bun and Turbo workspaces", () => {
	const bunPackages = spawnSync("bun", ["pm", "ls"], {
		cwd: repositoryRoot,
		encoding: "utf8",
		timeout: 10_000,
	});
	expect(bunPackages.status, bunPackages.stderr).toBe(0);
	expect(bunPackages.stdout).not.toContain("forge614-next-fixture");
	expect(bunPackages.stdout).not.toContain("forge614-vite-fixture");
	const lock = readFileSync(join(repositoryRoot, "bun.lock"), "utf8");
	expect(lock).not.toContain("forge614-next-fixture");
	expect(lock).not.toContain("forge614-vite-fixture");
	const turbo = spawnSync(
		"bun",
		["run", "turbo", "run", "build", "--dry=json"],
		{
			cwd: repositoryRoot,
			encoding: "utf8",
			timeout: 15_000,
			maxBuffer: 5 * 1024 * 1024,
		},
	);
	expect(turbo.status, turbo.stderr).toBe(0);
	const graph = JSON.parse(turbo.stdout) as { packages: string[] };
	expect(graph.packages).not.toContain("forge614-next-fixture");
	expect(graph.packages).not.toContain("forge614-vite-fixture");
});

describe.each([
	{
		name: "Next.js",
		directory: "next-app",
		stylesheet: "app/globals.css",
		source: "app",
	},
	{
		name: "Vite",
		directory: "vite-app",
		stylesheet: "src/index.css",
		source: "src",
	},
])("$name fixture", ({ directory, stylesheet, source }) => {
	it("installs, enforces, switches and removes the theme through bin.ts", () => {
		const fixture = join(repositoryRoot, "packages/cli/fixtures", directory);
		const cwd = mkdtempSync(join(tmpdir(), `forge614-e2e-${directory}-`));
		const fakeHome = mkdtempSync(
			join(tmpdir(), `forge614-e2e-home-${directory}-`),
		);
		temporaryRoots.push(cwd, fakeHome);
		cpSync(fixture, cwd, { recursive: true });
		if (directory === "vite-app") {
			const viteConfig = readFileSync(join(cwd, "vite.config.ts"), "utf8");
			expect(viteConfig).toContain(
				'alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) }',
			);
			expect(readFileSync(join(cwd, "src/vite-env.d.ts"), "utf8")).toContain(
				'/// <reference types="vite/client" />',
			);
		}
		const originalTree = readTree(cwd);
		const originalClaudeSettings = readFileSync(
			join(cwd, ".claude/settings.json"),
		);
		const originalAgents = readFileSync(join(cwd, "AGENTS.md"));
		const bin = `bun ${cliPath}`;

		const initialized = run(cwd, fakeHome, [
			"init",
			"lienzo",
			"--agent",
			"claude-code",
			"--agent",
			"codex",
			"--agent",
			"cursor",
			"-y",
			"--registry",
			registry.root,
			"--bin",
			bin,
		]);
		expect(initialized.status, initialized.stderr).toBe(0);
		const doctor = run(cwd, fakeHome, ["doctor"]);
		expect(doctor.status, doctor.stderr).toBe(0);
		expect(doctor.stdout).toContain("forge614-design is healthy.");
		assertAgentRegistrations(cwd);
		const claudeAfterInit = JSON.parse(
			readFileSync(join(cwd, ".claude/settings.json"), "utf8"),
		);
		const claudeOriginal = JSON.parse(originalClaudeSettings.toString("utf8"));
		expect(claudeAfterInit.hooks.UserPromptSubmit).toEqual(
			claudeOriginal.hooks.UserPromptSubmit,
		);
		expect(claudeAfterInit.hooks.UserPromptSubmit[0].hooks[0]).toEqual({
			type: "command",
			command: "printf user-hook",
		});
		const agentsAfterInit = readFileSync(join(cwd, "AGENTS.md"), "utf8");
		expect(agentsAfterInit).toContain("<!-- forge614-design:start -->");
		expect(agentsAfterInit).toContain("<!-- forge614-design:end -->");
		expect(agentsAfterInit.startsWith(originalAgents.toString("utf8"))).toBe(
			true,
		);
		expect(readFileSync(join(cwd, stylesheet), "utf8")).toMatch(
			/@import ".*lienzo\/tokens\.css";/,
		);

		const loginPath = join(cwd, source, "login.tsx");
		const loginSource = readFileSync(
			join(repositoryRoot, "packages/themes/lienzo/reference/login.tsx"),
			"utf8",
		).replaceAll("../components/", "@/components/lienzo/");
		writeFileSync(loginPath, loginSource);
		const loginCheck = run(cwd, fakeHome, ["check"]);
		expect(loginCheck.status, loginCheck.stderr).toBe(0);

		const badDirectory = join(cwd, "bad");
		const badPath = join(badDirectory, "border.tsx");
		mkdirSync(badDirectory);
		writeFileSync(
			badPath,
			'export const Bad = () => <div className="border-2 border-red-500" />;\n',
		);
		const badCheck = run(cwd, fakeHome, ["check"]);
		expect(badCheck.status).toBe(1);
		expect(badCheck.stderr).toContain("forbidden-utilities");
		expect(badCheck.stderr).not.toContain("unknown-token");

		for (const agent of agents) {
			const hook = run(
				cwd,
				fakeHome,
				["hook", agent, "pre-edit"],
				hookInput(agent, "Write"),
			);
			expect(hook.status, `${agent}: ${hook.stderr}`).toBe(0);
			const response = JSON.parse(hook.stdout);
			const denied =
				agent === "cursor"
					? response.permission === "deny"
					: response.hookSpecificOutput.permissionDecision === "deny";
			expect(denied, `${agent} hook response: ${hook.stdout}`).toBe(true);
			const reason =
				agent === "cursor"
					? response.user_message
					: response.hookSpecificOutput.permissionDecisionReason;
			expect(reason, JSON.stringify(response)).toContain("border-2");
		}
		const applyPatch = run(
			cwd,
			fakeHome,
			["hook", "codex", "pre-edit"],
			hookInput("codex", "apply_patch"),
		);
		expect(applyPatch.status).toBe(0);
		expect(
			JSON.parse(applyPatch.stdout).hookSpecificOutput.permissionDecision,
		).toBe("deny");
		expect(
			JSON.parse(applyPatch.stdout).hookSpecificOutput.permissionDecisionReason,
		).toContain("border-2");

		const buttonRelativePath =
			directory === "next-app"
				? "components/lienzo/button.tsx"
				: "src/components/lienzo/button.tsx";
		const buttonPath = join(cwd, buttonRelativePath);
		const customButton = `${readFileSync(buttonPath, "utf8")}\n// local customization\n`;
		writeFileSync(buttonPath, customButton);
		const status = run(cwd, fakeHome, ["status"]);
		expect(status.status).toBe(0);
		expect(status.stdout.split(/\r?\n/)).toContain(
			`Customized: ${buttonRelativePath}`,
		);
		rmSync(badDirectory, { recursive: true, force: true });
		const cleanAppCheck = run(cwd, fakeHome, ["check"]);
		expect(cleanAppCheck.status, cleanAppCheck.stderr).toBe(0);

		const switched = run(cwd, fakeHome, [
			"init",
			"lienzo-alt",
			"-y",
			"--registry",
			registry.root,
			"--bin",
			bin,
		]);
		expect(switched.status, switched.stderr).toBe(0);
		expect(readFileSync(buttonPath, "utf8")).toBe(customButton);
		const altLock = JSON.parse(
			readFileSync(join(cwd, "forge614-design.lock"), "utf8"),
		);
		expect(altLock.theme).toBe("lienzo-alt");
		expect(Object.keys(altLock.retained)).toContain(buttonRelativePath);
		for (const slug of ["button", "input", "card", "segmented", "dialog"]) {
			const componentPath =
				directory === "next-app"
					? `components/lienzo-alt/${slug}.tsx`
					: `src/components/lienzo-alt/${slug}.tsx`;
			const registryComponent = readFileSync(
				join(registry.root, `component/lienzo-alt/${slug}.json`),
				"utf8",
			);
			const expected = JSON.parse(registryComponent).files.find(
				(file: { target: string }) => file.target.endsWith(`/${slug}.tsx`),
			).content;
			expect(readFileSync(join(cwd, componentPath), "utf8")).toBe(expected);
			expect(Object.keys(altLock.files)).toContain(componentPath);
		}

		// These are deliberate test artifacts, so remove them before checking restoration.
		rmSync(loginPath, { force: true });
		const removed = run(cwd, fakeHome, ["remove", "-y"]);
		expect(removed.status, removed.stderr).toBe(0);
		expect(readFileSync(buttonPath, "utf8")).toBe(customButton);
		rmSync(
			join(cwd, directory === "next-app" ? "components" : "src/components"),
			{ recursive: true, force: true },
		);
		const actualTree = readTree(cwd);
		expect([...actualTree.entries()].sort()).toEqual(
			[...originalTree.entries()].sort(),
		);
	});
});

function run(cwd: string, fakeHome: string, args: string[], stdin?: unknown) {
	return spawnSync("bun", [cliPath, ...args], {
		cwd,
		encoding: "utf8",
		input: stdin === undefined ? undefined : JSON.stringify(stdin),
		timeout: 15_000,
		env: {
			...process.env,
			HOME: fakeHome,
			FORGE614_DESIGN_SKIP_PACKAGE_INSTALL: "1",
			FORGE614_DESIGN_STATE_DIR: join(fakeHome, "forge614-test-state"),
		},
	});
}

function hookInput(
	agent: (typeof agents)[number],
	toolName: "Write" | "apply_patch",
) {
	const path = "bad/border.tsx";
	const content =
		'export const Bad = () => <div className="border-2 border-red-500" />;';
	if (agent === "codex" && toolName === "apply_patch")
		return {
			tool_name: toolName,
			tool_input: {
				command: `*** Begin Patch\n*** Add File: ${path}\n+${content}\n*** End Patch`,
			},
		};
	return { tool_name: toolName, tool_input: { file_path: path, content } };
}

function assertAgentRegistrations(cwd: string) {
	const claude = JSON.parse(
		readFileSync(join(cwd, ".claude/settings.json"), "utf8"),
	);
	expect(claude.hooks.PreToolUse).toBeDefined();
	assertMcpCommand(readFileSync(join(cwd, ".mcp.json"), "utf8"));
	const codexHooks = JSON.parse(
		readFileSync(join(cwd, ".codex/hooks.json"), "utf8"),
	);
	expect(codexHooks.hooks.PreToolUse).toBeDefined();
	assertMcpCommand(readFileSync(join(cwd, ".codex/config.toml"), "utf8"));
	const cursorHooks = JSON.parse(
		readFileSync(join(cwd, ".cursor/hooks.json"), "utf8"),
	);
	expect(cursorHooks.hooks).toBeDefined();
	assertMcpCommand(readFileSync(join(cwd, ".cursor/mcp.json"), "utf8"));
	const command = `bun ${cliPath}`;
	for (const agent of agents) {
		const path =
			agent === "claude-code"
				? ".claude/settings.json"
				: agent === "codex"
					? ".codex/hooks.json"
					: ".cursor/hooks.json";
		const config = readFileSync(join(cwd, path), "utf8");
		for (const event of ["pre-edit", "post-edit", "stop"])
			expect(config).toContain(`${command} hook ${agent} ${event}`);
	}
}

function assertMcpCommand(config: string) {
	expect(config).toContain("forge614-design");
	expect(config).toContain(cliPath);
}

function readTree(root: string): Map<string, Buffer | "directory"> {
	const entries = readdirSync(root, { recursive: true, withFileTypes: true });
	const files = new Map<string, Buffer | "directory">();
	for (const entry of entries) {
		const absolute = join(entry.parentPath, entry.name);
		const path = relative(root, absolute).replaceAll("\\", "/");
		if (entry.isDirectory()) files.set(`${path}/`, "directory");
		else if (entry.isFile()) files.set(path, readFileSync(absolute));
	}
	return files;
}
