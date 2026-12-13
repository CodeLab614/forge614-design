import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";
import {
	listStoreFiles,
	type RegistryManifest,
	readRegistryManifest,
	readRegistryVersions,
} from "../../apps/web/src/lib/registry/storage";
import { isRegistryVersion } from "../../apps/web/src/lib/registry/versions";
import { MIT_NOTICE } from "./items";

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasCommentAfterFirstInstruction(
	content: string,
	comment: string,
	fileName: string,
): boolean {
	const sourceFile = ts.createSourceFile(
		fileName,
		content,
		ts.ScriptTarget.Latest,
		true,
		fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
	);
	const firstInstruction = sourceFile.statements[0];
	const commentPosition = content.indexOf(comment);
	return (
		commentPosition >= 0 &&
		firstInstruction !== undefined &&
		commentPosition > firstInstruction.getEnd()
	);
}

function isRegistryItem(value: unknown): value is JsonObject & {
	name: string;
	type: string;
	files: JsonObject[];
	registryDependencies?: string[];
} {
	return hasRegistryItemShape(value, false);
}

function hasRegistryItemShape(
	value: unknown,
	requireFileContent: boolean,
): value is JsonObject & {
	name: string;
	type: string;
	files: JsonObject[];
	registryDependencies?: string[];
} {
	if (!isObject(value)) return false;
	return (
		typeof value.name === "string" &&
		[
			"registry:lib",
			"registry:component",
			"registry:ui",
			"registry:style",
			"registry:file",
			"registry:item",
		].includes(String(value.type)) &&
		Array.isArray(value.files) &&
		value.files.every(
			(file) =>
				isObject(file) &&
				typeof file.path === "string" &&
				typeof file.target === "string" &&
				[
					"registry:lib",
					"registry:component",
					"registry:ui",
					"registry:style",
					"registry:file",
					"registry:item",
				].includes(String(file.type)) &&
				(requireFileContent
					? typeof file.content === "string"
					: file.content === undefined || typeof file.content === "string"),
		) &&
		(value.registryDependencies === undefined ||
			(Array.isArray(value.registryDependencies) &&
				value.registryDependencies.every((entry) => typeof entry === "string")))
	);
}

