import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { materializeRegistry } from "../../../../apps/web/src/lib/registry/storage";
import {
	buildRegistry,
	writeStaging,
} from "../../../../scripts/registry/items";
import { checkProject, loadCheckContext } from "../check";
import { fingerprint } from "../fingerprint";
import { readLock } from "../lock";
import { addComponent } from "./add";
import { installTheme } from "./install";
import { projectStatus } from "./status";

const repositoryRoot = resolve(import.meta.dirname, "../../../..");
let registryRoot = "";
let registryTempRoot = "";
const temporaryProjects: string[] = [];

function project(config: "components" | "tsconfig" = "components"): string {
	const cwd = mkdtempSync(join(tmpdir(), "forge614-cli-project-"));
	temporaryProjects.push(cwd);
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
	if (config === "components") {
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
	} else {
		writeFileSync(
			join(cwd, "tsconfig.json"),
			JSON.stringify({
				compilerOptions: { baseUrl: ".", paths: { "@/*": ["src/*"] } },
			}),
		);
	}
	return cwd;
}

beforeAll(async () => {
	registryTempRoot = mkdtempSync(join(tmpdir(), "forge614-cli-registry-"));
	const storeRoot = join(registryTempRoot, "registry");
	const materializedRoot = join(registryTempRoot, "public/r");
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
		{
			recursive: true,
		},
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
	const buildResult = spawnSync(
		"bunx",
		["shadcn", "build", registryJson, "--output", output, "--cwd", staging],
		{ cwd: repositoryRoot, encoding: "utf8", timeout: 120_000 },
	);
	if (buildResult.status !== 0)
		throw new Error(`shadcn build failed: ${buildResult.stderr}`);
	const builtFiles = readdirSync(output, {
		recursive: true,
		withFileTypes: true,
	});
	const manifestFiles: Record<string, string> = {};
	for (const entry of builtFiles) {
		if (!entry.isFile()) continue;
		const absolutePath = join(entry.parentPath, entry.name);
		const relativePath = absolutePath
			.slice(output.length + 1)
			.replaceAll("\\", "/");
		const bytes = readFileSync(absolutePath);
		const hash = createHash("sha256").update(bytes).digest("hex");
		manifestFiles[relativePath] = hash;
		mkdirSync(join(storeRoot, "store"), { recursive: true });
		writeFileSync(join(storeRoot, "store", `${hash}.json`), bytes);
	}
	mkdirSync(join(storeRoot, "versions"), { recursive: true });
	writeFileSync(
		join(storeRoot, "versions/0.1.0.json"),
		JSON.stringify({ version: "0.1.0", files: manifestFiles }),
	);
	await materializeRegistry(storeRoot, materializedRoot);
	registryRoot = join(materializedRoot, "0.1.0");
}, 120_000);

afterAll(async () => {
	if (registryTempRoot)
		await rm(registryTempRoot, { recursive: true, force: true });
	await Promise.all(
		temporaryProjects.map((cwd) => rm(cwd, { recursive: true, force: true })),
	);
});

