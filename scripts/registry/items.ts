import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";
import type { IconCatalogEntry } from "../../packages/icons/src/catalog";
import { effectiveAttribution } from "../../packages/icons/src/catalog";
import type { AnyIconVariant } from "../../packages/icons/src/contract";

export const REGISTRY_NAMESPACE = "@forge614-design";
export const MIT_NOTICE =
	"// Copyright (c) 2026 CodeLab614 · MIT · https://github.com/CodeLab614/forge614-design";

export function moveLeadingComments(source: string, fileName: string): string {
	const scriptKind = fileName.endsWith(".tsx")
		? ts.ScriptKind.TSX
		: ts.ScriptKind.TS;
	const sourceFile = ts.createSourceFile(
		fileName,
		source,
		ts.ScriptTarget.Latest,
		true,
		scriptKind,
	);
	const firstStatement = sourceFile.statements[0];
	if (!firstStatement) return source;
	const comments = ts.getLeadingCommentRanges(
		source,
		firstStatement.getFullStart(),
	);
	if (!comments?.length) return source;

	const firstComment = comments[0];
	const lastComment = comments[comments.length - 1];
	if (!firstComment || !lastComment) return source;
	const initialImports: ts.Statement[] = [];
	for (const statement of sourceFile.statements) {
		if (
			ts.isImportDeclaration(statement) ||
			ts.isImportEqualsDeclaration(statement)
		) {
			initialImports.push(statement);
			continue;
		}
		break;
	}
	const retainLastJSDoc =
		initialImports.length === 0 &&
		source.startsWith("/**", lastComment.pos) &&
		source
			.slice(lastComment.end, firstStatement.getStart(sourceFile))
			.split(/\r\n|\n|\r/).length <= 2;
	const removedEnd = retainLastJSDoc ? lastComment.pos : lastComment.end;
	let commentBlock = source.slice(firstComment.pos, removedEnd);
	for (const comment of comments
		.filter(
			(range) =>
				range.pos >= firstComment.pos &&
				range.end <= removedEnd &&
				source.startsWith("/**", range.pos),
		)
		.reverse()) {
		const position = comment.pos - firstComment.pos;
		commentBlock = `${commentBlock.slice(0, position)}/*${commentBlock.slice(position + 3)}`;
	}
	commentBlock = commentBlock.trim();
	if (!commentBlock) return source;
	const anchor = initialImports.at(-1) ?? firstStatement;
	const shiftedSource =
		source.slice(0, firstComment.pos) + source.slice(removedEnd);
	const removedLength = removedEnd - firstComment.pos;
	const insertionPosition = anchor.getEnd() - removedLength;
	const before = shiftedSource
		.slice(0, insertionPosition)
		.replace(/^[\t \r\n]+/, "")
		.replace(/[\t \r\n]+$/, "");
	const after = shiftedSource
		.slice(insertionPosition)
		.replace(/^[\t \r\n]+/, "");
	const newline = source.includes("\r\n") ? "\r\n" : "\n";
	return `${before}${newline}${newline}${commentBlock}${newline}${newline}${after}`;
}

export const VARIANT_SLUGS: Record<AnyIconVariant, string> = {
	Fill: "fill",
	Outline: "outline",
	DuoTone: "duo-tone",
	DuoToneOutline: "duo-tone-outline",
	Mono: "mono",
	Color: "color",
};

export type RegistryItemType =
	| "registry:lib"
	| "registry:component"
	| "registry:ui"
	| "registry:style"
	| "registry:file";
export type RegistryFileType = RegistryItemType;

export interface RegistryFile {
	path: string;
	type: RegistryFileType;
	target: string;
	content: string;
}

export interface RegistryItem {
	name: string;
	type: RegistryItemType;
	title: string;
	description: string;
	files: RegistryFile[];
	registryDependencies?: string[];
	dependencies?: string[];
	extends?: "none";
}

export interface RegistryJson {
	$schema: "https://ui.shadcn.com/schema/registry.json";
	name: "forge614-design";
	homepage: "https://github.com/CodeLab614/forge614-design";
	items: RegistryItem[];
}

const CORE_FILES = [
	"contract.ts",
	"geometry.ts",
	"factory-core.ts",
	"resolve.ts",
	"resolve/types.ts",
] as const;

const IMPORT_REWRITES: Record<
	"web" | "native",
	Readonly<Record<string, string>>
> = {
	web: {
		"../../web/factory": "./core/web/factory",
		"../../geometry": "./core/geometry",
	},
	native: {
		"../../native/factory": "./core/native/factory",
		"../../geometry": "./core/geometry",
	},
};

