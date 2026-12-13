import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import ts from "typescript";
import { renderDesignMd } from "../../packages/cli/src/theme/design-md";
import { loadTheme } from "../../packages/cli/src/theme/load";
import type { ComponentContract } from "../../packages/cli/src/theme/manifest";
import type { RegistryFile, RegistryItem } from "./items";
import { MIT_NOTICE, moveLeadingComments } from "./items";

const REGISTRY_NAMESPACE = "@forge614-design";

function withMitNotice(source: string, fileName: string): string {
	const content = moveLeadingComments(source, fileName);
	if (content.includes(MIT_NOTICE)) return content;
	const sourceFile = ts.createSourceFile(
		fileName,
		content,
		ts.ScriptTarget.Latest,
		true,
		fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
	);
	const imports: ts.Statement[] = [];
	for (const statement of sourceFile.statements) {
		if (!ts.isImportDeclaration(statement)) break;
		imports.push(statement);
	}
	const anchor = imports.at(-1) ?? sourceFile.statements[0];
	if (!anchor) return `${content}${MIT_NOTICE}\n`;
	const insertionPoint = anchor.getEnd();
	return `${content.slice(0, insertionPoint)}\n\n${MIT_NOTICE}\n${content.slice(insertionPoint).replace(/^\s+/, "")}`;
}

function componentFiles(
	component: ComponentContract,
	name: string,
	files: Map<string, string>,
): RegistryFile[] {
	return component.files
		.filter((sourcePath) => sourcePath !== "lib/utils.ts")
		.map((sourcePath) => {
			const content = files.get(sourcePath);
			if (content === undefined)
				throw new Error(`Theme file was not loaded: ${sourcePath}`);
			const itemPath = `themes/${name}/${sourcePath}`;
			const targetPath = sourcePath.replace(
				/^components\//,
				`@/components/${name}/`,
			);
			return {
				path: itemPath,
				target: targetPath,
				type: "registry:ui",
				content,
			};
		});
}

function packageNameFromImport(specifier: string): string | undefined {
	if (
		specifier.startsWith(".") ||
		specifier.startsWith("/") ||
		specifier.startsWith("@/") ||
		specifier.startsWith("node:")
	)
		return undefined;
	if (specifier.startsWith("@"))
		return specifier.split("/").slice(0, 2).join("/");
	return specifier.split("/")[0];
}

