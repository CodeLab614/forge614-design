import { readdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

function sourceFiles(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		return entry.isDirectory()
			? sourceFiles(path)
			: /\.[jt]sx?$/.test(entry.name)
				? [path]
				: [];
	});
}

function containsForbiddenImport(
	source: string,
	importerPath: string,
	root: string,
	compilerOptions: ts.CompilerOptions,
): boolean {
	const iconSourceRoots = [
		"web",
		"native",
		"generated/web",
		"generated/native",
	].map((path) => resolve(root, "packages/icons/src", path));
	const host = ts.createCompilerHost(compilerOptions);
	const isIconSource = (target: string): boolean =>
		iconSourceRoots.some((iconRoot) => {
			const pathFromRoot = relative(iconRoot, target);
			return (
				pathFromRoot === "" ||
				(!pathFromRoot.startsWith(`..${sep}`) &&
					pathFromRoot !== ".." &&
					!isAbsolute(pathFromRoot))
			);
		});
	const resolvesToIconSource = (specifier: string): boolean => {
		if (specifier === "@forge614-design/icons/web-factory") return false;
		if (specifier.startsWith("."))
			return isIconSource(resolve(dirname(importerPath), specifier));
		const resolved = ts.resolveModuleName(
			specifier,
			importerPath,
			compilerOptions,
			host,
		).resolvedModule;
		return resolved ? isIconSource(resolve(resolved.resolvedFileName)) : false;
	};
	const ast = ts.createSourceFile(
		importerPath,
		source,
		ts.ScriptTarget.Latest,
		true,
	);
	let forbidden = false;
	const checkSpecifier = (specifier: string, isValue: boolean): void => {
		if (
			isValue &&
			(specifier === "@forge614-design/icons" ||
				resolvesToIconSource(specifier))
		)
			forbidden = true;
	};
	const visit = (node: ts.Node): void => {
		if (
			ts.isImportDeclaration(node) &&
			ts.isStringLiteral(node.moduleSpecifier)
		) {
			const clause = node.importClause;
			const hasValueImport =
				clause === undefined ||
				(!clause.isTypeOnly &&
					(clause.name !== undefined ||
						(clause.namedBindings !== undefined &&
							(ts.isNamespaceImport(clause.namedBindings) ||
								clause.namedBindings.elements.some(
									(item) => !item.isTypeOnly,
								)))));
			checkSpecifier(node.moduleSpecifier.text, hasValueImport);
		} else if (
			ts.isExportDeclaration(node) &&
			node.moduleSpecifier &&
			ts.isStringLiteral(node.moduleSpecifier)
		) {
			checkSpecifier(node.moduleSpecifier.text, !node.isTypeOnly);
		} else if (
			ts.isCallExpression(node) &&
			node.expression.kind === ts.SyntaxKind.ImportKeyword &&
			node.arguments.length === 1 &&
			ts.isStringLiteral(node.arguments[0])
		) {
			checkSpecifier(node.arguments[0].text, true);
		} else if (
			ts.isImportEqualsDeclaration(node) &&
			ts.isExternalModuleReference(node.moduleReference) &&
			node.moduleReference.expression &&
			ts.isStringLiteral(node.moduleReference.expression)
		) {
			checkSpecifier(node.moduleReference.expression.text, true);
		}
		ts.forEachChild(node, visit);
	};
	visit(ast);
	return forbidden;
}

describe("icons page import boundary", () => {
	const testDirectory = dirname(fileURLToPath(import.meta.url));
	const root = resolve(testDirectory, "../../../../..");
	const configPath = join(root, "apps/web/tsconfig.json");
	const config = ts.readConfigFile(configPath, ts.sys.readFile);
	const compilerOptions = ts.parseJsonConfigFileContent(
		config.config,
		ts.sys,
		dirname(configPath),
	).options;

	it("does not value-import the component index or generated web/native source", () => {
		const webSource = join(root, "apps/web/src");
		const offenders = sourceFiles(webSource).filter((path) => {
			if (/\.test\.[jt]sx?$/.test(path)) return false;
			return containsForbiddenImport(
				readFileSync(path, "utf8"),
				path,
				root,
				compilerOptions,
			);
		});

		expect(offenders).toEqual([]);
	});

	it("detects every forbidden import form and resolves aliases and relative paths", () => {
		const importerPath = join(root, "apps/web/src/components/example.ts");
		const aliasOptions: ts.CompilerOptions = {
			...compilerOptions,
			baseUrl: root,
			paths: {
				...compilerOptions.paths,
				"@icons/*": ["packages/icons/src/*"],
			},
		};
		const examples = [
			'import { UsersFill } from "@forge614-design/icons";',
			'import "@forge614-design/icons";',
			'import { UsersFill } from "../../../../packages/icons/src/web/users-fill";',
			'import { UsersFill } from "@icons/native/index";',
			'import { UsersFill } from "@icons/generated/web/chart-fill";',
			'import { UsersFill } from "@icons/generated/native/chart-fill";',
			'export { createFillIcon } from "@icons/web/factory";',
			'export { UsersFill } from "@icons/generated/web/chart-fill";',
			'void import("@icons/native/index");',
			'void import("@icons/generated/native/chart-fill");',
			'import Users = require("@icons/web/factory");',
			'import Users = require("@icons/generated/web/chart-fill");',
			'import "@icons/web/factory";',
		];

		for (const example of examples)
			expect(
				containsForbiddenImport(example, importerPath, root, aliasOptions),
			).toBe(true);
	});

	it("allows type-only imports and paths outside the icon source trees", () => {
		const importerPath = join(root, "apps/web/src/components/example.ts");
		const examples = [
			'import type { WebIconProps } from "@forge614-design/icons";',
			'import { type WebIconProps } from "@forge614-design/icons";',
			'import { Icon } from "@forge614-design/icons/catalog";',
			'import { createColorIcon } from "@forge614-design/icons/web-factory";',
			'import { Icon } from "../../../../../../apps/web/src/lib/icons/icon-data";',
		];

		for (const example of examples)
			expect(
				containsForbiddenImport(example, importerPath, root, compilerOptions),
			).toBe(false);

		const factory = ts.resolveModuleName(
			"@forge614-design/icons/web-factory",
			importerPath,
			compilerOptions,
			ts.createCompilerHost(compilerOptions),
		).resolvedModule;
		expect(factory?.resolvedFileName).toContain(
			"packages/icons/src/web/factory.tsx",
		);
	});
});