describe("theme installation", () => {
	it("init writes every theme file and a lock whose fingerprints match", async () => {
		const cwd = project();
		const packageCalls: string[][] = [];
		const lock = await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: ["codex"],
			hookCommand: "npx forge614-design",
			installPackages: async (packages) => {
				packageCalls.push(packages);
			},
		});
		expect(Object.keys(lock.files)).toContain(
			".agents/forge614-design/theme.json",
		);
		for (const [path, hash] of Object.entries(lock.files))
			expect(fingerprint(readFileSync(join(cwd, path)))).toBe(hash);
		expect(Object.keys(lock.files)).not.toContain("src/styles/tailwind.css");
		expect(
			readFileSync(join(cwd, "src/styles/lienzo/tokens.css"), "utf8"),
		).toBeTruthy();
		expect(
			readFileSync(join(cwd, "src/styles/tailwind.css"), "utf8"),
		).toContain('@import "./lienzo/tokens.css";');
		expect(packageCalls.length).toBeGreaterThan(0);
		const context = await loadCheckContext(cwd);
		const login = readFileSync(
			join(repositoryRoot, "packages/themes/lienzo/reference/login.tsx"),
			"utf8",
		).replaceAll("../components/", "@/components/lienzo/");
		writeFileSync(join(cwd, "src/login.tsx"), login);
		expect(
			(await checkProject(context, [join(cwd, "src/login.tsx")])).violations,
		).toEqual([]);
	});

	it("add refuses a component from another theme", async () => {
		const cwd = project();
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		await expect(
			addComponent(cwd, "component/lienzo-alt/button"),
		).rejects.toThrow(/lienzo/i);
	});

	it("add installs a missing component from the installed theme", async () => {
		const cwd = project();
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		const lock = await readLock(cwd);
		const buttonPath = join(cwd, "src/components/lienzo/button.tsx");
		if (lock) delete lock.files["src/components/lienzo/button.tsx"];
		if (lock) await (await import("../lock")).writeLock(cwd, lock);
		await import("node:fs/promises").then(({ rm }) => rm(buttonPath));
		await addComponent(cwd, "button", {
			registry: registryRoot,
			installPackages: async () => {},
		});
		expect(readFileSync(buttonPath, "utf8")).toContain("export const Button");
		expect(
			(await readLock(cwd))?.files["src/components/lienzo/button.tsx"],
		).toBeTruthy();
	});

	it.each(["folder", "file URL"])(
		"add after init keeps the pinned version when registry source is a %s",
		async (sourceKind) => {
			const cwd = project();
			const source =
				sourceKind === "folder"
					? registryRoot
					: (await import("node:url")).pathToFileURL(`${registryRoot}/`).href;
			const lock = await installTheme({
				cwd,
				theme: "lienzo",
				registry: source,
				agents: [],
				hookCommand: "npx forge614-design",
				installPackages: async () => {},
			});
			expect(lock.registryUrl).toMatch(/\/0\.1\.0\/$/);
			delete lock.files["src/components/lienzo/button.tsx"];
			await (await import("../lock")).writeLock(cwd, lock);
			await import("node:fs/promises").then(({ rm }) =>
				rm(join(cwd, "src/components/lienzo/button.tsx")),
			);
			await expect(
				addComponent(cwd, "button", { installPackages: async () => {} }),
			).resolves.toBeUndefined();
			const installedPath = join(cwd, "src/components/lienzo/button.tsx");
			const registryItem = JSON.parse(
				readFileSync(
					join(registryRoot, "component/lienzo/button.json"),
					"utf8",
				),
			) as { files: Array<{ target: string; content: string }> };
			const registryFile = registryItem.files.find((file) =>
				file.target.endsWith("/button.tsx"),
			);
			expect(registryFile).toBeDefined();
			if (!registryFile) throw new Error("Registry button file is missing.");
			const installedContent = readFileSync(installedPath, "utf8");
			expect(installedContent).toBe(registryFile.content);
			expect(
				(await readLock(cwd))?.files["src/components/lienzo/button.tsx"],
			).toBe(fingerprint(installedContent));
		},
	);

	it("add uses the registry version recorded in the lock", async () => {
		const cwd = project();
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		const lock = await readLock(cwd);
		if (!lock) throw new Error("Test installation did not write a lock.");
		delete lock.files["src/components/lienzo/button.tsx"];
		await (await import("../lock")).writeLock(cwd, lock);
		await import("node:fs/promises").then(({ rm }) =>
			rm(join(cwd, "src/components/lienzo/button.tsx")),
		);
		const latestRegistry = join(registryTempRoot, "public/r/0.2.0");
		cpSync(registryRoot, latestRegistry, { recursive: true });
		const latestItemPath = join(latestRegistry, "component/lienzo/button.json");
		const latestItem = JSON.parse(readFileSync(latestItemPath, "utf8"));
		latestItem.files[0].content += "\\n// latest registry marker\\n";
		writeFileSync(latestItemPath, JSON.stringify(latestItem));
		await addComponent(cwd, "button", {
			registry: latestRegistry,
			installPackages: async () => {},
		});
		expect(
			readFileSync(join(cwd, "src/components/lienzo/button.tsx"), "utf8"),
		).not.toContain("latest registry marker");
	});

	it("add pins prerelease registry versions", async () => {
		const cwd = project();
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		const prereleaseRoot = join(registryTempRoot, "public/r/0.1.0-beta.1");
		cpSync(registryRoot, prereleaseRoot, { recursive: true });
		writeFileSync(
			join(prereleaseRoot, "version.json"),
			JSON.stringify({ version: "0.1.0-beta.1" }),
		);
		const lock = await readLock(cwd);
		if (!lock) throw new Error("Test installation did not write a lock.");
		lock.registryVersion = "0.1.0-beta.1";
		delete lock.files["src/components/lienzo/button.tsx"];
		await (await import("../lock")).writeLock(cwd, lock);
		await import("node:fs/promises").then(({ rm }) =>
			rm(join(cwd, "src/components/lienzo/button.tsx")),
		);
		await expect(
			addComponent(cwd, "button", {
				registry: registryRoot,
				installPackages: async () => {},
			}),
		).resolves.toBeUndefined();
	});

	it("status lists a hand-edited file as customized", async () => {
		const cwd = project();
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		const locked = await readLock(cwd);
		const file = Object.keys(locked?.files ?? {}).find((entry) =>
			entry.endsWith("/button.tsx"),
		);
		expect(file).toBeTruthy();
		if (file)
			writeFileSync(
				join(cwd, file),
				`${readFileSync(join(cwd, file), "utf8")}\n// changed\n`,
			);
		expect((await projectStatus(cwd)).customized).toContain(file);
	});

	it("status treats changed quotes as customized", async () => {
		const cwd = project();
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		const button = join(cwd, "src/components/lienzo/button.tsx");
		const text = readFileSync(button, "utf8");
		writeFileSync(button, text.replaceAll('"', "'"));
		expect((await projectStatus(cwd)).customized).toContain(
			"src/components/lienzo/button.tsx",
		);
	});

	it("status does not flag a file converted to CRLF", async () => {
		const cwd = project();
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		const lock = await readLock(cwd);
		const file = Object.keys(lock?.files ?? {}).find((entry) =>
			entry.endsWith("/button.tsx"),
		);
		if (file)
			writeFileSync(
				join(cwd, file),
				readFileSync(join(cwd, file), "utf8").replace(/\n/g, "\r\n"),
			);
		expect((await projectStatus(cwd)).customized).not.toContain(file);
	});

	it("check exits 1 with violations and 0 without", async () => {
		const cwd = project();
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		const cli = join(repositoryRoot, "packages/cli/src/bin.ts");
		writeFileSync(
			join(cwd, "src/bad.tsx"),
			'export const Bad = () => <button className="border-red-500">Bad</button>;\n',
		);
		const failing = spawnSync("bun", [cli, "check", "--cwd", cwd], {
			cwd,
			encoding: "utf8",
		});
		expect(failing.status).toBe(1);
		writeFileSync(
			join(cwd, "src/good.tsx"),
			'export const Good = () => <div className="bg-ink text-fg">Good</div>;\n',
		);
		const passing = spawnSync(
			"bun",
			[cli, "check", "src/good.tsx", "--cwd", cwd],
			{ cwd, encoding: "utf8" },
		);
		expect(passing.status).toBe(0);
	});

	it("resolves @/ from tsconfig when components.json is absent", async () => {
		const cwd = project("tsconfig");
		const lock = await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		expect(Object.keys(lock.files)).toContain(
			"src/components/lienzo/button.tsx",
		);
	});

	it("installs when cwd is reached through a symlink", async () => {
		const actual = project();
		const alias = join(actual, "..", "forge614-cli-project-link");
		temporaryProjects.push(alias);
		symlinkSync(actual, alias, "dir");
		await expect(
			installTheme({
				cwd: alias,
				theme: "lienzo",
				registry: registryRoot,
				agents: [],
				hookCommand: "npx forge614-design",
				installPackages: async () => {},
			}),
		).resolves.toBeTruthy();
		expect(await readLock(actual)).not.toBeNull();
	});

	it("does not overwrite an existing compatible cn utility", async () => {
		const cwd = project();
		mkdirSync(join(cwd, "src/lib"), { recursive: true });
		writeFileSync(
			join(cwd, "src/lib/utils.ts"),
			'import { clsx } from "clsx";\nimport { twMerge } from "tailwind-merge";\nexport function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }\n',
		);
		let installedPackages: string[] = [];
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async (packages) => {
				installedPackages = packages;
			},
		});
		expect(readFileSync(join(cwd, "src/lib/utils.ts"), "utf8")).toContain(
			"twMerge(clsx(inputs))",
		);
		expect((await readLock(cwd))?.files["src/lib/utils.ts"]).toBeUndefined();
		expect(installedPackages).not.toContain("cn@0.5.2");
	});

	it("adopts a file with identical normalized content", async () => {
		const cwd = project();
		const item = JSON.parse(
			readFileSync(join(registryRoot, "component/lienzo/button.json"), "utf8"),
		) as { files: { target: string; content: string }[] };
		const button = item.files[0];
		if (!button) throw new Error("Button registry file is missing.");
		const target = join(cwd, "src/components/lienzo/button.tsx");
		mkdirSync(join(target, ".."), { recursive: true });
		writeFileSync(target, button.content.replace(/\n/g, "\r\n"));
		const lock = await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		expect(lock.files["src/components/lienzo/button.tsx"]).toBe(
			fingerprint(button.content),
		);
	});

	it("adds the tokens import once after Tailwind", async () => {
		const cwd = project();
		writeFileSync(
			join(cwd, "src/styles/tailwind.css"),
			'@import "tailwindcss";\n@import "./lienzo/tokens.css";\n',
		);
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		const styles = readFileSync(join(cwd, "src/styles/tailwind.css"), "utf8");
		expect(styles.indexOf('@import "./lienzo/tokens.css";')).toBeGreaterThan(
			styles.indexOf('@import "tailwindcss";'),
		);
		expect(styles.match(/tokens\.css/g)).toHaveLength(1);
	});

	it("resolves @/ from components.json aliases without tsconfig", async () => {
		const cwd = project();
		await import("node:fs/promises").then(({ rm }) =>
			rm(join(cwd, "tsconfig.json")),
		);
		const lock = await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		expect(Object.keys(lock.files)).toContain("components/lienzo/button.tsx");
	});

	it("aborts all writes on a conflict and allows explicit overwrite", async () => {
		const cwd = project();
		mkdirSync(join(cwd, "src/components/lienzo"), { recursive: true });
		writeFileSync(join(cwd, "src/components/lienzo/button.tsx"), "custom\n");
		await expect(
			installTheme({
				cwd,
				theme: "lienzo",
				registry: registryRoot,
				agents: [],
				hookCommand: "npx forge614-design",
			}),
		).rejects.toThrow(/conflict/i);
		expect(
			readFileSync(join(cwd, "src/components/lienzo/button.tsx"), "utf8"),
		).toBe("custom\n");
		expect(() =>
			readFileSync(join(cwd, ".agents/forge614-design/theme.json")),
		).toThrow();
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			resolveConflict: async () => "overwrite" as const,
			installPackages: async () => {},
		});
		expect(
			readFileSync(join(cwd, "src/components/lienzo/button.tsx"), "utf8"),
		).not.toBe("custom\n");
	});

	it("rejects a target outside the project", async () => {
		const cwd = project();
		const tsconfig = JSON.parse(
			readFileSync(join(cwd, "tsconfig.json"), "utf8"),
		);
		tsconfig.compilerOptions.paths["@/*"] = ["../../outside/*"];
		writeFileSync(join(cwd, "tsconfig.json"), JSON.stringify(tsconfig));
		await expect(
			installTheme({
				cwd,
				theme: "lienzo",
				registry: registryRoot,
				agents: [],
				hookCommand: "npx forge614-design",
				installPackages: async () => {},
			}),
		).rejects.toThrow(/outside|project/i);
	});

	it("rejects a target that escapes through a symlink", async () => {
		const cwd = project();
		const outside = mkdtempSync(join(tmpdir(), "forge614-cli-outside-"));
		temporaryProjects.push(outside);
		symlinkSync(outside, join(cwd, "src/components"));
		await expect(
			installTheme({
				cwd,
				theme: "lienzo",
				registry: registryRoot,
				agents: [],
				hookCommand: "npx forge614-design",
				installPackages: async () => {},
			}),
		).rejects.toThrow(/symbolic link|outside/i);
	});

	it("rejects a dangling symlink before writing through it", async () => {
		const cwd = project();
		const outside = join(cwd, "..", "forge614-outside-missing", "button.tsx");
		mkdirSync(join(cwd, "src/components/lienzo"), { recursive: true });
		symlinkSync(outside, join(cwd, "src/components/lienzo/button.tsx"));
		await expect(
			installTheme({
				cwd,
				theme: "lienzo",
				registry: registryRoot,
				agents: [],
				hookCommand: "npx forge614-design",
				installPackages: async () => {},
			}),
		).rejects.toThrow(/symbolic link/i);
	});

	it("validates an absolute global stylesheet target before reading or writing it", async () => {
		const cwd = project();
		const componentsPath = join(cwd, "components.json");
		const components = JSON.parse(readFileSync(componentsPath, "utf8"));
		components.tailwind.css = join(cwd, "..", "outside-tailwind.css");
		writeFileSync(componentsPath, JSON.stringify(components));
		await expect(
			installTheme({
				cwd,
				theme: "lienzo",
				registry: registryRoot,
				agents: [],
				hookCommand: "npx forge614-design",
				installPackages: async () => {},
			}),
		).rejects.toThrow(
			'Registry target "<global stylesheet>" resolves outside the project.',
		);
	});

	it("rejects a global stylesheet target containing parent traversal", async () => {
		const cwd = project();
		const componentsPath = join(cwd, "components.json");
		const components = JSON.parse(readFileSync(componentsPath, "utf8"));
		components.tailwind.css = "../../outside/tailwind.css";
		writeFileSync(componentsPath, JSON.stringify(components));
		await expect(
			installTheme({
				cwd,
				theme: "lienzo",
				registry: registryRoot,
				agents: [],
				hookCommand: "npx forge614-design",
				installPackages: async () => {},
			}),
		).rejects.toThrow(
			'Registry target "<global stylesheet>" resolves outside the project.',
		);
	});

	it("inserts tokens after Tailwind import options and preserves CRLF", async () => {
		const { insertTokensImport } = await import("./install");
		expect(
			insertTokensImport(
				"@import 'tailwindcss/utilities.css' source(\"./src\");\r\n.a { color: red; }\r\n",
				"./tokens.css",
			),
		).toBe(
			'@import \'tailwindcss/utilities.css\' source("./src");\r\n@import "./tokens.css";\r\n.a { color: red; }\r\n',
		);
	});

	it("inserts tokens after initial imports or before rules", async () => {
		const { insertTokensImport } = await import("./install");
		expect(
			insertTokensImport('@import "reset.css";\n.a {}\n', "./tokens.css"),
		).toBe('@import "reset.css";\n@import "./tokens.css";\n.a {}\n');
		expect(insertTokensImport(".a {}\n", "./tokens.css")).toBe(
			'@import "./tokens.css";\n.a {}\n',
		);
	});

	it.each([
		[
			"leading comment",
			'/* header */\n@import "tailwindcss";\n.a {}\n',
			'/* header */\n@import "tailwindcss";\n@import "./tokens.css";\n.a {}\n',
		],
		[
			"charset and layer prelude",
			'@charset "UTF-8";\n@layer reset, base;\n@import "tailwindcss";\n.a {}\n',
			'@charset "UTF-8";\n@layer reset, base;\n@import "tailwindcss";\n@import "./tokens.css";\n.a {}\n',
		],
		[
			"multiline imports",
			'@import\n  "reset.css";\n@import\n  "tailwindcss";\n.a {}\n',
			'@import\n  "reset.css";\n@import\n  "tailwindcss";\n@import "./tokens.css";\n.a {}\n',
		],
	])("parses a CSS prelude with %s", async (_name, input, expected) => {
		const { insertTokensImport } = await import("./install");
		expect(insertTokensImport(input, "./tokens.css")).toBe(expected);
	});

	it("inserts tokens directly after an import when rules share its line", async () => {
		const { insertTokensImport } = await import("./install");
		expect(
			insertTokensImport('@import "tailwindcss"; body{a:b}\n', "./tokens.css"),
		).toBe('@import "tailwindcss";\n@import "./tokens.css";\n body{a:b}\n');
	});

	it("moves past a trailing CSS comment after the import", async () => {
		const { insertTokensImport } = await import("./install");
		expect(
			insertTokensImport(
				'@import "tailwindcss"; /* comment */\nbody{a:b}\n',
				"./tokens.css",
			),
		).toBe(
			'@import "tailwindcss"; /* comment */\n@import "./tokens.css";\nbody{a:b}\n',
		);
	});

	it("uses parsed imports rather than route mentions in comments to detect duplicates", async () => {
		const { insertTokensImport } = await import("./install");
		expect(
			insertTokensImport(
				'/* @import "./tokens.css"; */\n@import "../x/tokens.css";\n',
				"./tokens.css",
			),
		).toBe(
			'/* @import "./tokens.css"; */\n@import "../x/tokens.css";\n@import "./tokens.css";\n',
		);
		expect(
			insertTokensImport('@import "./parts/../tokens.css";\n', "./tokens.css"),
		).toBe('@import "./parts/../tokens.css";\n');
	});

	it("does not duplicate tokens when initialized twice", async () => {
		const { insertTokensImport } = await import("./install");
		const once = insertTokensImport('@import "tailwindcss";\n', "./tokens.css");
		expect(insertTokensImport(once, "./tokens.css")).toBe(once);
	});

	it("uses one relative tokens path in the missing stylesheet warning", async () => {
		const cwd = project();
		await import("node:fs/promises").then(({ rm }) =>
			rm(join(cwd, "src/styles/tailwind.css")),
		);
		const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
		try {
			await installTheme({
				cwd,
				theme: "lienzo",
				registry: registryRoot,
				agents: [],
				hookCommand: "npx forge614-design",
				installPackages: async () => {},
			});
			expect(warning.mock.calls.flat().join(" ")).toContain(
				'@import "./lienzo/tokens.css";',
			);
		} finally {
			warning.mockRestore();
		}
	});

	it.each([
		["SCSS line comment", '// scss comment\n@import "tailwindcss";\nbody {}\n'],
		["unclosed block", '@import "tailwindcss";\nbody {\n'],
	])(
		"warns and continues when the global stylesheet has %s",
		async (_kind, original) => {
			const cwd = project();
			const stylesheet = join(cwd, "src/styles/tailwind.css");
			writeFileSync(stylesheet, original);
			const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
			try {
				await expect(
					installTheme({
						cwd,
						theme: "lienzo",
						registry: registryRoot,
						agents: [],
						hookCommand: "npx forge614-design",
						installPackages: async () => {},
					}),
				).resolves.toBeTruthy();
				expect(readFileSync(stylesheet, "utf8")).toBe(original);
				expect(warning.mock.calls.flat().join(" ")).toContain(
					'Could not parse global stylesheet "src/styles/tailwind.css". Add this import: @import "./lienzo/tokens.css";',
				);
			} finally {
				warning.mockRestore();
			}
		},
	);

	it("does not mistake a comment route mention for the tokens import", async () => {
		const cwd = project();
		const stylesheet = join(cwd, "src/styles/tailwind.css");
		writeFileSync(
			stylesheet,
			'/* @import "./lienzo/tokens.css"; */\n@import "../x/tokens.css";\n',
		);
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		expect(readFileSync(stylesheet, "utf8")).toBe(
			'/* @import "./lienzo/tokens.css"; */\n@import "../x/tokens.css";\n@import "./lienzo/tokens.css";\n',
		);
	});

	it("shares compatible cn detection between init and add", async () => {
		const cwd = project();
		mkdirSync(join(cwd, "src/lib"), { recursive: true });
		writeFileSync(
			join(cwd, "src/lib/utils.ts"),
			'import { clsx } from "clsx";\nimport { twMerge } from "tailwind-merge";\nexport function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }\n',
		);
		await installTheme({
			cwd,
			theme: "lienzo",
			registry: registryRoot,
			agents: [],
			hookCommand: "npx forge614-design",
			installPackages: async () => {},
		});
		const lock = await readLock(cwd);
		if (lock) {
			delete lock.files["src/components/lienzo/button.tsx"];
			await (await import("../lock")).writeLock(cwd, lock);
		}
		await import("node:fs/promises").then(({ rm }) =>
			rm(join(cwd, "src/components/lienzo/button.tsx")),
		);
		await expect(
			addComponent(cwd, "button", {
				registry: registryRoot,
				installPackages: async () => {},
			}),
		).resolves.toBeUndefined();
		expect((await readLock(cwd))?.files["src/lib/utils.ts"]).toBeUndefined();
	});

	it("does not write files when validation fails before installation", async () => {
		const cwd = project();
		await expect(
			installTheme({
				cwd,
				theme: "missing",
				registry: registryRoot,
				agents: [],
				hookCommand: "npx forge614-design",
				installPackages: async () => {},
			}),
		).rejects.toThrow();
		expect(() =>
			readFileSync(join(cwd, "src/styles/lienzo/tokens.css")),
		).toThrow();
		expect(await readLock(cwd)).toBeNull();
	});

	it("writes the lock before packages and reports the retry order on package failure", async () => {
		const cwd = project();
		let sawLock = false;
		await expect(
			installTheme({
				cwd,
				theme: "lienzo",
				registry: registryRoot,
				agents: [],
				hookCommand: "npx forge614-design",
				installPackages: async () => {
					sawLock = (await readLock(cwd)) !== null;
					throw new Error("package manager failed");
				},
			}),
		).rejects.toThrow(/run .* install/i);
		expect(sawLock).toBe(true);
		expect(await readLock(cwd)).not.toBeNull();
	});

	it("rejects a utility whose imports or function shape do not match cn", async () => {
		const { isCompatibleCn } = await import("./install");
		for (const source of [
			'import { clsx } from "clsx"; import { twMerge } from "tailwind-merge"; export default function cn(...x: unknown[]) { return twMerge(clsx(x)); }',
			'import { clsx } from "other"; import { twMerge } from "tailwind-merge"; export const cn = (...x: unknown[]) => twMerge(clsx(x));',
			'import { clsx } from "clsx"; import { twMerge } from "other"; export const cn = (...x: unknown[]) => twMerge(clsx(x));',
			'import { clsx } from "clsx"; import { twMerge } from "tailwind-merge"; export const cn = (x: unknown) => twMerge(clsx(x));',
			'import { clsx } from "clsx"; import { twMerge } from "tailwind-merge"; export const cn = (...x: unknown[]) => clsx(twMerge(x));',
			'import { clsx } from "clsx"; import { twMerge } from "tailwind-merge"; export async function cn(...x: unknown[]) { return twMerge(clsx(x)); }',
			'import { clsx } from "clsx"; import { twMerge } from "tailwind-merge"; export function* cn(...x: unknown[]) { return twMerge(clsx(x)); }',
			'import { clsx } from "clsx"; import { twMerge } from "tailwind-merge"; function cn(...x: unknown[]) { return twMerge(clsx(x)); } export type { cn };',
		])
			expect(isCompatibleCn(source)).toBe(false);
		expect(
			isCompatibleCn(
				'import { clsx } from "clsx"; import { twMerge } from "tailwind-merge"; const cn = (...x: unknown[]) => twMerge(clsx(x)); export { cn };',
			),
		).toBe(true);
	});

	it("rejects invalid npm package specs", async () => {
		const { validatePackageSpecs } = await import("./install");
		expect(() =>
			validatePackageSpecs(["react", "@base-ui/react@1.9.0"]),
		).not.toThrow();
		for (const value of [
			"https://example.com/a.tgz",
			"git+https://example.com/a",
			"--force",
			"foo@latest",
			"foo@^1.0.0",
		])
			expect(() => validatePackageSpecs([value])).toThrow(
				/invalid npm package/i,
			);
	});

	it("does not pass an undocumented package separator to package managers", async () => {
		const cwd = project();
		const { packageManagerCommand } = await import("../bin");
		for (const [file, manager, verb] of [
			["bun.lock", "bun", "add"],
			["pnpm-lock.yaml", "pnpm", "add"],
			["yarn.lock", "yarn", "add"],
			["package-lock.json", "npm", "install"],
		] as const) {
			writeFileSync(join(cwd, file), "");
			expect(packageManagerCommand(cwd, ["@base-ui/react@1.9.0"])).toEqual([
				manager,
				[verb, "@base-ui/react@1.9.0"],
			]);
			await import("node:fs/promises").then(({ rm }) => rm(join(cwd, file)));
		}
	});
});
