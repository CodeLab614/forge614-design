import { execFileSync, spawnSync } from "node:child_process";
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ICON_CATALOG } from "../../../packages/icons/src/generated/catalog";
import { buildRegistry, writeStaging } from "../../../scripts/registry/items";
import { installTheme } from "./install/install";

const repositoryRoot = resolve(import.meta.dirname, "../../..");
const cli = join(repositoryRoot, "packages/cli/src/bin.ts");
let registryRoot = "";
let registryTempRoot = "";
const projects: string[] = [];

function project(): string {
	const cwd = mkdtempSync(join(tmpdir(), "forge614-bin-"));
	projects.push(cwd);
	mkdirSync(join(cwd, "src/styles"), { recursive: true });
	writeFileSync(
		join(cwd, "src/styles/tailwind.css"),
		'@import "tailwindcss";\n',
	);
	writeFileSync(
		join(cwd, "tsconfig.json"),
		JSON.stringify({
			compilerOptions: { baseUrl: ".", paths: { "@/*": ["src/*"] } },
		}),
	);
	writeFileSync(
		join(cwd, "components.json"),
		JSON.stringify({
			tailwind: { css: "src/styles/tailwind.css" },
			aliases: {
				components: "@/components",
				ui: "@/components/ui",
				utils: "@/lib/utils",
			},
		}),
	);
	return cwd;
}

beforeAll(async () => {
	registryTempRoot = mkdtempSync(join(tmpdir(), "forge614-bin-registry-"));
	const iconsSrcDir = join(registryTempRoot, "packages/icons/src");
	const themesDir = join(registryTempRoot, "packages/themes");
	mkdirSync(iconsSrcDir, { recursive: true });
	mkdirSync(themesDir, { recursive: true });
	cpSync(join(repositoryRoot, "packages/icons/src"), iconsSrcDir, {
		recursive: true,
	});
	cpSync(
		join(repositoryRoot, "packages/themes/lienzo"),
		join(themesDir, "lienzo"),
		{ recursive: true },
	);
	cpSync(
		join(repositoryRoot, "packages/cli/fixtures/themes/lienzo-alt"),
		join(themesDir, "lienzo-alt"),
		{ recursive: true },
	);
	const result = await buildRegistry({
		catalog: ICON_CATALOG,
		iconsSrcDir,
		themesDir,
	});
	const staging = join(registryTempRoot, "staging");
	const output = join(registryTempRoot, "built");
	const registryJson = await writeStaging(staging, result);
	execFileSync(
		join(repositoryRoot, "node_modules/.bin/shadcn"),
		["build", registryJson, "--output", output, "--cwd", staging],
		{ cwd: repositoryRoot, stdio: "pipe", timeout: 120_000 },
	);
	registryRoot = join(registryTempRoot, "registry/0.1.0");
	mkdirSync(registryRoot, { recursive: true });
	cpSync(output, registryRoot, { recursive: true });
}, 120_000);

afterAll(() => {
	if (registryTempRoot)
		rmSync(registryTempRoot, { recursive: true, force: true });
	for (const cwd of projects) rmSync(cwd, { recursive: true, force: true });
});

function run(cwd: string, ...args: string[]) {
	return spawnSync("bun", [cli, ...args, "--cwd", cwd], {
		cwd,
		encoding: "utf8",
	});
}

describe("CLI argument handling", () => {
	it("rejects unknown options with their name", () => {
		const cwd = project();
		const result = run(cwd, "status", "--unknown-option");
		expect(result.status).toBe(1);
		expect(result.stderr).toContain("--unknown-option");
	});

	it("init -y stops on conflicts without writing files", () => {
		const cwd = project();
		mkdirSync(join(cwd, "src/components/lienzo"), { recursive: true });
		writeFileSync(join(cwd, "src/components/lienzo/button.tsx"), "custom\n");
		const result = spawnSync(
			"bun",
			[cli, "init", "lienzo", "--registry", registryRoot, "--cwd", cwd, "-y"],
			{ cwd, encoding: "utf8" },
		);
		expect(result.status).toBe(1);
		expect(
			readFileSync(join(cwd, "src/components/lienzo/button.tsx"), "utf8"),
		).toBe("custom\n");
		expect(() =>
			readFileSync(join(cwd, ".agents/forge614-design/theme.json")),
		).toThrow();
	});

	it("prints status --json", async () => {
		const cwd = project();
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		const result = run(cwd, "status", "--json");
		expect(result.status).toBe(0);
		expect(JSON.parse(result.stdout).theme).toBe("lienzo");
	});

	it("reports customized files as warnings without failing check", async () => {
		const cwd = project();
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		const buttonPath = join(cwd, "src/components/lienzo/button.tsx");
		writeFileSync(
			buttonPath,
			`${readFileSync(buttonPath, "utf8")}\n// user edit\n`,
		);
		const result = run(cwd, "check");
		expect(result.status).toBe(0);
		expect(result.stderr).toContain("Customized:");
	});
});
