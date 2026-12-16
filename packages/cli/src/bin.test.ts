import { execFileSync, spawnSync } from "node:child_process";
import {
	chmodSync,
	cpSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildRegistry, writeStaging } from "../../../scripts/registry/items";
import { runCli } from "./bin";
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
	for (const path of [
		"contract.ts",
		"geometry.ts",
		"factory-core.ts",
		"resolve.ts",
		"resolve/types.ts",
		"web/factory.tsx",
		"native/factory.tsx",
	])
		cpSync(
			join(repositoryRoot, "packages/icons/src", path),
			join(iconsSrcDir, path),
			{ recursive: true },
		);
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
		catalog: [],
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
	const latest = join(registryTempRoot, "registry/0.2.0");
	cpSync(registryRoot, latest, { recursive: true });
	const manifestItemPath = join(latest, "theme/lienzo/manifest.json");
	const manifestItem = JSON.parse(readFileSync(manifestItemPath, "utf8"));
	for (const file of manifestItem.files as Array<{
		target: string;
		content: string;
	}>)
		if (file.target.endsWith("/theme.json")) {
			const manifest = JSON.parse(file.content);
			manifest.version = "1.1.0";
			file.content = JSON.stringify(manifest, null, 2);
		}
	writeFileSync(manifestItemPath, JSON.stringify(manifestItem));
	writeFileSync(
		join(registryTempRoot, "registry/version.json"),
		JSON.stringify({ version: "0.2.0" }),
	);
}, 120_000);

afterAll(async () => {
	if (registryTempRoot)
		await rm(registryTempRoot, { recursive: true, force: true });
	await Promise.all(
		projects.map((cwd) => rm(cwd, { recursive: true, force: true })),
	);
});

function run(cwd: string, ...args: string[]) {
	return spawnSync("bun", [cli, ...args, "--cwd", cwd], {
		cwd,
		encoding: "utf8",
	});
}

describe("CLI argument handling", () => {
	it("skips package installation only when the test-only switch is set", async () => {
		const skippedCwd = project();
		const installedCwd = project();
		writeFileSync(join(skippedCwd, "bun.lock"), "{}\n");
		writeFileSync(join(installedCwd, "bun.lock"), "{}\n");
		const fakeBin = mkdtempSync(join(tmpdir(), "forge614-fake-pm-"));
		projects.push(fakeBin);
		const marker = join(fakeBin, "called");
		const executable = join(fakeBin, "bun");
		writeFileSync(executable, `#!/bin/sh\nprintf called > "${marker}"\n`);
		chmodSync(executable, 0o755);
		const previousPath = process.env.PATH;
		const previousSwitch = process.env.FORGE614_DESIGN_SKIP_PACKAGE_INSTALL;
		process.env.PATH = `${fakeBin}:${previousPath ?? ""}`;
		try {
			process.env.FORGE614_DESIGN_SKIP_PACKAGE_INSTALL = "1";
			expect(
				await runCli([
					"init",
					"lienzo",
					"--agent",
					"claude-code",
					"-y",
					"--cwd",
					skippedCwd,
					"--registry",
					registryRoot,
				]),
			).toBe(0);
			expect(() => readFileSync(marker)).toThrow();
			process.env.FORGE614_DESIGN_SKIP_PACKAGE_INSTALL = "0";
			expect(
				await runCli([
					"init",
					"lienzo",
					"--agent",
					"claude-code",
					"-y",
					"--cwd",
					installedCwd,
					"--registry",
					registryRoot,
				]),
			).toBe(0);
			expect(readFileSync(marker, "utf8")).toBe("called");
		} finally {
			if (previousPath === undefined) delete process.env.PATH;
			else process.env.PATH = previousPath;
			if (previousSwitch === undefined)
				delete process.env.FORGE614_DESIGN_SKIP_PACKAGE_INSTALL;
			else process.env.FORGE614_DESIGN_SKIP_PACKAGE_INSTALL = previousSwitch;
		}
	});

	it.each([{ args: ["--yes"] }, { args: [] }])(
		"update preserves custom files and reports them",
		async ({ args }) => {
			const cwd = project();
			await installTheme({
				cwd,
				theme: "lienzo",
				registry: registryRoot,
				agents: [],
				hookCommand: "forge614-design",
			});
			const button = join(cwd, "src/components/lienzo/button.tsx");
			writeFileSync(button, `${readFileSync(button, "utf8")}\n// custom\n`);
			const messages: string[] = [];
			const log = console.log;
			console.log = (message?: unknown) => messages.push(String(message));
			try {
				expect(
					await runCli(["update", "--cwd", cwd, ...args], {
						installPackages: () => async () => {},
					}),
				).toBe(0);
			} finally {
				console.log = log;
			}
			expect(messages.join(" ")).toContain("Preserved customized files");
			expect(readFileSync(button, "utf8")).toContain("// custom");
		},
	);

	it.each([{ args: ["--yes"] }, { args: [] }])(
		"remove preserves custom files and reports them",
		async ({ args }) => {
			const cwd = project();
			await installTheme({
				cwd,
				theme: "lienzo",
				registry: registryRoot,
				agents: [],
				hookCommand: "forge614-design",
			});
			const button = join(cwd, "src/components/lienzo/button.tsx");
			writeFileSync(button, `${readFileSync(button, "utf8")}\n// custom\n`);
			const messages: string[] = [];
			const log = console.log;
			const warn = console.warn;
			console.log = (message?: unknown) => messages.push(String(message));
			console.warn = (message?: unknown) => messages.push(String(message));
			try {
				expect(await runCli(["remove", "--cwd", cwd, ...args])).toBe(0);
			} finally {
				console.log = log;
				console.warn = warn;
			}
			expect(messages.join(" ")).toContain("Preserved customized files");
			expect(readFileSync(button, "utf8")).toContain("// custom");
		},
	);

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
			[
				cli,
				"init",
				"lienzo",
				"--agent",
				"claude-code",
				"--registry",
				registryRoot,
				"--cwd",
				cwd,
				"-y",
			],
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
