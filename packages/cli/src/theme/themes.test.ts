import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";
import { loadTheme } from "./load";
import { assertSharedContracts } from "./manifest";

const lienzoDir = new URL("../../../themes/lienzo/", import.meta.url);
const lienzoAltDir = new URL(
	"../../fixtures/themes/lienzo-alt/",
	import.meta.url,
);
const temporaryDirectories: string[] = [];
const webRequire = createRequire(
	new URL("../../../../apps/web/package.json", import.meta.url),
);
const postcssRequire = createRequire(
	webRequire.resolve("@tailwindcss/postcss"),
);
const postcss = postcssRequire("postcss") as (plugins: unknown[]) => {
	process: (
		input: string,
		options: { from: string },
	) => Promise<{ css: string }>;
};
const tailwindcss = webRequire("@tailwindcss/postcss") as () => unknown;

function extractThemeUtilities(source: string, fileName: string): Set<string> {
	const syntax = ts.createSourceFile(
		fileName,
		source,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.TSX,
	);
	const candidates = new Set<string>();
	const add = (value: string) => {
		for (const token of value.split(/\s+/)) {
			// A template interpolation is not a literal class candidate.
			if (!token || token.includes("${")) continue;
			// `group` and `peer` (including named forms) are relationship markers,
			// not generated utilities; their variants remain checked as utilities.
			if (/^(?:group|peer)(?:\/[-\w]+)?$/.test(token)) continue;
			candidates.add(token);
		}
	};
	const addStaticStrings = (node: ts.Node) => {
		if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
			const parent = node.parent;
			// `defaultVariants` contains cva option values, not utility strings.
			const isDefaultVariant =
				ts.isPropertyAssignment(parent) &&
				ts.isObjectLiteralExpression(parent.parent) &&
				ts.isPropertyAssignment(parent.parent.parent) &&
				parent.parent.parent.name.getText(syntax) === "defaultVariants";
			if (isDefaultVariant) return;
			if (
				ts.isBinaryExpression(parent) &&
				[
					ts.SyntaxKind.EqualsEqualsToken,
					ts.SyntaxKind.EqualsEqualsEqualsToken,
					ts.SyntaxKind.ExclamationEqualsToken,
					ts.SyntaxKind.ExclamationEqualsEqualsToken,
				].includes(parent.operatorToken.kind)
			)
				// Comparison operands such as `display === "reveal"` select a branch.
				return;
			if (
				// Object keys describe cva options; their string values are classes.
				!(
					(ts.isPropertyAssignment(parent) && parent.name === node) ||
					(ts.isPropertySignature(parent) && parent.name === node) ||
					(ts.isMethodDeclaration(parent) && parent.name === node)
				)
			)
				add(node.text);
			return;
		}
		ts.forEachChild(node, addStaticStrings);
	};
	const visit = (node: ts.Node) => {
		if (ts.isJsxAttribute(node) && node.name.getText(syntax) === "className") {
			const initializer = node.initializer;
			if (
				initializer &&
				(ts.isStringLiteral(initializer) ||
					ts.isNoSubstitutionTemplateLiteral(initializer))
			)
				add(initializer.text);
			else if (initializer && ts.isJsxExpression(initializer)) {
				const expression = initializer.expression;
				if (
					expression &&
					(ts.isStringLiteral(expression) ||
						ts.isNoSubstitutionTemplateLiteral(expression))
				)
					add(expression.text);
			}
		}
		if (
			ts.isCallExpression(node) &&
			ts.isIdentifier(node.expression) &&
			(node.expression.text === "cn" || node.expression.text === "cva")
		)
			for (const argument of node.arguments) addStaticStrings(argument);
		ts.forEachChild(node, visit);
	};
	visit(syntax);
	return candidates;
}

function missingUtilities(candidates: Iterable<string>, css: string): string[] {
	const escapedSelector = (candidate: string) =>
		`.${candidate.replace(/([^a-zA-Z0-9_-])/g, "\\$1")}`;
	return [...candidates].filter((candidate) => {
		const selector = escapedSelector(candidate).replace(
			/[.*+?^${}()|[\]\\]/g,
			"\\$&",
		);
		const exactSelector = new RegExp(`${selector}(?=$|[\\s,{>:\\[])`);
		return !exactSelector.test(css);
	});
}

