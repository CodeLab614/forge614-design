import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import {
	link,
	mkdir,
	readdir,
	readFile,
	rm,
	unlink,
	writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { readRegistryVersions } from "../../apps/web/src/lib/registry/storage";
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
): Promise<{ manifestPath: string; itemCount: number }> {
	if (!isRegistryVersion(options.version))
		throw new Error(
			`Versión inválida: ${options.version}. Usa semver sin "v", por ejemplo 0.1.0.`,
		);
	const repoRoot = resolve(options.repoRoot);
	const registryRoot = join(repoRoot, "apps/web/registry");
	const versionsDir = join(registryRoot, "versions");
	const storeDir = join(registryRoot, "store");
	const manifestPath = join(versionsDir, `${options.version}.json`);
	if (readRegistryVersions(registryRoot).includes(options.version))
		throw new Error(
			`La versión ${options.version} ya existe; no se sobrescribe.`,
		);

	const stagingRoot = join(repoRoot, ".registry-staging");
	const stagingDir = join(stagingRoot, `${options.version}-${process.pid}`);
	const buildDir = join(stagingRoot, `${options.version}-${process.pid}-out`);
	const writtenStoreFiles: string[] = [];
	const storeTempFiles: string[] = [];
	let manifestTempPath: string | undefined;
	let manifestCommitted = false;
	try {
		const built = await buildRegistry({
			catalog: ICON_CATALOG,
			iconsSrcDir: join(repoRoot, "packages/icons/src"),
			themesDir: join(repoRoot, "packages/themes"),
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
		if (readRegistryVersions(registryRoot).includes(options.version))
			throw new Error(
				`La versión ${options.version} ya existe; no se sobrescribe.`,
			);
		await mkdir(storeDir, { recursive: true });
		await mkdir(versionsDir, { recursive: true });
		const files: Record<string, string> = {};
		const collectFiles = async (
			directory: string,
			prefix = "",
		): Promise<string[]> => {
			const entries = await readdir(directory, { withFileTypes: true });
			const paths: string[] = [];
			for (const entry of entries) {
				const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
				if (entry.isDirectory())
					paths.push(
						...(await collectFiles(join(directory, entry.name), relativePath)),
					);
				else if (entry.isFile()) paths.push(relativePath);
			}
			return paths;
		};
		for (const relativePath of (await collectFiles(buildDir)).sort()) {
			const content = await readFile(join(buildDir, relativePath));
			const hash = createHash("sha256").update(content).digest("hex");
			const storePath = join(storeDir, `${hash}.json`);
			files[relativePath] = hash;
			if (existsSync(storePath)) {
				const existing = await readFile(storePath);
				if (createHash("sha256").update(existing).digest("hex") !== hash)
					throw new Error(`El almacén contiene contenido alterado: ${hash}.`);
				continue;
			}
			const storeTempPath = `${storePath}.${randomUUID()}.tmp`;
			storeTempFiles.push(storeTempPath);
			await writeFile(storeTempPath, content, { flag: "wx" });
			try {
				await link(storeTempPath, storePath);
				writtenStoreFiles.push(storePath);
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
				const existing = await readFile(storePath);
				if (createHash("sha256").update(existing).digest("hex") !== hash)
					throw new Error(`El almacén contiene contenido alterado: ${hash}.`);
			}
		}
		const manifest = {
			version: options.version,
			files: Object.fromEntries(
				Object.entries(files).sort(([a], [b]) => a.localeCompare(b)),
			),
		};
		manifestTempPath = `${manifestPath}.${process.pid}.tmp`;
		await writeFile(
			manifestTempPath,
			`${JSON.stringify(manifest, null, "\t")}\n`,
			{ flag: "wx" },
		);
		try {
			await link(manifestTempPath, manifestPath);
			manifestCommitted = true;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "EEXIST")
				throw new Error(
					`La versión ${options.version} ya existe; no se sobrescribe.`,
				);
			throw error;
		}
		return { manifestPath, itemCount: built.registry.items.length };
	} finally {
		await Promise.all([
			rm(stagingDir, { recursive: true, force: true }),
			rm(buildDir, { recursive: true, force: true }),
		]);
		if (manifestTempPath) await unlink(manifestTempPath).catch(() => {});
		await Promise.all(
			storeTempFiles.map((path) => unlink(path).catch(() => {})),
		);
		if (!manifestCommitted)
			await Promise.all(
				writtenStoreFiles.map((path) => rm(path, { force: true })),
			);
		if (!manifestCommitted) {
			await rm(storeDir).catch(() => {});
			await rm(versionsDir).catch(() => {});
		}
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
		`Registry ${version} publicado en ${result.manifestPath} (${result.itemCount} piezas).`,
	);
}

if (import.meta.main)
	main(process.argv.slice(2)).catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
