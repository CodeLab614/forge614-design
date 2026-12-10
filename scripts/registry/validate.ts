import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";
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
			"registry:item",
		].includes(String(value.type)) &&
		Array.isArray(value.files) &&
		value.files.every(
			(file) =>
				isObject(file) &&
				typeof file.path === "string" &&
				typeof file.target === "string" &&
				typeof file.type === "string" &&
				(requireFileContent
					? typeof file.content === "string"
					: file.content === undefined || typeof file.content === "string"),
		) &&
		(value.registryDependencies === undefined ||
			(Array.isArray(value.registryDependencies) &&
				value.registryDependencies.every((entry) => typeof entry === "string")))
	);
}

async function readJson(path: string): Promise<unknown> {
	return JSON.parse(await readFile(path, "utf8")) as unknown;
}

export async function validateRegistry(publicRDir: string): Promise<string[]> {
	if (!existsSync(publicRDir)) return [];
	const errors: string[] = [];
	const directories = await readdir(publicRDir, { withFileTypes: true });
	for (const entry of directories) {
		if (!entry.isDirectory()) continue;
		const versionName = entry.name;
		const versionDir = join(publicRDir, versionName);
		if (!isRegistryVersion(versionName)) {
			errors.push(
				`${versionName}: nombre de carpeta no es una versión semver válida.`,
			);
			continue;
		}
		const indexPath = join(versionDir, "registry.json");
		if (!existsSync(indexPath)) {
			errors.push(`${versionName}: falta registry.json.`);
			continue;
		}
		let registry: unknown;
		try {
			registry = await readJson(indexPath);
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
			const itemPath = join(versionDir, `${item.name}.json`);
			if (item.name.includes("..") || !existsSync(itemPath)) {
				errors.push(`${versionName}/${item.name}: falta el JSON de la pieza.`);
				continue;
			}
			let itemJson: unknown;
			try {
				itemJson = await readJson(itemPath);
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
			}
		}
	}
	return errors;
}

async function main(): Promise<void> {
	const errors = await validateRegistry(
		join(process.cwd(), "apps/web/public/r"),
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