function itemDependencies(
	files: readonly string[],
	fileContents: Map<string, string>,
	declaredDependencies: Record<string, string>,
	themeName: string,
): string[] {
	const importedPackages = new Set<string>();
	for (const filePath of files) {
		const content = fileContents.get(filePath);
		if (content === undefined)
			throw new Error(`Theme file was not loaded: ${filePath}`);
		const sourceFile = ts.createSourceFile(
			filePath,
			content,
			ts.ScriptTarget.Latest,
			true,
			filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
		);
		const collectSpecifier = (specifier: string) => {
			const packageName = packageNameFromImport(specifier);
			if (!packageName) return;
			if (packageName === "react" || packageName === "react-dom") return;
			if (!Object.hasOwn(declaredDependencies, packageName))
				throw new Error(
					`Theme "${themeName}" imports npm package "${packageName}" in "${filePath}", but it is not declared in theme dependencies.`,
				);
			importedPackages.add(packageName);
		};
		const visit = (node: ts.Node) => {
			const argument = ts.isCallExpression(node)
				? node.arguments[0]
				: undefined;
			if (
				(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
				node.moduleSpecifier &&
				ts.isStringLiteral(node.moduleSpecifier)
			)
				collectSpecifier(node.moduleSpecifier.text);
			if (
				ts.isCallExpression(node) &&
				node.arguments.length === 1 &&
				argument &&
				ts.isStringLiteral(argument) &&
				(node.expression.kind === ts.SyntaxKind.ImportKeyword ||
					(ts.isIdentifier(node.expression) &&
						node.expression.text === "require"))
			)
				collectSpecifier(argument.text);
			ts.forEachChild(node, visit);
		};
		visit(sourceFile);
	}
	return Object.entries(declaredDependencies)
		.filter(([dependency]) => importedPackages.has(dependency))
		.map(([dependency, version]) => `${dependency}@${version}`);
}

export async function buildThemeItems(
	themesDir: string,
): Promise<{ items: RegistryItem[]; files: Map<string, string> }> {
	const items: RegistryItem[] = [];
	const outputFiles = new Map<string, string>();
	const resolvedThemesDir = resolve(themesDir);
	for (const entry of await readdir(resolvedThemesDir, {
		withFileTypes: true,
	})) {
		if (!entry.isDirectory()) continue;
		const themeDir = join(resolvedThemesDir, entry.name);
		const manifest = await loadTheme(themeDir);
		const name = manifest.name;
		if (name !== entry.name)
			throw new Error(
				`Theme directory "${entry.name}" must match theme name "${name}".`,
			);
		const sourceFiles = new Map<string, string>();
		for (const component of manifest.components) {
			for (const sourcePath of component.files) {
				if (sourceFiles.has(sourcePath)) continue;
				const rawContent = await readFile(join(themeDir, sourcePath), "utf8");
				sourceFiles.set(sourcePath, withMitNotice(rawContent, sourcePath));
			}
		}
		const utilsPath = "lib/utils.ts";
		const usesUtils = manifest.components.some((component) =>
			component.files.includes(utilsPath),
		);
		if (usesUtils && !sourceFiles.has(utilsPath)) {
			sourceFiles.set(
				utilsPath,
				withMitNotice(
					await readFile(join(themeDir, utilsPath), "utf8"),
					utilsPath,
				),
			);
		}

		const utilsItemName = `component/${name}/utils`;
		if (usesUtils) {
			const path = `themes/${name}/${utilsPath}`;
			const content = sourceFiles.get(utilsPath);
			if (content === undefined)
				throw new Error(`Theme file was not loaded: ${utilsPath}`);
			outputFiles.set(path, content);
			items.push({
				name: utilsItemName,
				type: "registry:lib",
				title: `${manifest.title} Utilities`,
				description: `Shared utilities used by ${manifest.title} components.`,
				dependencies: itemDependencies(
					[utilsPath],
					sourceFiles,
					manifest.dependencies,
					name,
				),
				files: [
					{
						path,
						target: "@/lib/utils.ts",
						type: "registry:lib",
						content,
					},
				],
			});
		}

		const componentNames: string[] = [];
		for (const component of manifest.components) {
			const itemName = `component/${name}/${component.slug}`;
			componentNames.push(itemName);
			const componentFilesList = componentFiles(component, name, sourceFiles);
			for (const file of componentFilesList)
				outputFiles.set(file.path, file.content);
			items.push({
				name: itemName,
				type: "registry:ui",
				title: component.name,
				description: component.intent,
				...(usesUtils && component.files.includes(utilsPath)
					? { registryDependencies: [`${REGISTRY_NAMESPACE}/${utilsItemName}`] }
					: {}),
				dependencies: itemDependencies(
					component.files.filter((sourcePath) => sourcePath !== utilsPath),
					sourceFiles,
					manifest.dependencies,
					name,
				),
				files: componentFilesList,
			});
		}

		const manifestFiles: RegistryFile[] = [];
		const manifestContents: [string, string, string][] = [
			[
				"theme.json",
				"~/.agents/forge614-design/theme.json",
				`${JSON.stringify(manifest, null, "\t")}\n`,
			],
			[
				"DESIGN.md",
				"~/.agents/forge614-design/DESIGN.md",
				renderDesignMd(manifest),
			],
			[
				"rules.md",
				"~/.agents/forge614-design/rules.md",
				"Before changing the interface, read `.agents/forge614-design/DESIGN.md` and `.agents/forge614-design/catalog.json`. Use a catalog component and verify the code with `forge614-design check`. Do not use ad hoc styles.\n",
			],
			[
				"catalog.json",
				"~/.agents/forge614-design/catalog.json",
				`${JSON.stringify(
					manifest.components.map((component) => ({
						slug: component.slug,
						name: component.name,
						intent: component.intent,
						replaces: component.replaces,
						props: component.props,
						variants: component.variants ?? {},
						example: component.example,
					})),
					null,
					"\t",
				)}\n`,
			],
		];
		for (const [filePath, target, content] of manifestContents) {
			const path = `themes/${name}/manifest/${filePath}`;
			outputFiles.set(path, content);
			manifestFiles.push({
				path,
				target,
				type: "registry:file",
				content,
			});
		}
		const tokensPath = `themes/${name}/tokens.css`;
		const tokensContent = await readFile(join(themeDir, "tokens.css"), "utf8");
		outputFiles.set(tokensPath, tokensContent);
		manifestFiles.push({
			path: tokensPath,
			target: `@/styles/${name}/tokens.css`,
			type: "registry:file",
			content: tokensContent,
		});
		items.push({
			name: `theme/${name}/manifest`,
			type: "registry:file",
			title: `${manifest.title} Agent Files`,
			description: `Theme manifest, design guide, agent rules, component catalog, and tokens for ${manifest.title}.`,
			files: manifestFiles,
		});
		items.push({
			name: `theme/${name}`,
			type: "registry:style",
			title: manifest.title,
			description: manifest.description,
			extends: "none",
			registryDependencies: [
				`${REGISTRY_NAMESPACE}/theme/${name}/manifest`,
				...componentNames.map(
					(itemName) => `${REGISTRY_NAMESPACE}/${itemName}`,
				),
				...(usesUtils ? [`${REGISTRY_NAMESPACE}/${utilsItemName}`] : []),
			],
			files: [],
		});
	}
	return { items, files: outputFiles };
}
