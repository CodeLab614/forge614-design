import { spawn } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runCli } from "../bin";
import { initTheme } from "../install/init";
import { makeTestRegistry } from "../install/test-registry";
import { readLock, writeLock } from "../lock";
import { createMcpServer } from "./server";

const repositoryRoot = resolve(import.meta.dirname, "../../../..");
let registry: Awaited<ReturnType<typeof makeTestRegistry>>;
const temporaryProjects: string[] = [];

function makeProject(): string {
	const cwd = mkdtempSync(join(tmpdir(), "forge614-mcp-project-"));
	temporaryProjects.push(cwd);
	mkdirSync(join(cwd, "src/styles"), { recursive: true });
	writeFileSync(
		join(cwd, "src/styles/tailwind.css"),
		'@import "tailwindcss";\n',
	);
	writeFileSync(
		join(cwd, "components.json"),
		JSON.stringify({
			style: "default",
			tailwind: { css: "src/styles/tailwind.css", config: "" },
			aliases: {
				components: "@/components",
				ui: "@/components/ui",
				utils: "@/lib/utils",
			},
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

async function installTheme(cwd: string): Promise<void> {
	await initTheme({
		cwd,
		theme: "lienzo",
		registry: registry.root,
		agents: [],
		hookCommand: "bunx forge614-design",
		installPackages: async () => {},
	});
}

async function connectMemoryClient(cwd: string) {
	const server = await createMcpServer(cwd, {
		installPackages: () => async () => {},
	});
	const client = new Client({ name: "forge614-test", version: "1.0.0" });
	const [clientTransport, serverTransport] =
		InMemoryTransport.createLinkedPair();
	await Promise.all([
		server.connect(serverTransport),
		client.connect(clientTransport),
	]);
	return { client, server };
}

function contentText(result: unknown): string {
	if (typeof result !== "object" || result === null || !("content" in result))
		return "";
	const content = result.content;
	if (!Array.isArray(content)) return "";
	const block = content.find(
		(item: unknown) =>
			typeof item === "object" &&
			item !== null &&
			"type" in item &&
			item.type === "text" &&
			"text" in item,
	);
	return typeof block === "object" &&
		block !== null &&
		"text" in block &&
		typeof block.text === "string"
		? block.text
		: "";
}

function data(result: unknown): unknown {
	const text = contentText(result);
	return text ? JSON.parse(text) : undefined;
}

function errorText(result: unknown): string {
	return contentText(result);
}

beforeAll(async () => {
	registry = await makeTestRegistry();
}, 120_000);

afterAll(async () => {
	await registry?.cleanup();
	await Promise.all(
		temporaryProjects.map((cwd) => rm(cwd, { recursive: true, force: true })),
	);
});

describe("forge614-design MCP server", () => {
	it("advertises approval annotations for every tool", async () => {
		const cwd = makeProject();
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const tools = await client.listTools();
			const byName = Object.fromEntries(
				tools.tools.map((tool) => [tool.name, tool.annotations]),
			);
			for (const name of [
				"list_components",
				"get_component",
				"find_component",
				"get_rules",
				"check_file",
			])
				expect(byName[name]).toMatchObject({
					readOnlyHint: true,
					destructiveHint: false,
					openWorldHint: false,
				});
			expect(byName.add).toMatchObject({
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: true,
			});
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("starts from the registered Claude command over stdio and lists all tools", async () => {
		const cwd = makeProject();
		const bin = resolve(repositoryRoot, "packages/cli/src/bin.ts");
		const code = await runCli(
			[
				"init",
				"lienzo",
				"--cwd",
				cwd,
				"--registry",
				registry.root,
				"--agent",
				"claude-code",
				"--bin",
				`bun ${bin}`,
			],
			{ installPackages: () => async () => {} },
		);
		expect(code).toBe(0);
		const config = JSON.parse(readFileSync(join(cwd, ".mcp.json"), "utf8"));
		const entry = config.mcpServers["forge614-design"];
		const transport = new StdioClientTransport({
			command: entry.command,
			args: entry.args,
			cwd,
			env: Object.fromEntries(
				Object.entries(process.env).filter(
					(entry): entry is [string, string] => typeof entry[1] === "string",
				),
			),
		});
		const client = new Client({
			name: "forge614-stdio-test",
			version: "1.0.0",
		});
		try {
			await client.connect(transport);
			const result = await client.listTools();
			expect(result.tools.map((tool) => tool.name).sort()).toEqual([
				"add",
				"check_file",
				"find_component",
				"get_component",
				"get_rules",
				"list_components",
			]);
		} finally {
			await client.close();
			await transport.close();
		}
	}, 30_000);

	it('find_component("date picker") returns no match and the explicit message', async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const result = await client.callTool({
				name: "find_component",
				arguments: { intent: "date picker" },
			});
			expect(data(result)).toEqual({
				matches: [],
				message:
					"No component in theme lienzo covers this; tell the user instead of building one.",
			});
		} finally {
			await client.close();
			await server.close();
		}
	});

	it('find_component("primary action") returns button', async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const result = await client.callTool({
				name: "find_component",
				arguments: { intent: "primary action" },
			});
			expect(
				(data(result) as { matches: Array<{ slug: string }> }).matches[0]?.slug,
			).toBe("button");
		} finally {
			await client.close();
			await server.close();
		}
	});

	it.each([
		["text field", "input"],
		["text box", "input"],
		["textbox", "input"],
		["textarea", "input"],
		["modal", "dialog"],
		["popup", "dialog"],
		["overlay", "dialog"],
		["toggle group", "segmented"],
		["segmented control", "segmented"],
		["action", "button"],
		["cta", "button"],
		["panel", "card"],
		["container", "card"],
	])(
		'find_component("%s") resolves interface vocabulary',
		async (intent, slug) => {
			const cwd = makeProject();
			await installTheme(cwd);
			const { client, server } = await connectMemoryClient(cwd);
			try {
				const result = await client.callTool({
					name: "find_component",
					arguments: { intent },
				});
				expect(
					(data(result) as { matches: Array<{ slug: string }> }).matches[0]
						?.slug,
				).toBe(slug);
			} finally {
				await client.close();
				await server.close();
			}
		},
	);

	it.each(["table", "tabs", "navigation"])(
		"find_component(%s) uses complete words and returns the exact no-match message",
		async (intent) => {
			const cwd = makeProject();
			await installTheme(cwd);
			const { client, server } = await connectMemoryClient(cwd);
			try {
				const result = await client.callTool({
					name: "find_component",
					arguments: { intent },
				});
				expect(data(result)).toEqual({
					matches: [],
					message:
						"No component in theme lienzo covers this; tell the user instead of building one.",
				});
			} finally {
				await client.close();
				await server.close();
			}
		},
	);

	it("check_file reports violations", async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		writeFileSync(
			join(cwd, "src/bad.tsx"),
			'export const Bad = () => <button className="border-2">Save</button>;\n',
		);
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const result = await client.callTool({
				name: "check_file",
				arguments: { path: "src/bad.tsx" },
			});
			expect(data(result)).toMatchObject({
				violations: expect.arrayContaining([
					expect.objectContaining({ rule: "forbidden-utilities" }),
				]),
			});
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("add rejects a slug from another theme", async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const result = await client.callTool({
				name: "add",
				arguments: { slug: "component/lienzo-alt/button" },
			});
			expect(result.isError).toBe(true);
			expect(errorText(result)).toContain('Theme "lienzo" is installed');
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("lists component contracts and resolves import paths from the project aliases", async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const listed = await client.callTool({
				name: "list_components",
				arguments: {},
			});
			expect(data(listed)).toMatchObject({
				theme: "lienzo",
				components: expect.arrayContaining([
					expect.objectContaining({
						slug: "button",
						name: "Button",
						importPath: "@/components/lienzo/button",
					}),
				]),
			});
			const component = await client.callTool({
				name: "get_component",
				arguments: { slug: "button" },
			});
			expect(data(component)).toMatchObject({
				slug: "button",
				props: expect.any(Object),
				variants: expect.any(Object),
				example: expect.stringContaining("Button"),
				replaces: ["button"],
				importPath: "@/components/lienzo/button",
			});
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("get_component reports an unknown slug with the valid slugs", async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const result = await client.callTool({
				name: "get_component",
				arguments: { slug: "datepicker" },
			});
			expect(result.isError).toBe(true);
			expect(JSON.stringify(result)).toContain(
				"button, input, card, segmented, dialog",
			);
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("get_rules includes markdown, forbidden exceptions, and light and dark tokens", async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const result = await client.callTool({
				name: "get_rules",
				arguments: {},
			});
			expect(data(result)).toMatchObject({
				rulesMarkdown: expect.stringContaining("catalog.json"),
				rules: { forbidUtilities: expect.arrayContaining(["border"]) },
				tokens: { color: { ink: { light: "#ececec", dark: "#0d0d0e" } } },
			});
			expect(
				(data(result) as { rules: { allowForbiddenUnder: unknown } }).rules
					.allowForbiddenUnder,
			).toEqual(["focus-visible"]);
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("check_file accepts absolute project paths, rejects outside paths, handles cwd subdirectories and lock files", async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const outside = await client.callTool({
				name: "check_file",
				arguments: { path: "../outside.tsx" },
			});
			expect(outside.isError).toBe(true);
			expect(errorText(outside)).toContain("Unsafe project-relative path");
			const locked = await client.callTool({
				name: "check_file",
				arguments: { path: "src/components/lienzo/button.tsx" },
			});
			expect(data(locked)).toMatchObject({ violations: [] });
			const absolute = await client.callTool({
				name: "check_file",
				arguments: { path: join(cwd, "src/components/lienzo/button.tsx") },
			});
			expect(data(absolute)).toMatchObject({ violations: [] });
			const nested = await createMcpServer(join(cwd, "src"));
			const nestedClient = new Client({
				name: "nested-test",
				version: "1.0.0",
			});
			const [nestedClientTransport, nestedServerTransport] =
				InMemoryTransport.createLinkedPair();
			await Promise.all([
				nested.connect(nestedServerTransport),
				nestedClient.connect(nestedClientTransport),
			]);
			try {
				const result = await nestedClient.callTool({
					name: "check_file",
					arguments: { path: "src/components/lienzo/button.tsx" },
				});
				expect(data(result)).toMatchObject({ violations: [] });
			} finally {
				await nestedClient.close();
				await nested.close();
			}
			const absoluteOutside = await client.callTool({
				name: "check_file",
				arguments: { path: join(tmpdir(), "outside.tsx") },
			});
			expect(absoluteOutside.isError).toBe(true);
			expect(errorText(absoluteOutside)).not.toContain(cwd);
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("check_file reports safe errors for missing files, directories, symlinks and the exception config", async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		mkdirSync(join(cwd, "src/folder"));
		writeFileSync(join(cwd, "outside.tsx"), "export const Outside = null;\n");
		symlinkSync(join(cwd, "outside.tsx"), join(cwd, "src/link.tsx"));
		const { client, server } = await connectMemoryClient(cwd);
		try {
			for (const [path, expected] of [
				["src/missing.tsx", "File not found: src/missing.tsx"],
				["src/folder", "Not a file: src/folder"],
				["src/link.tsx", "symbolic link"],
			]) {
				const result = await client.callTool({
					name: "check_file",
					arguments: { path },
				});
				expect(result.isError).toBe(true);
				expect(errorText(result)).toContain(expected);
				expect(errorText(result)).not.toContain(cwd);
			}
			writeFileSync(
				join(cwd, "forge614-design.config.json"),
				JSON.stringify({ exceptions: [] }),
			);
			const config = await client.callTool({
				name: "check_file",
				arguments: { path: "forge614-design.config.json" },
			});
			expect(data(config)).toMatchObject({ violations: [] });
			writeFileSync(
				join(cwd, "src/excepted.tsx"),
				'<div className="border-2" />;\n',
			);
			writeFileSync(
				join(cwd, "forge614-design.config.json"),
				JSON.stringify({
					exceptions: [
						{
							rule: "forbidden-utilities",
							path: "src/excepted.tsx",
							reason: "Existing legacy screen",
						},
					],
				}),
			);
			const excepted = await client.callTool({
				name: "check_file",
				arguments: { path: "src/excepted.tsx" },
			});
			expect(data(excepted)).toMatchObject({ violations: [] });
			const rulesPath = join(cwd, ".agents/forge614-design/rules.md");
			const rules = readFileSync(rulesPath, "utf8");
			await rm(rulesPath);
			const missingRules = await client.callTool({
				name: "get_rules",
				arguments: {},
			});
			expect(errorText(missingRules)).toContain("forge614-design doctor");
			writeFileSync(rulesPath, rules);
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("add installs a component and updates the lock", async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		const lock = await readLock(cwd);
		expect(lock).not.toBeNull();
		if (!lock) throw new Error("Theme install did not create a lock.");
		const cardPath = "src/components/lienzo/card.tsx";
		await rm(join(cwd, cardPath));
		delete lock.files[cardPath];
		await writeLock(cwd, lock);
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const result = await client.callTool({
				name: "add",
				arguments: { slug: "card" },
			});
			expect(result.isError).not.toBe(true);
			expect(readFileSync(join(cwd, cardPath), "utf8")).toContain("Card");
			expect(await readLock(cwd)).toMatchObject({
				files: { [cardPath]: expect.any(String) },
			});
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("add returns conflict instructions and preserves the conflicting file", async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		const lock = await readLock(cwd);
		expect(lock).not.toBeNull();
		if (!lock) throw new Error("Theme install did not create a lock.");
		const cardPath = "src/components/lienzo/card.tsx";
		delete lock.files[cardPath];
		await writeLock(cwd, lock);
		const conflict = "export const CustomCard = () => null;\n";
		writeFileSync(join(cwd, cardPath), conflict);
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const result = await client.callTool({
				name: "add",
				arguments: { slug: "card" },
			});
			expect(result.isError).toBe(true);
			expect(errorText(result)).toContain(
				"Resolve it manually before adding the component",
			);
			expect(readFileSync(join(cwd, cardPath), "utf8")).toBe(conflict);
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("returns an init instruction when no theme is installed", async () => {
		const cwd = makeProject();
		const { client, server } = await connectMemoryClient(cwd);
		try {
			const requests = [
				["list_components", {}],
				["get_component", { slug: "button" }],
				["find_component", { intent: "button" }],
				["get_rules", {}],
				["check_file", { path: "src/missing.tsx" }],
				["add", { slug: "button" }],
			] as const;
			for (const [name, args] of requests) {
				const result = await client.callTool({ name, arguments: args });
				expect(result.isError).toBe(true);
				expect(errorText(result)).toContain("forge614-design init");
			}
		} finally {
			await client.close();
			await server.close();
		}
	});

	it("starts by stdio and every stdout line is valid JSON-RPC after initialize, list and tool error", async () => {
		const cwd = makeProject();
		await installTheme(cwd);
		const child = spawn(
			"bun",
			[
				"run",
				join(repositoryRoot, "packages/cli/src/bin.ts"),
				"mcp",
				"--cwd",
				cwd,
			],
			{ cwd: repositoryRoot, stdio: ["pipe", "pipe", "pipe"] },
		);
		const lines = createInterface({ input: child.stdout });
		const iterator = lines[Symbol.asyncIterator]();
		const output: string[] = [];
		const nextMessage = async (id: number) => {
			while (true) {
				const next = await Promise.race([
					iterator.next(),
					new Promise<never>((_, reject) =>
						setTimeout(
							() => reject(new Error("Timed out waiting for MCP response.")),
							10_000,
						),
					),
				]);
				if (next.done) throw new Error("MCP server exited before responding.");
				output.push(next.value);
				const message = JSON.parse(next.value) as {
					id?: number;
					result?: unknown;
				};
				if (message.id === id) return message;
			}
		};
		try {
			child.stdin.write(
				`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "forge614-stdio-test", version: "1.0.0" } } })}\n`,
			);
			const initialized = await nextMessage(1);
			expect(
				(initialized.result as { serverInfo: { version: string } }).serverInfo
					.version,
			).toBe(
				JSON.parse(
					readFileSync(
						join(repositoryRoot, "packages/cli/package.json"),
						"utf8",
					),
				).version,
			);
			child.stdin.write(
				`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
			);
			child.stdin.write(
				`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} })}\n`,
			);
			const listed = await nextMessage(2);
			expect(
				(listed.result as { tools: Array<{ name: string }> }).tools
					.map((tool) => tool.name)
					.sort(),
			).toEqual([
				"add",
				"check_file",
				"find_component",
				"get_component",
				"get_rules",
				"list_components",
			]);
			child.stdin.write(
				`${JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_component", arguments: { slug: "unknown" } } })}\n`,
			);
			const failed = await nextMessage(3);
			expect((failed.result as { isError?: boolean }).isError).toBe(true);
			child.stdin.end();
			for await (const line of iterator) output.push(line);
			for (const line of output) expect(JSON.parse(line).jsonrpc).toBe("2.0");
		} finally {
			child.kill("SIGTERM");
			lines.close();
			await new Promise<void>((resolveExit) =>
				child.once("exit", () => resolveExit()),
			);
		}
	});
});
