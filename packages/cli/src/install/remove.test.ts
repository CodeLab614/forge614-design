import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fingerprint } from "../fingerprint";
import { readLock, writeLock } from "../lock";
import { initTheme } from "./init";
import { removeTheme } from "./remove";
import { makeTestRegistry } from "./test-registry";

let registry: Awaited<ReturnType<typeof makeTestRegistry>>;
const projects: string[] = [];
beforeAll(async () => {
	registry = await makeTestRegistry();
}, 120_000);
afterAll(() => {
	registry?.cleanup();
	for (const cwd of projects) rmSync(cwd, { recursive: true, force: true });
});

describe("theme removal", () => {
	it("second init does not duplicate the block or the import", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "forge614-task6-idempotent-"));
		projects.push(cwd);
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
		const before = snapshot(cwd);
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		expect(snapshot(cwd)).toEqual(before);
	});

	it("remove restores AGENTS.md/CLAUDE.md byte-for-byte and deletes only files listed in the lock", async () => {
		for (const preexisting of [false, true]) {
			const cwd = mkdtempSync(join(tmpdir(), "forge614-task6-remove-"));
			projects.push(cwd);
			mkdirSync(join(cwd, "src/styles"), { recursive: true });
			const agents = "# Existing\r\nKeep exactly\r\n";
			const claude = "# Claude\r\n@./AGENTS.md\r\nInstructions\r\n";
			if (preexisting) {
				writeFileSync(join(cwd, "AGENTS.md"), agents);
				writeFileSync(join(cwd, "CLAUDE.md"), claude);
			}
			writeFileSync(
				join(cwd, "src/styles/tailwind.css"),
				'@import "tailwindcss";\r\n',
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
			const originalTree = snapshot(cwd);
			await initTheme({
				cwd,
				theme: "lienzo",
				registry: registry.root,
				agents: [],
				hookCommand: "forge614-design",
			});
			if (preexisting)
				expect((await readLock(cwd))?.initChanges?.claudeImportAdded).toBe(
					false,
				);
			await removeTheme(cwd);
			if (preexisting) {
				expect(readFileSync(join(cwd, "AGENTS.md"), "utf8")).toBe(agents);
				expect(readFileSync(join(cwd, "CLAUDE.md"), "utf8")).toBe(claude);
			} else {
				expect(readdirSync(cwd)).not.toContain("AGENTS.md");
				expect(readdirSync(cwd)).not.toContain("CLAUDE.md");
			}
			expect(readFileSync(join(cwd, "src/styles/tailwind.css"), "utf8")).toBe(
				'@import "tailwindcss";\r\n',
			);
			expect(readdirSync(cwd)).not.toContain("forge614-design.lock");
			expect(snapshot(cwd)).toEqual(originalTree);
		}
	});

	it("init adds a real import beside a fenced example and remove keeps the example", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "forge614-task6-claude-fence-"));
		projects.push(cwd);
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
		const example = "~~~md\n@AGENTS.md\n~~~\n";
		writeFileSync(join(cwd, "CLAUDE.md"), example);
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		expect((await readLock(cwd))?.initChanges?.claudeImportAdded).toBe(true);
		expect(readFileSync(join(cwd, "CLAUDE.md"), "utf8")).toBe(
			`${example}@AGENTS.md\n`,
		);
		await removeTheme(cwd);
		expect(readFileSync(join(cwd, "CLAUDE.md"), "utf8")).toBe(example);
	});

	it("remove preserves customized files when no interactive resolver is available", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "forge614-task6-remove-custom-"));
		projects.push(cwd);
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
		const customized = join(cwd, "src/components/lienzo/button.tsx");
		writeFileSync(
			customized,
			`${readFileSync(customized, "utf8")}\n// keep me\n`,
		);
		await removeTheme(cwd);
		expect(readFileSync(customized, "utf8")).toContain("keep me");
	});

	it("remove deletes only empty directories created by init and theme changes", async () => {
		const cwd = mkdtempSync(
			join(tmpdir(), "forge614-task6-remove-directories-"),
		);
		projects.push(cwd);
		mkdirSync(join(cwd, "src/styles/lienzo"), { recursive: true });
		mkdirSync(join(cwd, "src/components"), { recursive: true });
		mkdirSync(join(cwd, "src/lib"), { recursive: true });
		mkdirSync(join(cwd, ".agents"));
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
		const existingEmptyDirectories = [
			"src/styles/lienzo",
			"src/lib",
			".agents",
		];
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		await initTheme({
			cwd,
			theme: "lienzo-alt",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		expect((await readLock(cwd))?.initChanges?.createdDirectories).toContain(
			"src/components/lienzo-alt",
		);
		await removeTheme(cwd, { yes: true });
		expect(
			existingEmptyDirectories.map((path) => readdirSync(join(cwd, path))),
		).toEqual([[], [], []]);
		for (const path of [
			"src/styles/lienzo-alt",
			"src/components/lienzo",
			"src/components/lienzo-alt",
		])
			expect(() => readdirSync(join(cwd, path))).toThrow();
	});

	it("remove with a Block E lock remains compatible", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "forge614-task6-old-lock-"));
		projects.push(cwd);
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
		const lockPath = join(cwd, "forge614-design.lock");
		const lock = JSON.parse(readFileSync(lockPath, "utf8"));
		delete lock.initChanges;
		writeFileSync(lockPath, JSON.stringify(lock));
		await removeTheme(cwd);
		expect(readdirSync(cwd)).not.toContain("forge614-design.lock");
	});

	it("remove preserves a victim behind an intermediate symlink", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "forge614-task6-remove-link-"));
		projects.push(cwd);
		const outside = mkdtempSync(join(tmpdir(), "forge614-victim-"));
		projects.push(outside);
		const victim = join(outside, "victim.txt");
		writeFileSync(victim, "outside stays\n");
		mkdirSync(join(cwd, "src"));
		symlinkSync(outside, join(cwd, "src/link"));
		const lock = {
			theme: "lienzo",
			themeVersion: "1.0.0",
			registryVersion: "0.2.0",
			registryUrl: "https://example.com/r",
			agents: [],
			hookCommand: "forge614-design",
			files: { "src/link/victim.txt": fingerprint("outside stays\n") },
		};
		await writeLock(cwd, lock);
		await removeTheme(cwd);
		expect(readFileSync(victim, "utf8")).toBe("outside stays\n");
	});

	it("remove validates AGENTS markers before deleting installed files", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "forge614-task6-remove-markers-"));
		projects.push(cwd);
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
		writeFileSync(
			join(cwd, "AGENTS.md"),
			"<!-- forge614-design:start -->\nunfinished\n",
		);
		await expect(removeTheme(cwd)).rejects.toThrow(/repair/i);
		expect(
			readFileSync(join(cwd, "src/components/lienzo/button.tsx"), "utf8"),
		).toContain("export");
	});

	it("remove rejects a traversal lock before touching the outside victim", async () => {
		const container = mkdtempSync(
			join(tmpdir(), "forge614-task6-remove-traversal-"),
		);
		projects.push(container);
		const cwd = join(container, "project");
		mkdirSync(cwd);
		const victim = join(container, "victim.txt");
		writeFileSync(victim, "untouched\n");
		writeFileSync(
			join(cwd, "forge614-design.lock"),
			JSON.stringify({
				theme: "lienzo",
				themeVersion: "1.0.0",
				registryVersion: "1.2.3",
				registryUrl: "https://example.com/r",
				agents: [],
				hookCommand: "forge614-design",
				files: { "../victim.txt": fingerprint("modified") },
			}),
		);
		await expect(removeTheme(cwd)).rejects.toThrow(
			/invalid forge614-design\.lock/i,
		);
		expect(readFileSync(victim, "utf8")).toBe("untouched\n");
		rmSync(victim, { force: true });
	});
});

function snapshot(root: string): Record<string, string> {
	const output: Record<string, string> = {};
	function walk(path: string, prefix = "") {
		for (const name of readdirSync(path, { withFileTypes: true })) {
			const relativePath = prefix ? `${prefix}/${name.name}` : name.name;
			if (name.isDirectory()) walk(join(path, name.name), relativePath);
			else
				output[relativePath] = readFileSync(join(path, name.name)).toString(
					"base64",
				);
		}
	}
	walk(root);
	return output;
}
