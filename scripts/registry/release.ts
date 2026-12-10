import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import {
	mkdir,
	readdir,
	readFile,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { isRegistryVersion } from "../../apps/web/src/lib/registry/versions";
import { ICON_CATALOG } from "../../packages/icons/src/generated/catalog";
import { buildRegistry, writeStaging } from "./items";

export interface ReleaseRegistryOptions {
	version: string;
	repoRoot: string;
	build?: (registryJsonPath: string, outDir: string) => Promise<void>;
	format?: (buildDir: string) => Promise<void>;
}

async function runShadcnBuild(
	registryJsonPath: string,
	outDir: string,
	repoRoot: string,
): Promise<void> {
	await new Promise<void>((resolvePromise, reject) => {
		const child = spawn(
			"bunx",
			[
				"shadcn",
				"build",
				registryJsonPath,
				"--output",
				outDir,
				"--cwd",
				dirname(registryJsonPath),
			],
			{ cwd: repoRoot, stdio: "inherit" },
		);
		child.once("error", reject);
		child.once("exit", (code) =>
			code === 0
				? resolvePromise()
				: reject(
						new Error(`shadcn build terminó con código ${code ?? "nulo"}`),
					),
		);
	});
}

async function runBiomeFormat(
	buildDir: string,
	repoRoot: string,
): Promise<void> {
	await new Promise<void>((resolvePromise, reject) => {
		const child = spawn(
			join(repoRoot, "node_modules/.bin/biome"),
			["format", "--write", "--vcs-use-ignore-file=false", buildDir],
			{ cwd: repoRoot, stdio: "inherit" },
		);
		child.once("error", reject);
		child.once("exit", (code) =>
			code === 0
				? resolvePromise()
				: reject(
						new Error(`biome format terminó con código ${code ?? "nulo"}`),
					),
		);
	});
}

export async function releaseRegistry(
	options: ReleaseRegistryOptions,
): Promise<{ outDir: string; itemCount: number }> {
	if (!isRegistryVersion(options.version))
		throw new Error(
			`Versión inválida: ${options.version}. Usa semver sin "v", por ejemplo 0.1.0.`,
		);
	const repoRoot = resolve(options.repoRoot);
	const publicRDir = join(repoRoot, "apps/web/public/r");
	const outDir = join(publicRDir, options.version);
	if (existsSync(outDir))
		throw new Error(
			`La versión ${options.version} ya existe; no se sobrescribe.`,
		);

	const stagingRoot = join(repoRoot, ".registry-staging");
	const stagingDir = join(stagingRoot, `${options.version}-${process.pid}`);
	const buildDir = join(stagingRoot, `${options.version}-${process.pid}-out`);
	try {
		const built = await buildRegistry({
			catalog: ICON_CATALOG,
			iconsSrcDir: join(repoRoot, "packages/icons/src"),
		});
		const registryJsonPath = await writeStaging(stagingDir, built);
		await (
			options.build ??
			((registryPath, outputPath) =>
				runShadcnBuild(registryPath, outputPath, repoRoot))
		)(registryJsonPath, buildDir);
		if (!existsSync(join(buildDir, "registry.json")))
			await writeFile(
				join(buildDir, "registry.json"),
				await readFile(registryJsonPath, "utf8"),
				"utf8",
			);
		const compiledRegistryPath = join(buildDir, "registry.json");
		const registry = JSON.parse(
			await readFile(compiledRegistryPath, "utf8"),
		) as {
			items: {
				files: { content?: string; [key: string]: unknown }[];
				[key: string]: unknown;
			}[];
			[key: string]: unknown;
		};
		registry.items = registry.items.map((item) => ({
			...item,
			files: item.files.map(({ content: _content, ...file }) => file),
		}));
		await writeFile(
			compiledRegistryPath,
			JSON.stringify(registry, null, "\t"),
			"utf8",
		);
		await (
			options.format ?? ((directory) => runBiomeFormat(directory, repoRoot))
		)(buildDir);
		await mkdir(publicRDir, { recursive: true });
		if (existsSync(outDir))
			throw new Error(
				`La versión ${options.version} ya existe; no se sobrescribe.`,
			);
		await rename(buildDir, outDir);
		return { outDir, itemCount: built.registry.items.length };
	} finally {
		await Promise.all([
			rm(stagingDir, { recursive: true, force: true }),
			rm(buildDir, { recursive: true, force: true }),
		]);
		try {
			if ((await readdir(stagingRoot)).length === 0)
				await rm(stagingRoot, { recursive: true, force: true });
		} catch {
			// The staging root may not exist when validation fails early.
		}
	}
}

async function main(args: readonly string[]): Promise<void> {
	const versionIndex = args.indexOf("--version");
	const version = versionIndex >= 0 ? args[versionIndex + 1] : undefined;
	if (!version) throw new Error("Falta --version. Ejemplo: --version 0.1.0.");
	const result = await releaseRegistry({ version, repoRoot: process.cwd() });
	console.log(
		`Registry ${version} publicado en ${result.outDir} (${result.itemCount} piezas).`,
	);
}

if (import.meta.main)
	main(process.argv.slice(2)).catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