export function rewriteIconImports(
	source: string,
	platform: "web" | "native",
	fileName: string,
): string {
	const rewrites = IMPORT_REWRITES[platform];
	for (const match of source.matchAll(
		/\b(?:from\s*|import\s*)["'](\.{1,2}\/[^"']+)["']/g,
	)) {
		const specifier = match[1];
		if (specifier && !Object.hasOwn(rewrites, specifier)) {
			throw new Error(
				`Cannot rewrite relative import "${specifier}" in ${fileName}`,
			);
		}
	}
	return source.replace(
		/(\bfrom\s*|\bimport\s*)(["'])(\.\.\/[^"']+)\2/g,
		(match, prefix: string, quote: string, specifier: string) => {
			const replacement = rewrites[specifier];
			return replacement ? `${prefix}${quote}${replacement}${quote}` : match;
		},
	);
}

export function iconItemDescription(
	entry: IconCatalogEntry,
	variant: AnyIconVariant,
): string {
	const attribution = effectiveAttribution(entry, variant);
	const original = attribution.original
		? ` (original: ${attribution.original})`
		: "";
	return `${entry.name} ${variant}. Source: ${attribution.source}${original}. Author: ${attribution.author}. License: ${attribution.license}. Attribution: ${attribution.url}.`;
}

function registryFile(
	path: string,
	target: string,
	type: RegistryFileType,
	content: string,
): RegistryFile {
	return { path, target, type, content };
}

export async function buildRegistry(options: {
	catalog: readonly IconCatalogEntry[];
	iconsSrcDir: string;
	themesDir?: string;
}): Promise<{ registry: RegistryJson; files: ReadonlyMap<string, string> }> {
	const files = new Map<string, string>();
	const readSource = (sourcePath: string) =>
		readFile(join(options.iconsSrcDir, sourcePath), "utf8");
	const sharedFiles: RegistryFile[] = [];
	for (const sourcePath of CORE_FILES) {
		const target = `@components/icons/core/${sourcePath}`;
		const path = `core/${sourcePath}`;
		const content = moveLeadingComments(
			await readSource(sourcePath),
			sourcePath,
		);
		files.set(path, content);
		sharedFiles.push(registryFile(path, target, "registry:lib", content));
	}
	const webFactoryPath = "core/web/factory.tsx";
	const webFactoryContent = moveLeadingComments(
		await readSource("web/factory.tsx"),
		"web/factory.tsx",
	);
	files.set(webFactoryPath, webFactoryContent);
	const nativeFactoryPath = "core/native/factory.tsx";
	const nativeFactoryContent = moveLeadingComments(
		await readSource("native/factory.tsx"),
		"native/factory.tsx",
	);
	const licensePath = "core/LICENSE";
	const licenseContent = await readFile(
		join(import.meta.dirname, "../../LICENSE"),
		"utf8",
	);
	files.set(licensePath, licenseContent);
	files.set(nativeFactoryPath, nativeFactoryContent);

	const items: RegistryItem[] = [
		{
			name: "icon-core",
			type: "registry:lib",
			title: "Icon Core",
			description:
				"Shared platform-independent icon contract, geometry, and resolver.",
			files: [
				...sharedFiles,
				registryFile(
					licensePath,
					"@components/icons/core/LICENSE",
					"registry:file",
					licenseContent,
				),
			],
		},
		{
			name: "icon-base",
			type: "registry:lib",
			title: "Web Icon Base",
			description: "Web SVG factory for forge614-design icons.",
			registryDependencies: [`${REGISTRY_NAMESPACE}/icon-core`],
			files: [
				registryFile(
					webFactoryPath,
					"@components/icons/core/web/factory.tsx",
					"registry:lib",
					webFactoryContent,
				),
			],
		},
		{
			name: "icon-native-base",
			type: "registry:lib",
			title: "React Native Icon Base",
			description: "React Native SVG factory for forge614-design icons.",
			registryDependencies: [`${REGISTRY_NAMESPACE}/icon-core`],
			dependencies: ["react-native-svg"],
			files: [
				registryFile(
					nativeFactoryPath,
					"@components/icons/core/native/factory.tsx",
					"registry:lib",
					nativeFactoryContent,
				),
			],
		},
	];

	for (const entry of options.catalog) {
		for (const variant of entry.variants) {
			const variantSlug = VARIANT_SLUGS[variant];
			for (const platform of ["web", "native"] as const) {
				const platformPrefix = platform === "web" ? "icon" : "icon-native";
				const baseItem = platform === "web" ? "icon-base" : "icon-native-base";
				const name = `${platformPrefix}/${entry.slug}-${variantSlug}`;
				const sourceFile = `${entry.slug}-${variantSlug}.ts`;
				const sourcePath = `generated/${platform}/${sourceFile}`;
				const content = moveLeadingComments(
					rewriteIconImports(
						await readSource(sourcePath),
						platform,
						sourcePath,
					),
					sourcePath,
				);
				const path = `icons/${platform}/${sourceFile}`;
				const target = `@components/icons/${sourceFile}`;
				files.set(path, content);
				items.push({
					name,
					type: "registry:component",
					title: `${entry.name} ${variant}`,
					description: iconItemDescription(entry, variant),
					registryDependencies: [`${REGISTRY_NAMESPACE}/${baseItem}`],
					files: [registryFile(path, target, "registry:component", content)],
				});
			}
		}
	}
	if (options.themesDir) {
		const { buildThemeItems } = await import("./themes");
		const themes = await buildThemeItems(options.themesDir);
		items.push(...themes.items);
		for (const [path, content] of themes.files) files.set(path, content);
	}

	return {
		registry: {
			$schema: "https://ui.shadcn.com/schema/registry.json",
			name: "forge614-design",
			homepage: "https://github.com/CodeLab614/forge614-design",
			items,
		},
		files,
	};
}

export async function writeStaging(
	dir: string,
	built: Awaited<ReturnType<typeof buildRegistry>>,
): Promise<string> {
	await mkdir(dir, { recursive: true });
	for (const [path, content] of built.files) {
		const fullPath = join(dir, path);
		await mkdir(join(fullPath, ".."), { recursive: true });
		await writeFile(fullPath, content, "utf8");
	}
	const registryPath = join(dir, "registry.json");
	await writeFile(
		registryPath,
		`${JSON.stringify(built.registry, null, 2)}\n`,
		"utf8",
	);
	return registryPath;
}
