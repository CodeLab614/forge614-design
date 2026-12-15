import { createHash } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { isRegistryVersion } from "./versions";

const HASH_PATTERN = /^[a-f0-9]{64}$/;

export interface RegistryManifest {
	version: string;
	files: Record<string, string>;
}

function hashBytes(content: Uint8Array): string {
	return createHash("sha256").update(content).digest("hex");
}

function isSafeRelativePath(path: string): boolean {
	return (
		path.length > 0 &&
		!path.includes("\\") &&
		!path.startsWith("/") &&
		path
			.split("/")
			.every((part) => part.length > 0 && part !== "." && part !== "..")
	);
}

export function readRegistryVersions(registryRoot: string): string[] {
	const versionsDir = join(registryRoot, "versions");
	if (!existsSync(versionsDir)) return [];
	return readdirSync(versionsDir, { withFileTypes: true })
		.filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
		.map((entry) => entry.name.slice(0, -5));
}

export async function readRegistryManifest(
	registryRoot: string,
	version: string,
): Promise<RegistryManifest> {
	if (!isRegistryVersion(version))
		throw new Error(`Versión inválida en manifiesto: ${version}.`);
	const manifestPath = join(registryRoot, "versions", `${version}.json`);
	const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as unknown;
	if (
		typeof manifest !== "object" ||
		manifest === null ||
		Array.isArray(manifest) ||
		!("version" in manifest) ||
		manifest.version !== version ||
		!("files" in manifest) ||
		typeof manifest.files !== "object" ||
		manifest.files === null ||
		Array.isArray(manifest.files)
	)
		throw new Error(`${version}: manifiesto inválido.`);
	for (const [path, hash] of Object.entries(manifest.files)) {
		if (
			!isSafeRelativePath(path) ||
			typeof hash !== "string" ||
			!HASH_PATTERN.test(hash)
		)
			throw new Error(
				`${version}: entrada inválida en el manifiesto: ${path}.`,
			);
	}
	return manifest as RegistryManifest;
}

export async function readRegistryFile(
	registryRoot: string,
	version: string,
	relativePath: string,
): Promise<Buffer> {
	if (!isSafeRelativePath(relativePath))
		throw new Error(`Ruta inválida en registry: ${relativePath}.`);
	const manifest = await readRegistryManifest(registryRoot, version);
	const hash = manifest.files[relativePath];
	if (!hash)
		throw new Error(`${version}/${relativePath}: falta en el manifiesto.`);
	const storePath = join(registryRoot, "store", `${hash}.json`);
	let content: Buffer;
	try {
		content = await readFile(storePath);
	} catch {
		throw new Error(`${version}/${relativePath}: falta la huella ${hash}.`);
	}
	if (hashBytes(content) !== hash)
		throw new Error(
			`${version}/${relativePath}: el contenido no coincide con ${hash}.`,
		);
	return content;
}

export async function materializeRegistry(
	registryRoot: string,
	publicRDir: string,
): Promise<void> {
	const publicRoot = resolve(publicRDir);
	const manifests = await Promise.all(
		readRegistryVersions(registryRoot).map((version) =>
			readRegistryManifest(registryRoot, version),
		),
	);
	await rm(publicRoot, { recursive: true, force: true });
	await mkdir(publicRoot, { recursive: true });
	for (const manifest of manifests) {
		const versionDir = resolve(publicRoot, manifest.version);
		await mkdir(versionDir, { recursive: true });
		await writeFile(
			join(versionDir, "version.json"),
			`${JSON.stringify({ version: manifest.version })}\n`,
		);
		for (const relativePath of Object.keys(manifest.files)) {
			const outputPath = resolve(publicRoot, manifest.version, relativePath);
			if (!outputPath.startsWith(`${publicRoot}${sep}`))
				throw new Error(
					`${manifest.version}: ruta fuera de public/r: ${relativePath}.`,
				);
			const content = await readRegistryFile(
				registryRoot,
				manifest.version,
				relativePath,
			);
			await mkdir(dirname(outputPath), { recursive: true });
			await writeFile(outputPath, content);
		}
	}
}

export async function listStoreFiles(registryRoot: string): Promise<string[]> {
	try {
		return (await readdir(join(registryRoot, "store"), { withFileTypes: true }))
			.filter((entry) => entry.isFile())
			.map((entry) => entry.name);
	} catch (error) {
		if (
			typeof error === "object" &&
			error !== null &&
			"code" in error &&
			error.code === "ENOENT"
		)
			return [];
		throw error;
	}
}