function typeCheckExamples(themePath: string, examples: string[]): string[] {
	const imports = [
		`import { Button } from ${JSON.stringify(join(themePath, "components/button"))};`,
		`import { Input } from ${JSON.stringify(join(themePath, "components/input"))};`,
		`import { Card } from ${JSON.stringify(join(themePath, "components/card"))};`,
		`import { Segmented, SegmentedItem } from ${JSON.stringify(join(themePath, "components/segmented"))};`,
		`import { Dialog, DialogTrigger, DialogContent, DialogTitle } from ${JSON.stringify(join(themePath, "components/dialog"))};`,
	].join("\n");
	const source = `${imports}\nexport const examples = [${examples.join(",\n")}];`;
	const file = join(themePath, "__contract_examples__.tsx");
	const config = ts.readConfigFile(
		join(themePath, "tsconfig.json"),
		ts.sys.readFile,
	);
	const parsed = ts.parseJsonConfigFileContent(
		config.config,
		ts.sys,
		themePath,
	);
	const options = {
		...parsed.options,
		noEmit: true,
		skipLibCheck: true,
	};
	const host = ts.createCompilerHost(options);
	const fileExists = host.fileExists.bind(host);
	const readFile = host.readFile.bind(host);
	const getSourceFile = host.getSourceFile.bind(host);
	const isVirtualFile = (fileName: string) => resolve(fileName) === file;

	host.fileExists = (fileName) =>
		isVirtualFile(fileName) || fileExists(fileName);
	host.readFile = (fileName) =>
		isVirtualFile(fileName) ? source : readFile(fileName);
	host.getSourceFile = (
		fileName,
		languageVersion,
		onError,
		shouldCreateNewSourceFile,
	) =>
		isVirtualFile(fileName)
			? ts.createSourceFile(
					fileName,
					source,
					languageVersion,
					true,
					ts.ScriptKind.TSX,
				)
			: getSourceFile(
					fileName,
					languageVersion,
					onError,
					shouldCreateNewSourceFile,
				);

	const program = ts.createProgram([file], options, host);
	return ts
		.getPreEmitDiagnostics(program)
		.map((diagnostic) =>
			ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
		);
}

afterEach(async () => {
	await Promise.all(
		temporaryDirectories
			.splice(0)
			.map((directory) => rm(directory, { recursive: true, force: true })),
	);
});

