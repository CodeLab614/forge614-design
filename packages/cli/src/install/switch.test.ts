import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkProject, loadCheckContext } from "../check";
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

describe("theme switching", () => {
	it("switch from lienzo to lienzo-alt replaces same-contract components and reports extras without deleting", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "forge614-task6-switch-"));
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
		const oldDialog = join(cwd, "src/components/lienzo/dialog.tsx");
		const extra = join(cwd, "src/components/lienzo/legacy-widget.tsx");
		writeFileSync(extra, "export const LegacyWidget = () => null;\n");
		const oldLock = await readLock(cwd);
		if (!oldLock) throw new Error("Missing lock");
		oldLock.files["src/components/lienzo/legacy-widget.tsx"] = fingerprint(
			readFileSync(extra),
		);
		await writeLock(cwd, oldLock);
		const warnings: string[] = [];
		const warn = console.warn;
		console.warn = (message?: unknown) => warnings.push(String(message));
		try {
			await initTheme({
				cwd,
				theme: "lienzo-alt",
				registry: registry.root,
				agents: [],
				hookCommand: "forge614-design",
				resolve: async () => "take",
			});
		} finally {
			console.warn = warn;
		}
		expect(readFileSync(extra, "utf8")).toContain("LegacyWidget");
		expect(warnings.join(" ")).toContain("legacy-widget.tsx");
		expect(existsSync(oldDialog)).toBe(false);
		const context = await loadCheckContext(cwd);
		expect(context.manifest.name).toBe("lienzo-alt");
		const login = readFileSync(
			join(import.meta.dirname, "../../../themes/lienzo/reference/login.tsx"),
			"utf8",
		).replaceAll("../components/", "@/components/lienzo-alt/");
		writeFileSync(join(cwd, "src/login.tsx"), login);
		expect(
			(await checkProject(context, [join(cwd, "src/login.tsx")])).violations,
		).toEqual([]);
	});

	it("init lienzo, switch to lienzo-alt, then remove restores the original tree", async () => {
		const cwd = mkdtempSync(join(tmpdir(), "forge614-task6-switch-remove-"));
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
		const before = snapshot(cwd);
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
			resolve: async () => "take",
		});
		await removeTheme(cwd);
		expect(snapshot(cwd)).toEqual(before);
	});
});

function snapshot(root: string): Record<string, string> {
	const output: Record<string, string> = {};
	function walk(path: string, prefix = "") {
		for (const name of readdirSync(path, { withFileTypes: true })) {
			const rel = prefix ? `${prefix}/${name.name}` : name.name;
			if (name.isDirectory()) walk(join(path, name.name), rel);
			else output[rel] = readFileSync(join(path, name.name)).toString("base64");
		}
	}
	walk(root);
	return output;
}
