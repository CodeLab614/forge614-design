import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { materializeRegistry } from "../../apps/web/src/lib/registry/storage";

const repoRoot = process.cwd();
const registryRoot = join(repoRoot, "apps/web/registry");
const publicRDir = join(repoRoot, "apps/web/public/r");
const versions = ["0.1.0", "0.2.0"];

async function collectFiles(directory: string): Promise<string[]> {
	const entries = await readdir(directory, { withFileTypes: true });
	const paths: string[] = [];
	for (const entry of entries) {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) paths.push(...(await collectFiles(path)));
		else if (entry.isFile()) paths.push(path);
	}
	return paths;
}

async function main(): Promise<void> {
	const expected = new Map<string, Buffer>();
	for (const version of versions) {
		const prefix = `apps/web/public/r/${version}/`;
		const paths = execFileSync(
			"git",
			[
				"ls-tree",
				"-r",
				"--name-only",
				"6c47701",
				"--",
				`apps/web/public/r/${version}`,
			],
			{ cwd: repoRoot, encoding: "utf8" },
		)
			.trim()
			.split("\n")
			.filter(Boolean);
		const files: Record<string, string> = {};
		for (const gitPath of paths) {
			const relativePath = gitPath.slice(prefix.length);
			const gitContent = execFileSync("git", ["show", `6c47701:${gitPath}`], {
				cwd: repoRoot,
				encoding: "buffer",
				maxBuffer: 50 * 1024 * 1024,
			});
			const workingContent = await readFile(
				join(publicRDir, version, relativePath),
			);
			if (!workingContent.equals(gitContent))
				throw new Error(`${gitPath} no coincide con 6c47701.`);
			const key = `${version}/${relativePath}`;
			expected.set(key, gitContent);
			const hash = createHash("sha256").update(gitContent).digest("hex");
			files[relativePath] = hash;
			const storePath = join(registryRoot, "store", `${hash}.json`);
			await mkdir(join(registryRoot, "store"), { recursive: true });
			try {
				const existing = await readFile(storePath);
				if (!existing.equals(gitContent))
					throw new Error(`Huella alterada: ${hash}.`);
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
				await writeFile(storePath, gitContent, { flag: "wx" });
			}
		}
		const workingPaths = (await collectFiles(join(publicRDir, version)))
			.map((path) =>
				relative(join(publicRDir, version), path).split("\\").join("/"),
			)
			.sort();
		if (
			JSON.stringify(Object.keys(files).sort()) !== JSON.stringify(workingPaths)
		)
			throw new Error(`${version}: la lista de rutas no coincide con Git.`);
		await mkdir(join(registryRoot, "versions"), { recursive: true });
		await writeFile(
			join(registryRoot, "versions", `${version}.json`),
			`${JSON.stringify({ version, files: Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) }, null, "\t")}\n`,
		);
	}
	await materializeRegistry(registryRoot, publicRDir);
	for (const [key, expectedContent] of expected) {
		const actual = await readFile(join(publicRDir, ...key.split("/")));
		if (!actual.equals(expectedContent))
			throw new Error(`${key}: materialización distinta.`);
	}
	const materializedPaths = (await collectFiles(publicRDir))
		.map((path) => relative(publicRDir, path).split("\\").join("/"))
		.sort();
	if (materializedPaths.length !== expected.size)
		throw new Error("La materialización no conserva todas las rutas.");
	for (const version of versions) {
		const versionFiles = (await collectFiles(join(publicRDir, version)))
			.map((path) =>
				relative(join(publicRDir, version), path).split("\\").join("/"),
			)
			.sort();
		const gitFiles = [...expected.keys()]
			.filter((key) => key.startsWith(`${version}/`))
			.map((key) => key.slice(version.length + 1))
			.sort();
		if (JSON.stringify(versionFiles) !== JSON.stringify(gitFiles))
			throw new Error(`${version}: rutas materializadas distintas.`);
	}
	await rm(publicRDir, { recursive: true, force: true });
	console.log(
		`Migradas ${expected.size} rutas con bytes idénticos a 6c47701; public/r eliminado.`,
	);
}

if (import.meta.main)
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