describe("theme fixtures", () => {
	it("matches exact escaped utility selectors", () => {
		const generatedCss =
			".px-control-sm{padding-inline:1rem}.\\[\\&_svg\\]\\:size-indicator-icon{width:1rem}";
		expect(missingUtilities(["px-control-xx"], generatedCss)).toEqual([
			"px-control-xx",
		]);
		expect(
			missingUtilities(
				["px-control-sm", "[&_svg]:size-indicator-icon"],
				generatedCss,
			),
		).toEqual([]);
	});

	it("both themes validate", async () => {
		await expect(loadTheme(lienzoDir.pathname)).resolves.toMatchObject({
			name: "lienzo",
		});
		await expect(loadTheme(lienzoAltDir.pathname)).resolves.toMatchObject({
			name: "lienzo-alt",
		});
	});

	it("assertSharedContracts passes for lienzo and lienzo-alt", async () => {
		const manifests = await Promise.all([
			loadTheme(lienzoDir.pathname),
			loadTheme(lienzoAltDir.pathname),
		]);
		expect(() => assertSharedContracts(manifests)).not.toThrow();
	});

	it("every color token has a light and a dark value", async () => {
		const manifest = await loadTheme(lienzoDir.pathname);
		for (const [name, value] of Object.entries(manifest.tokens.color)) {
			expect(value, name).toEqual({
				light: expect.any(String),
				dark: expect.any(String),
			});
		}
	});

	it("every manifest file exists on disk", async () => {
		for (const directory of [lienzoDir, lienzoAltDir]) {
			const manifest = await loadTheme(directory.pathname);
			for (const component of manifest.components) {
				for (const file of component.files) {
					await expect(
						readFile(join(directory.pathname, file)),
					).resolves.toBeDefined();
				}
			}
		}
	});

	it("tokens.css declares every manifest token and resets color/shadow/radius namespaces", async () => {
		for (const directory of [lienzoDir, lienzoAltDir]) {
			const manifest = await loadTheme(directory.pathname);
			const css = await readFile(
				join(directory.pathname, "tokens.css"),
				"utf8",
			);
			expect(css).toContain("@custom-variant dark (&:where(.dark, .dark *));");
			expect(css).toContain("--color-*: initial;");
			expect(css).toContain("--shadow-*: initial;");
			expect(css).toContain("--radius-*: initial;");
			const themeBlock =
				css.match(/@theme inline\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
			const declarations = [
				...themeBlock.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm),
			];
			const actual = new Map(
				declarations.flatMap(([, key, value]) =>
					key === undefined ? [] : [[key, value?.trim()] as const],
				),
			);
			for (const [namespace, values] of Object.entries(manifest.tokens)) {
				const prefix = `--${namespace}-`;
				const keyFor = (token: string) =>
					namespace === "font" && token.startsWith("weight-")
						? `--font-${token}`
						: `${prefix}${token}`;
				const actualKeys = [...actual.keys()].filter(
					(key) =>
						key.startsWith(prefix) &&
						key !== `${prefix}*` &&
						!(namespace === "font" && key.startsWith("--font-weight-")),
				);
				if (namespace === "font")
					actualKeys.push(
						...[...actual.keys()].filter((key) =>
							key.startsWith("--font-weight-"),
						),
					);
				expect(actualKeys.sort()).toEqual(
					Object.keys(values).map(keyFor).sort(),
				);
				for (const [token, value] of Object.entries(values)) {
					const key = keyFor(token);
					const expected =
						namespace === "color"
							? `var(--${token})`
							: namespace === "radius"
								? `var(--theme-radius-${token})`
								: value;
					expect(actual.get(key), `${directory.pathname}: ${key}`).toBe(
						expected,
					);
				}
			}
			const readBlock = (selector: string) =>
				css.match(new RegExp(`${selector}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ??
				"";
			for (const [token, value] of Object.entries(manifest.tokens.color)) {
				const light = readBlock(":root")
					.match(new RegExp(`--${token}:\\s*([^;]+);`))?.[1]
					?.trim();
				const dark = readBlock("\\.dark")
					.match(new RegExp(`--${token}:\\s*([^;]+);`))?.[1]
					?.trim();
				expect(light, `${directory.pathname}: light ${token}`).toBe(
					value.light,
				);
				expect(dark, `${directory.pathname}: dark ${token}`).toBe(value.dark);
			}
			for (const [token, value] of Object.entries(manifest.tokens.radius)) {
				expect(
					readBlock(":root")
						.match(new RegExp(`--theme-radius-${token}:\\s*([^;]+);`))?.[1]
						?.trim(),
				).toBe(value);
			}
		}
	});

	it("loadTheme rejects absolute and escaping file paths and reports the path", async () => {
		const directory = await mkdtemp(join(tmpdir(), "forge614-theme-path-"));
		temporaryDirectories.push(directory);
		const source = JSON.parse(
			await readFile(join(lienzoDir.pathname, "theme.json"), "utf8"),
		) as { components: Array<{ files: string[] }> };
		for (const file of ["../outside.tsx", "/outside.tsx"]) {
			const firstComponent = source.components[0];
			if (!firstComponent)
				throw new Error("Expected a component in the theme fixture.");
			firstComponent.files = [file];
			await writeFile(join(directory, "theme.json"), JSON.stringify(source));
			await expect(loadTheme(directory)).rejects.toThrow(file);
		}
	});

	it("each component example type-checks against both themes", async () => {
		for (const directory of [lienzoDir, lienzoAltDir]) {
			const themePath = directory.pathname;
			const manifest = await loadTheme(themePath);
			const diagnostics = typeCheckExamples(
				themePath,
				manifest.components.map((component) => component.example),
			);
			expect(diagnostics, themePath).toEqual([]);
		}
	});

	it("rejects a noncompiling in-memory contract example", async () => {
		const themePath = lienzoDir.pathname;
		const manifest = await loadTheme(themePath);
		const examples = manifest.components.map((component) => component.example);
		examples[0] = "contractExampleMustNotCompile";

		expect(typeCheckExamples(themePath, examples)).not.toEqual([]);
	});

	it("all used theme utilities generate Tailwind CSS", async () => {
		for (const directory of [lienzoDir, lienzoAltDir]) {
			const themePath = resolve(directory.pathname);
			const source = `@import "tailwindcss";\n@import "${join(themePath, "tokens.css")}";\n@source "${join(themePath, "components")}";\n@source "${join(themePath, "reference/login.tsx")}";`;
			const result = await postcss([tailwindcss()]).process(source, {
				from: new URL(
					"../../../../apps/web/src/styles/tokens.css",
					import.meta.url,
				).pathname,
			});
			const componentFiles = [
				"button.tsx",
				"input.tsx",
				"card.tsx",
				"dialog.tsx",
				"segmented.tsx",
			];
			const candidates = new Set<string>();
			for (const name of [
				...componentFiles.map((file) => join(themePath, "components", file)),
				join(themePath, "reference/login.tsx"),
			]) {
				const content = await readFile(name, "utf8");
				for (const candidate of extractThemeUtilities(content, name))
					candidates.add(candidate);
			}
			const missing = missingUtilities(candidates, result.css);
			expect(missing, themePath).toEqual([]);
		}
	});

	it("loadTheme reports a missing manifest file with its path", async () => {
		const directory = await mkdtemp(join(tmpdir(), "forge614-theme-"));
		temporaryDirectories.push(directory);
		const manifest = JSON.parse(
			await readFile(join(lienzoDir.pathname, "theme.json"), "utf8"),
		) as {
			components: Array<{ files: string[] }>;
		};
		const firstComponent = manifest.components[0];
		if (!firstComponent)
			throw new Error("Expected the theme fixture to have a component.");
		firstComponent.files = ["components/missing.tsx"];
		await writeFile(join(directory, "theme.json"), JSON.stringify(manifest));

		await expect(loadTheme(directory)).rejects.toThrow(
			join(directory, "components/missing.tsx"),
		);
	});
});
