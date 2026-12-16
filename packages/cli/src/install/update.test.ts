import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadCheckContext } from "../check";
import { fingerprint } from "../fingerprint";
import { readLock, writeLock } from "../lock";
import { initTheme } from "./init";
import { makeTestRegistry } from "./test-registry";
import { updateTheme } from "./update";

let registry: Awaited<ReturnType<typeof makeTestRegistry>>;
const projects: string[] = [];
function project() {
	const cwd = mkdtempSync(join(tmpdir(), "forge614-task6-update-"));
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
	return cwd;
}
beforeAll(async () => {
	registry = await makeTestRegistry();
}, 120_000);
afterAll(() => {
	registry?.cleanup();
	for (const cwd of projects) rmSync(cwd, { recursive: true, force: true });
});

describe("theme updates", () => {
	it("init installs the theme cn and leaves a project lib/utils.ts alone", async () => {
		const cwd = project();
		mkdirSync(join(cwd, "src/lib"), { recursive: true });
		writeFileSync(
			join(cwd, "src/lib/utils.ts"),
			'export const cn = (...classes: string[]) => classes.join(" ");\n',
		);
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		expect(
			readFileSync(join(cwd, "src/components/lienzo/cn.ts"), "utf8"),
		).toContain('from "cn/config"');
		expect(readFileSync(join(cwd, "src/lib/utils.ts"), "utf8")).toContain(
			"classes.join",
		);
	});

	it("update reports an obsolete legacy theme lib/utils.ts and preserves it", async () => {
		const cwd = project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		const legacyPath = join(cwd, "src/lib/utils.ts");
		mkdirSync(join(cwd, "src/lib"), { recursive: true });
		writeFileSync(legacyPath, "export const oldThemeCn = true;\n");
		const lock = await readLock(cwd);
		if (!lock) throw new Error("Expected init to write a lock.");
		lock.files["src/lib/utils.ts"] = fingerprint(
			"export const oldThemeCn = true;\n",
		);
		await writeLock(cwd, lock);
		const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
		try {
			await updateTheme(cwd, { resolve: async () => "take" });
			expect(warning).toHaveBeenCalledWith(
				expect.stringContaining("src/lib/utils.ts"),
			);
			expect(readFileSync(legacyPath, "utf8")).toContain("oldThemeCn");
		} finally {
			warning.mockRestore();
		}
	});

	it("update replaces untouched files and asks for customized ones", async () => {
		const cwd = project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		const button = join(cwd, "src/components/lienzo/button.tsx");
		writeFileSync(button, `${readFileSync(button, "utf8")}\n// customized\n`);
		const resolve = async () => "keep" as const;
		await updateTheme(cwd, { resolve });
		expect(readFileSync(button, "utf8")).toContain("// customized");
		expect(
			readFileSync(join(cwd, "src/components/lienzo/card.tsx"), "utf8"),
		).toContain("registry 0.2.0 card");
	});

	it("update keep leaves the customized file and records its upstream fingerprint", async () => {
		const cwd = project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		const button = join(cwd, "src/components/lienzo/button.tsx");
		const changed = `${readFileSync(button, "utf8")}\n// customized\n`;
		writeFileSync(button, changed);
		await updateTheme(cwd, { resolve: async () => "keep" });
		expect(readFileSync(button, "utf8")).toBe(changed);
		const lock = await readLock(cwd);
		const upstreamButton = JSON.parse(
			readFileSync(
				join(registry.base, "public/r/0.2.0/component/lienzo/button.json"),
				"utf8",
			),
		).files.find((file: { target: string }) =>
			file.target.endsWith("button.tsx"),
		).content;
		expect(lock?.files["src/components/lienzo/button.tsx"]).toBe(
			fingerprint(upstreamButton),
		);
		expect(lock?.files["src/components/lienzo/button.tsx"]).not.toBe(
			fingerprint(changed),
		);
		expect(lock?.themeVersion).toBe("1.1.0");
		expect(lock?.registryVersion).toBe("0.2.0");
		expect(
			lock?.initChanges?.stylesheetImports["src/styles/tailwind.css"]
				?.importPath,
		).toContain("tokens.css");
		const context = await loadCheckContext(cwd);
		expect(context.manifest.name).toBe("lienzo");
		const login = readFileSync(
			join(import.meta.dirname, "../../../themes/lienzo/reference/login.tsx"),
			"utf8",
		).replaceAll("../components/", "@/components/lienzo/");
		writeFileSync(join(cwd, "src/login.tsx"), login);
		const { checkProject } = await import("../check");
		expect(
			(await checkProject(context, [join(cwd, "src/login.tsx")])).violations,
		).toEqual([]);
		expect(
			readFileSync(join(cwd, "src/styles/tailwind.css"), "utf8"),
		).toContain("tokens.css");
		expect(readFileSync(join(cwd, "AGENTS.md"), "utf8")).toContain(
			"version 1.1.0",
		);
		expect(
			readFileSync(join(cwd, ".agents/forge614-design/theme.json"), "utf8"),
		).toContain("1.1.0");
	});

	it("update passes a diff to resolve and takes the new theme file", async () => {
		const cwd = project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		const button = join(cwd, "src/components/lienzo/button.tsx");
		writeFileSync(button, `${readFileSync(button, "utf8")}\n// edited\n`);
		let seen: [string, string] | null = null;
		await updateTheme(cwd, {
			resolve: async (file, diff) => {
				seen = [file, diff];
				return "take";
			},
		});
		expect(seen?.[0]).toBe("src/components/lienzo/button.tsx");
		expect(seen?.[1]).toContain("// edited");
		expect(readFileSync(button, "utf8")).toContain("registry 0.2.0");
	});

	it("preflights read-only destinations and leaves a truthful lock", async () => {
		const cwd = project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		const button = join(cwd, "src/components/lienzo/button.tsx");
		chmodSync(button, 0o444);
		await expect(
			updateTheme(cwd, { resolve: async () => "take" }),
		).rejects.toThrow(/read-only/i);
		const lock = await readLock(cwd);
		expect(lock?.themeVersion).toBe("1.0.0");
		expect(lock?.registryVersion).toBe("0.1.0");
		for (const [path, hash] of Object.entries(lock?.files ?? {}))
			expect(fingerprint(readFileSync(join(cwd, path)))).toBe(hash);
	});

	it("keeps the prior versions and records actual files after an interrupted update", async () => {
		const cwd = project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		const before = await readLock(cwd);
		let writes = 0;
		await expect(
			updateTheme(cwd, {
				resolve: async () => "take",
				writeFileAtomically: async (path, content) => {
					if (++writes === 2) throw new Error("simulated write failure");
					await writeFile(path, content);
				},
			}),
		).rejects.toThrow(/run update again/i);
		expect(writes).toBe(2);
		const after = await readLock(cwd);
		expect(after?.themeVersion).toBe(before?.themeVersion);
		expect(after?.registryVersion).toBe(before?.registryVersion);
		for (const [path, hash] of Object.entries(after?.files ?? {}))
			expect(fingerprint(readFileSync(join(cwd, path)))).toBe(hash);
	});

	it("warns about managed block edits during init and update", async () => {
		const cwd = project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		const agents = join(cwd, "AGENTS.md");
		writeFileSync(
			agents,
			readFileSync(agents, "utf8").replace(
				"Use the lienzo theme",
				"Use a custom theme",
			),
		);
		const warnings: string[] = [];
		const warn = console.warn;
		console.warn = (message?: unknown) => warnings.push(String(message));
		try {
			await initTheme({
				cwd,
				theme: "lienzo",
				registry: registry.root,
				agents: [],
				hookCommand: "forge614-design",
			});
			await updateTheme(cwd, { resolve: async () => "take" });
		} finally {
			console.warn = warn;
		}
		expect(
			warnings.filter((message) => message.includes("managed AGENTS.md")),
		).toHaveLength(2);
	});

	it("second init suggests update when a newer theme version is available", async () => {
		const cwd = project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		const before = snapshot(cwd);
		const messages: string[] = [];
		const log = console.log;
		console.log = (message?: unknown) => messages.push(String(message));
		try {
			await initTheme({
				cwd,
				theme: "lienzo",
				registry: join(registry.base, "public/r"),
				agents: [],
				hookCommand: "forge614-design",
			});
		} finally {
			console.log = log;
		}
		expect(messages.join(" ")).toContain("Run forge614-design update");
		expect(snapshot(cwd)).toEqual(before);
	});

	it("update with -y preserves customized files and lists files removed upstream", async () => {
		const cwd = project();
		await initTheme({
			cwd,
			theme: "lienzo",
			registry: registry.root,
			agents: [],
			hookCommand: "forge614-design",
		});
		const button = join(cwd, "src/components/lienzo/button.tsx");
		writeFileSync(button, `${readFileSync(button, "utf8")}\n// customized\n`);
		const lock = await readLock(cwd);
		if (!lock) throw new Error("Missing lock");
		const retired = "src/components/lienzo/retired.tsx";
		mkdirSync(join(cwd, "src/components/lienzo"), { recursive: true });
		writeFileSync(join(cwd, retired), "export const Retired = () => null;\n");
		lock.files[retired] = fingerprint(readFileSync(join(cwd, retired)));
		await (await import("../lock")).writeLock(cwd, lock);
		const warnings: string[] = [];
		const warn = console.warn;
		console.warn = (message?: unknown) => warnings.push(String(message));
		try {
			await updateTheme(cwd, { resolve: async () => "keep" });
		} finally {
			console.warn = warn;
		}
		expect(readFileSync(join(cwd, retired), "utf8")).toContain("Retired");
		expect(warnings.join(" ")).toContain("retired.tsx");
		expect((await loadCheckContext(cwd)).manifest.name).toBe("lienzo");
	});
});

function snapshot(root: string): Record<string, string> {
	const files: Record<string, string> = {};
	function walk(directory: string, prefix = "") {
		for (const entry of readdirSync(directory, { withFileTypes: true })) {
			const path = prefix ? `${prefix}/${entry.name}` : entry.name;
			if (entry.isDirectory()) walk(join(directory, entry.name), path);
			else
				files[path] = readFileSync(join(directory, entry.name)).toString(
					"base64",
				);
		}
	}
	walk(root);
	return files;
}
