import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { doctor } from "../doctor";
import { splitCommand } from "../mcp/project-config";
import { initTheme } from "./init";
import { removeTheme } from "./remove";
import { makeTestRegistry } from "./test-registry";
import { updateTheme } from "./update";

let registry: Awaited<ReturnType<typeof makeTestRegistry>>;
const roots: string[] = [];

function makeProject(): string {
	const cwd = mkdtempSync(join(tmpdir(), "forge614-init-mcp-"));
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
	return cwd;
}

async function init(
	cwd: string,
	agents: Array<"claude-code" | "codex" | "cursor">,
	hookCommand = "npx forge614-design",
) {
	return initTheme({
		cwd,
		theme: "lienzo",
		registry: registry.root,
		agents,
		hookCommand,
		installPackages: async () => {},
	});
}

beforeAll(async () => {
	registry = await makeTestRegistry();
}, 120_000);
afterAll(async () => {
	await registry?.cleanup();
	await Promise.all(
		roots.map((path) => rm(path, { recursive: true, force: true })),
	);
});

describe("project MCP configuration", () => {
	it("registers Claude Code and preserves its existing servers", async () => {
		const cwd = makeProject();
		const file = join(cwd, ".mcp.json");
		const prior =
			'{\n  "mcpServers": {\n    "other": { "command": "other" }\n  },\n  "custom": true\n}\n';
		writeFileSync(file, prior);
		await init(cwd, ["claude-code"]);
		const parsed = JSON.parse(readFileSync(file, "utf8"));
		expect(parsed.mcpServers.other).toEqual({ command: "other" });
		expect(parsed.mcpServers["forge614-design"]).toMatchObject({
			command: "npx",
			args: ["forge614-design", "mcp"],
		});
		expect(parsed.custom).toBe(true);
	});

	it("registers Cursor and preserves its existing servers", async () => {
		const cwd = makeProject();
		mkdirSync(join(cwd, ".cursor"));
		const file = join(cwd, ".cursor/mcp.json");
		writeFileSync(
			file,
			'{"mcpServers":{"other":{"command":"other"}},"custom":1}\n',
		);
		await init(cwd, ["cursor"]);
		const parsed = JSON.parse(readFileSync(file, "utf8"));
		expect(parsed.mcpServers.other).toEqual({ command: "other" });
		expect(parsed.mcpServers["forge614-design"].args).toEqual([
			"forge614-design",
			"mcp",
		]);
		expect(parsed.mcpServers["forge614-design"].type).toBe("stdio");
		expect(parsed.custom).toBe(1);
	});

	it("adds a newly chosen agent to an already installed project", async () => {
		const cwd = makeProject();
		await init(cwd, []);
		await init(cwd, ["claude-code"]);
		const parsed = JSON.parse(readFileSync(join(cwd, ".mcp.json"), "utf8"));
		expect(parsed.mcpServers["forge614-design"]).toMatchObject({
			command: "npx",
			args: ["forge614-design", "mcp"],
		});
		expect(
			JSON.parse(readFileSync(join(cwd, ".claude/settings.json"), "utf8"))
				.hooks,
		).toBeDefined();
	});

	it("refuses a pre-existing JSON forge614-design server", async () => {
		const cwd = makeProject();
		const file = join(cwd, ".mcp.json");
		const prior = '{"mcpServers":{"forge614-design":{"command":"custom"}}}\n';
		writeFileSync(file, prior);
		await expect(init(cwd, ["claude-code"])).rejects.toThrow(
			/already defines MCP server forge614-design/i,
		);
		expect(readFileSync(file, "utf8")).toBe(prior);
		expect(existsSync(join(cwd, "forge614-design.lock"))).toBe(false);
	});

	it("appends Codex TOML markers while preserving all original bytes and CRLF", async () => {
		const cwd = makeProject();
		mkdirSync(join(cwd, ".codex"));
		const file = join(cwd, ".codex/config.toml");
		const prior = '# retained\r\nmodel = "gpt"\r\n';
		writeFileSync(file, prior);
		await init(cwd, ["codex"]);
		await init(cwd, ["codex"], '"/path with spaces/bin" --next');
		const installed = readFileSync(file, "utf8");
		expect(installed.slice(0, prior.length)).toBe(prior);
		expect(installed.match(/# forge614-design:start/g)).toHaveLength(1);
		expect(installed).toContain('command = "/path with spaces/bin"\r\n');
		expect(installed).toContain('args = ["--next", "mcp"]\r\n');
	});

	it.each([
		'[mcp_servers.forge614-design]\ncommand = "old"\n',
		'mcp_servers.forge614-design.command = "old"\n',
		'mcp_servers = { "forge614-design" = { command = "old" } }\n',
		'[mcp_servers]\n"forge614-design".command = "old"\n',
	])("refuses an externally defined Codex MCP server (%s)", async (prior) => {
		const cwd = makeProject();
		mkdirSync(join(cwd, ".codex"));
		const file = join(cwd, ".codex/config.toml");
		writeFileSync(file, prior);
		await expect(init(cwd, ["codex"])).rejects.toThrow(
			/forge614-design.*already|already.*forge614-design/i,
		);
		expect(readFileSync(file, "utf8")).toBe(prior);
		expect(existsSync(join(cwd, "forge614-design.lock"))).toBe(false);
	});

	it("rejects invalid Codex TOML before changing any project files", async () => {
		const cwd = makeProject();
		mkdirSync(join(cwd, ".codex"));
		const file = join(cwd, ".codex/config.toml");
		const prior = 'mcp_servers = ["unterminated"\n';
		writeFileSync(file, prior);
		await expect(init(cwd, ["codex"])).rejects.toThrow(
			/invalid TOML|TOML.*error/i,
		);
		expect(readFileSync(file, "utf8")).toBe(prior);
		expect(existsSync(join(cwd, "forge614-design.lock"))).toBe(false);
		expect(existsSync(join(cwd, "AGENTS.md"))).toBe(false);
	});

	it("rejects an inline mcp_servers table if adding our table would invalidate TOML", async () => {
		const cwd = makeProject();
		mkdirSync(join(cwd, ".codex"));
		const file = join(cwd, ".codex/config.toml");
		const prior = 'mcp_servers = { other = { command = "x" } }\n';
		writeFileSync(file, prior);
		await expect(init(cwd, ["codex"])).rejects.toThrow(
			/manually|by hand|a mano/i,
		);
		expect(readFileSync(file, "utf8")).toBe(prior);
		expect(existsSync(join(cwd, "forge614-design.lock"))).toBe(false);
	});

	it("rejects invalid MCP JSON before writing any project files", async () => {
		const cwd = makeProject();
		writeFileSync(join(cwd, ".mcp.json"), "{broken");
		await expect(init(cwd, ["claude-code"])).rejects.toThrow(/invalid JSON/i);
		expect(existsSync(join(cwd, "forge614-design.lock"))).toBe(false);
		expect(existsSync(join(cwd, "AGENTS.md"))).toBe(false);
		expect(existsSync(join(cwd, ".claude/settings.json"))).toBe(false);
	});

	it("is idempotent and tokenizes a quoted executable path", async () => {
		const cwd = makeProject();
		await init(cwd, ["claude-code"], '"/path with spaces/forge bin" --flag');
		const file = join(cwd, ".mcp.json");
		const first = readFileSync(file, "utf8");
		await init(cwd, ["claude-code"], '"/path with spaces/forge bin" --flag');
		const parsed = JSON.parse(readFileSync(file, "utf8"));
		expect(parsed.mcpServers["forge614-design"]).toMatchObject({
			command: "/path with spaces/forge bin",
			args: ["--flag", "mcp"],
		});
		expect(parsed.mcpServers["forge614-design"]).toBeDefined();
		expect(JSON.parse(first).mcpServers["forge614-design"]).toEqual(
			parsed.mcpServers["forge614-design"],
		);
	});

	it("keeps Windows backslashes when tokenizing an unquoted executable path", () => {
		expect(splitCommand("C:\\Program Files\\bun.exe x")).toEqual([
			"C:\\Program",
			"Files\\bun.exe",
			"x",
		]);
		expect(splitCommand('"C:\\Program Files\\bun.exe" x')).toEqual([
			"C:\\Program Files\\bun.exe",
			"x",
		]);
	});

	it("replaces only the Codex marker block on repeat init and updates its command", async () => {
		const cwd = makeProject();
		mkdirSync(join(cwd, ".codex"));
		const file = join(cwd, ".codex/config.toml");
		const prior = 'model = "gpt"\n';
		writeFileSync(file, prior);
		await init(cwd, ["codex"]);
		await init(cwd, ["codex"], '"/another path/bin" --new');
		const updated = readFileSync(file, "utf8");
		expect(updated.match(/# forge614-design:start/g)).toHaveLength(1);
		expect(updated.startsWith(prior)).toBe(true);
		expect(updated).toContain('command = "/another path/bin"');
		expect(updated).toContain('args = ["--new", "mcp"]');
	});

	it("keeps the MCP registration through update", async () => {
		const cwd = makeProject();
		await init(cwd, ["claude-code"]);
		const before = readFileSync(join(cwd, ".mcp.json"), "utf8");
		await updateTheme(cwd, {
			resolve: async () => "keep",
			registry: registry.root,
			installPackages: async () => {},
		});
		expect(readFileSync(join(cwd, ".mcp.json"), "utf8")).toBe(before);
	});

	it("restores all MCP config files exactly when untouched and preserves later user edits", async () => {
		const cwd = makeProject();
		const claudeFile = join(cwd, ".mcp.json");
		const cursorFile = join(cwd, ".cursor/mcp.json");
		const codexFile = join(cwd, ".codex/config.toml");
		const claudePrior = '{ "mcpServers": { "other": { "command": "x" } } }\n';
		const cursorPrior = '{"existing":true}\n';
		const codexPrior = 'model = "gpt"\r\n';
		writeFileSync(claudeFile, claudePrior);
		mkdirSync(join(cwd, ".cursor"));
		mkdirSync(join(cwd, ".codex"));
		writeFileSync(cursorFile, cursorPrior);
		writeFileSync(codexFile, codexPrior);
		await init(cwd, ["claude-code", "cursor", "codex"]);
		await removeTheme(cwd, { yes: true });
		expect(readFileSync(claudeFile, "utf8")).toBe(claudePrior);
		expect(readFileSync(cursorFile, "utf8")).toBe(cursorPrior);
		expect(readFileSync(codexFile, "utf8")).toBe(codexPrior);
	});

	it("restores created JSON and removes only the TOML managed block after user additions", async () => {
		const cwd = makeProject();
		await init(cwd, ["claude-code", "cursor", "codex"]);
		const cursor = JSON.parse(
			readFileSync(join(cwd, ".cursor/mcp.json"), "utf8"),
		);
		cursor.mcpServers.later = { command: "later" };
		writeFileSync(
			join(cwd, ".cursor/mcp.json"),
			`${JSON.stringify(cursor, null, 2)}\n`,
		);
		writeFileSync(
			join(cwd, ".codex/config.toml"),
			`${readFileSync(join(cwd, ".codex/config.toml"), "utf8")}model = "gpt"\n`,
		);
		await removeTheme(cwd, { yes: true });
		expect(existsSync(join(cwd, ".mcp.json"))).toBe(false);
		expect(
			JSON.parse(readFileSync(join(cwd, ".cursor/mcp.json"), "utf8")).mcpServers
				.later,
		).toEqual({ command: "later" });
		const codex = readFileSync(join(cwd, ".codex/config.toml"), "utf8");
		expect(codex).toBe('model = "gpt"\n');
		expect(codex).not.toContain("forge614-design:start");
	});

	it("removes the TOML block without adding a blank line after user edits", async () => {
		const cwd = makeProject();
		mkdirSync(join(cwd, ".codex"));
		const file = join(cwd, ".codex/config.toml");
		const prior = 'model = "gpt"\n';
		writeFileSync(file, prior);
		await init(cwd, ["codex"]);
		writeFileSync(file, `${readFileSync(file, "utf8")}custom = true\n`);
		await removeTheme(cwd, { yes: true });
		expect(readFileSync(file, "utf8")).toBe('model = "gpt"\ncustom = true\n');
	});

	it("removes files it created and keeps user additions made after init", async () => {
		const cwd = makeProject();
		await init(cwd, ["claude-code", "cursor", "codex"]);
		const claude = JSON.parse(readFileSync(join(cwd, ".mcp.json"), "utf8"));
		claude.mcpServers.later = { command: "later" };
		writeFileSync(
			join(cwd, ".mcp.json"),
			`${JSON.stringify(claude, null, 2)}\n`,
		);
		await removeTheme(cwd, { yes: true });
		expect(
			JSON.parse(readFileSync(join(cwd, ".mcp.json"), "utf8")).mcpServers.later,
		).toEqual({ command: "later" });
		expect(existsSync(join(cwd, ".cursor/mcp.json"))).toBe(false);
		expect(existsSync(join(cwd, ".codex/config.toml"))).toBe(false);
		expect(existsSync(join(cwd, ".cursor"))).toBe(false);
		expect(existsSync(join(cwd, ".codex"))).toBe(false);
	});

	it("removes all three MCP config files and created folders when untouched", async () => {
		const cwd = makeProject();
		await init(cwd, ["claude-code", "cursor", "codex"]);
		await removeTheme(cwd, { yes: true });
		expect(existsSync(join(cwd, ".mcp.json"))).toBe(false);
		expect(existsSync(join(cwd, ".cursor/mcp.json"))).toBe(false);
		expect(existsSync(join(cwd, ".codex/config.toml"))).toBe(false);
		expect(existsSync(join(cwd, ".cursor"))).toBe(false);
		expect(existsSync(join(cwd, ".codex"))).toBe(false);
	});

	it("doctor reports a missing MCP server", async () => {
		const cwd = makeProject();
		await init(cwd, ["claude-code"]);
		writeFileSync(join(cwd, ".mcp.json"), '{"mcpServers":{}}\n');
		const result = await doctor(cwd);
		expect(result.ok).toBe(false);
		expect(result.issues.join(" ")).toMatch(/MCP.*missing|missing.*MCP/i);
	});
});