export async function validateRegistry(
	registryRoot: string,
): Promise<string[]> {
	const errors: string[] = [];
	const versions = readRegistryVersions(registryRoot);
	const referencedHashes = new Set<string>();
	for (const versionName of versions) {
		if (!isRegistryVersion(versionName)) {
			errors.push(
				`${versionName}: nombre de carpeta no es una versión semver válida.`,
			);
			continue;
		}
		let manifest: RegistryManifest;
		try {
			manifest = await readRegistryManifest(registryRoot, versionName);
		} catch (error) {
			errors.push(`${versionName}: ${String(error)}`);
			continue;
		}
		const fileContents = new Map<string, Buffer>();
		for (const [relativePath, hash] of Object.entries(manifest.files)) {
			referencedHashes.add(hash);
			const storePath = join(registryRoot, "store", `${hash}.json`);
			if (!existsSync(storePath)) {
				errors.push(`${versionName}/${relativePath}: falta la huella ${hash}.`);
				continue;
			}
			const content = await readFile(storePath);
			if (createHash("sha256").update(content).digest("hex") !== hash) {
				errors.push(
					`${versionName}/${relativePath}: el contenido no coincide con ${hash}.`,
				);
				continue;
			}
			fileContents.set(relativePath, content);
		}
		if (!manifest.files["registry.json"]) {
			errors.push(`${versionName}: falta registry.json.`);
			continue;
		}
		let registry: unknown;
		try {
			registry = JSON.parse(
				fileContents.get("registry.json")?.toString("utf8") ?? "",
			) as unknown;
		} catch (error) {
			errors.push(
				`${versionName}/registry.json: JSON inválido (${String(error)}).`,
			);
			continue;
		}
		if (
			!isObject(registry) ||
			registry.$schema !== "https://ui.shadcn.com/schema/registry.json" ||
			registry.name !== "forge614-design" ||
			!Array.isArray(registry.items)
		) {
			errors.push(
				`${versionName}/registry.json: índice fuera del esquema del registry.`,
			);
			continue;
		}
		const itemNames = new Set<string>();
		const pieceItems = new Map<
			string,
			JsonObject & { files: JsonObject[]; registryDependencies?: string[] }
		>();
		for (const candidate of registry.items) {
			if (!isRegistryItem(candidate)) {
				errors.push(
					`${versionName}/registry.json: pieza fuera del esquema de shadcn.`,
				);
				continue;
			}
			const item = candidate;
			const indexIncludesContent = item.files.some(
				(file) => file.content !== undefined,
			);
			if (
				indexIncludesContent &&
				item.files.some((file) => typeof file.content !== "string")
			)
				errors.push(
					`${versionName}/${item.name}: el índice con content debe incluirlo en todos sus archivos.`,
				);
			itemNames.add(item.name);
			const itemPath = `${item.name}.json`;
			if (item.name.includes("..") || !manifest.files[itemPath]) {
				errors.push(`${versionName}/${item.name}: falta el JSON de la pieza.`);
				continue;
			}
			let itemJson: unknown;
			try {
				itemJson = JSON.parse(
					fileContents.get(itemPath)?.toString("utf8") ?? "",
				) as unknown;
			} catch {
				errors.push(`${versionName}/${item.name}.json: JSON inválido.`);
				continue;
			}
			if (
				!hasRegistryItemShape(itemJson, true) ||
				itemJson.name !== item.name
			) {
				errors.push(
					`${versionName}/${item.name}.json: pieza fuera del esquema de shadcn o sin contenido completo.`,
				);
				continue;
			}
			pieceItems.set(item.name, itemJson);
			const indexPaths = item.files.map((file) => String(file.path)).sort();
			const piecePaths = itemJson.files.map((file) => String(file.path)).sort();
			if (JSON.stringify(indexPaths) !== JSON.stringify(piecePaths))
				errors.push(
					`${versionName}/${item.name}: los files.path del índice no coinciden con el JSON de la pieza.`,
				);
			for (const file of itemJson.files) {
				if (
					file.type !== "registry:file" &&
					(item.name === "icon-core" ||
						item.name === "icon-base" ||
						item.name === "icon-native-base")
				) {
					if (
						!hasCommentAfterFirstInstruction(
							String(file.content),
							MIT_NOTICE,
							String(file.target),
						)
					)
						errors.push(
							`${versionName}/${item.name}: falta el aviso MIT después de la primera instrucción de ${file.path}.`,
						);
				}
			}
			if (item.name === "icon-core") {
				const license = itemJson.files.find(
					(file) =>
						file.path === "core/LICENSE" && file.type === "registry:file",
				);
				if (
					!license ||
					!String(license.content).includes("MIT License") ||
					!String(license.content).includes("Copyright (c) 2026 CodeLab614")
				)
					errors.push(
						`${versionName}/icon-core: falta core/LICENSE con la licencia MIT de CodeLab614.`,
					);
			}
			if (
				item.name.startsWith("icon/") ||
				item.name.startsWith("icon-native/")
			) {
				const attributionLicense = itemJson.files
					.map(
						(file) =>
							String(file.content)
								.split("\n")
								.find((line) => line.includes("·")) ?? "",
					)
					.map((line) => line.match(/·\s*([A-Za-z0-9.-]+)\s*·/)?.[1])
					.find((license) => license !== undefined);
				if (
					!attributionLicense ||
					!hasCommentAfterFirstInstruction(
						String(itemJson.files[0]?.content ?? ""),
						String(itemJson.files[0]?.content ?? "")
							.split("\n")
							.find((line) => line.includes(`· ${attributionLicense} ·`)) ?? "",
						String(itemJson.files[0]?.target ?? "registry-file.ts"),
					) ||
					!String(itemJson.description ?? "").includes(
						`License: ${attributionLicense}.`,
					)
				)
					errors.push(
						`${versionName}/${item.name}: la descripción no conserva la licencia de atribución.`,
					);
			}
		}
		for (const candidate of registry.items) {
			if (!isRegistryItem(candidate)) continue;
			const pieceItem = pieceItems.get(candidate.name);
			for (const dependency of pieceItem?.registryDependencies ?? []) {
				const dependencyName = dependency.startsWith("@forge614-design/")
					? dependency.slice("@forge614-design/".length)
					: dependency;
				if (!itemNames.has(dependencyName))
					errors.push(
						`${versionName}/${candidate.name}: falta registryDependency ${dependency}.`,
					);
				else if (!dependency.startsWith("@forge614-design/"))
					errors.push(
						`${versionName}/${candidate.name}: dependencia interna sin espacio de nombres ${dependency}.`,
					);
			}
		}
		for (const [itemName, item] of pieceItems) {
			const match = /^theme\/([^/]+)$/.exec(itemName);
			if (!match) continue;
			const themeName = match[1];
			const dependencies = new Set(item.registryDependencies ?? []);
			const requiredItems = [
				`theme/${themeName}/manifest`,
				...[...pieceItems.keys()].filter((name) =>
					name.startsWith(`component/${themeName}/`),
				),
			];
			for (const requiredItem of requiredItems) {
				if (!dependencies.has(`@forge614-design/${requiredItem}`))
					errors.push(
						`${versionName}/${itemName}: falta dependencia requerida @forge614-design/${requiredItem}.`,
					);
			}
		}
	}
	for (const fileName of await listStoreFiles(registryRoot)) {
		const hash = fileName.endsWith(".json") ? fileName.slice(0, -5) : "";
		if (!/^[a-f0-9]{64}$/.test(hash)) {
			errors.push(`store/${fileName}: nombre de huella inválido.`);
			continue;
		}
		const content = await readFile(join(registryRoot, "store", fileName));
		if (createHash("sha256").update(content).digest("hex") !== hash)
			errors.push(`store/${fileName}: el contenido no coincide con su nombre.`);
		if (!referencedHashes.has(hash))
			errors.push(`store/${fileName}: huella huérfana.`);
	}
	return errors;
}

async function main(): Promise<void> {
	const errors = await validateRegistry(
		join(process.cwd(), "apps/web/registry"),
	);
	if (errors.length === 0) {
		console.log("Registry válido.");
		return;
	}
	for (const error of errors) console.error(error);
	process.exitCode = 1;
}

if (import.meta.main)
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
