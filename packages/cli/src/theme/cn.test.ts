import { readFile } from "node:fs/promises";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { cn as lienzoCn } from "../../../themes/lienzo/components/cn";
import { cn as genericCn } from "../../../themes/lienzo/node_modules/cn";
import { cn as lienzoAltCn } from "../../fixtures/themes/lienzo-alt/components/cn";
import { loadTheme } from "./load";

const themes = [
	{
		name: "lienzo",
		url: new URL("../../../themes/lienzo/", import.meta.url),
		cn: lienzoCn,
	},
	{
		name: "lienzo-alt",
		url: new URL("../../fixtures/themes/lienzo-alt/", import.meta.url),
		cn: lienzoAltCn,
	},
];

type ClassCombination = string[];

function stringLiteral(node: ts.Node): string | undefined {
	if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
		return node.text;
	return undefined;
}

function property(
	node: ts.ObjectLiteralExpression | undefined,
	name: string,
): ts.Expression | undefined {
	return node?.properties.find(
		(member): member is ts.PropertyAssignment =>
			ts.isPropertyAssignment(member) &&
			ts.isIdentifier(member.name) &&
			member.name.text === name,
	)?.initializer;
}

function classCombinations(
	node: ts.Expression,
	cvaDefinitions: Map<string, ts.CallExpression>,
): ClassCombination[] {
	const literal = stringLiteral(node);
	if (literal !== undefined) return [literal.split(/\s+/).filter(Boolean)];
	if (ts.isParenthesizedExpression(node))
		return classCombinations(node.expression, cvaDefinitions);
	if (ts.isConditionalExpression(node))
		return [
			...classCombinations(node.whenTrue, cvaDefinitions),
			...classCombinations(node.whenFalse, cvaDefinitions),
		];
	if (
		ts.isBinaryExpression(node) &&
		node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
	)
		return [[], ...classCombinations(node.right, cvaDefinitions)];
	if (!ts.isCallExpression(node)) return [[]];
	if (!ts.isIdentifier(node.expression))
		return node.arguments.reduce<ClassCombination[]>(
			(combinations, argument) =>
				combine(combinations, classCombinations(argument, cvaDefinitions)),
			[[]],
		);
	const definition = cvaDefinitions.get(node.expression.text);
	if (!definition)
		return node.arguments.reduce<ClassCombination[]>(
			(combinations, argument) =>
				combine(combinations, classCombinations(argument, cvaDefinitions)),
			[[]],
		);
	const base = definition.arguments[0]
		? classCombinations(definition.arguments[0], cvaDefinitions)
		: [[]];
	const options = definition.arguments[1];
	const variants =
		options && ts.isObjectLiteralExpression(options)
			? property(options, "variants")
			: undefined;
	if (!variants || !ts.isObjectLiteralExpression(variants)) return base;
	let combinations = base;
	for (const variant of variants.properties) {
		if (
			!ts.isPropertyAssignment(variant) ||
			!ts.isObjectLiteralExpression(variant.initializer)
		)
			continue;
		const choices = variant.initializer.properties.flatMap((choice) =>
			ts.isPropertyAssignment(choice)
				? classCombinations(choice.initializer, cvaDefinitions)
				: [],
		);
		combinations = combine(combinations, choices);
	}
	return combinations;
}

function combine(
	left: ClassCombination[],
	right: ClassCombination[],
): ClassCombination[] {
	return left.flatMap((first) => right.map((second) => [...first, ...second]));
}

function componentClassCombinations(
	source: string,
	fileName: string,
): string[][] {
	const sourceFile = ts.createSourceFile(
		fileName,
		source,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.TSX,
	);
	const cvaDefinitions = new Map<string, ts.CallExpression>();
	const collectDefinitions = (node: ts.Node) => {
		if (
			ts.isVariableDeclaration(node) &&
			ts.isIdentifier(node.name) &&
			node.initializer &&
			ts.isCallExpression(node.initializer) &&
			ts.isIdentifier(node.initializer.expression) &&
			node.initializer.expression.text === "cva"
		)
			cvaDefinitions.set(node.name.text, node.initializer);
		ts.forEachChild(node, collectDefinitions);
	};
	collectDefinitions(sourceFile);
	const combinations: string[][] = [];
	const visit = (node: ts.Node) => {
		if (
			ts.isCallExpression(node) &&
			ts.isIdentifier(node.expression) &&
			node.expression.text === "cn"
		) {
			const argumentsCombinations = node.arguments.reduce<ClassCombination[]>(
				(current, argument) =>
					combine(current, classCombinations(argument, cvaDefinitions)),
				[[]],
			);
			combinations.push(...argumentsCombinations.map((classes) => classes));
		}
		if (
			ts.isJsxAttribute(node) &&
			ts.isIdentifier(node.name) &&
			node.name.text === "className"
		) {
			const initializer = node.initializer;
			const expression =
				initializer && ts.isJsxExpression(initializer)
					? initializer.expression
					: initializer && ts.isStringLiteral(initializer)
						? initializer
						: undefined;
			if (
				expression &&
				!(
					ts.isCallExpression(expression) &&
					ts.isIdentifier(expression.expression) &&
					expression.expression.text === "cn"
				)
			)
				combinations.push(...classCombinations(expression, cvaDefinitions));
		}
		ts.forEachChild(node, visit);
	};
	visit(sourceFile);
	return combinations;
}

describe("theme class merging", () => {
	it("preserves class literals from every component and cva variant combination", async () => {
		for (const theme of themes) {
			const manifest = await loadTheme(theme.url.pathname);
			for (const component of manifest.components) {
				for (const file of component.files.filter((path) =>
					path.endsWith(".tsx"),
				)) {
					const source = await readFile(new URL(file, theme.url), "utf8");
					for (const classes of componentClassCombinations(source, file)) {
						const input = classes.join(" ");
						const output = theme.cn(input).split(/\s+/);
						expect(new Set(output)).toEqual(new Set(classes));
					}
				}
			}
		}
	});

	it("detects the text tokens lost when real components use generic cn", async () => {
		const removed = new Set<string>();
		for (const theme of themes) {
			const manifest = await loadTheme(theme.url.pathname);
			for (const component of manifest.components) {
				for (const file of component.files.filter((path) =>
					path.endsWith(".tsx"),
				)) {
					const source = await readFile(new URL(file, theme.url), "utf8");
					for (const classes of componentClassCombinations(source, file)) {
						const output = new Set(genericCn(classes.join(" ")).split(/\s+/));
						for (const token of classes)
							if (
								["text-on-fg", "text-title", "text-body", "text-dim"].includes(
									token,
								) &&
								!output.has(token)
							)
								removed.add(token);
					}
				}
			}
		}
		expect([...removed]).toEqual(
			expect.arrayContaining([
				"text-on-fg",
				"text-title",
				"text-body",
				"text-dim",
			]),
		);
	});

	it("lets later user classes replace theme radius, spacing, and size tokens", () => {
		const replacements = [
			["rounded-card", "rounded-lg"],
			["p-section", "p-4"],
			["px-content", "px-section"],
			["gap-compact", "gap-2"],
			["h-segmented-item", "h-10"],
			["min-h-control-sm", "min-h-0"],
			["max-w-dialog", "max-w-md"],
		];
		for (const theme of themes)
			for (const [token, generic] of replacements) {
				expect(theme.cn(`${token} ${generic}`).split(" ")).toEqual([generic]);
				expect(theme.cn(`${generic} ${token}`).split(" ")).toEqual([token]);
			}
	});

	it("merges each text, radius, and spacing token with its generic equivalent", async () => {
		for (const theme of themes) {
			const manifest = await loadTheme(theme.url.pathname);
			const tokens: [string, string][] = [
				...Object.entries(manifest.tokens.text).map(
					([name, value]): [string, string] => [
						`text-${name}`,
						`text-[length:${value}]`,
					],
				),
				...Object.entries(manifest.tokens.radius).map(
					([name, value]): [string, string] => [
						`rounded-${name}`,
						`rounded-[${value}]`,
					],
				),
				...Object.entries(manifest.tokens.spacing).flatMap(([name, value]) => [
					[`p-${name}`, `p-[${value}]`] as [string, string],
					[`px-${name}`, `px-[${value}]`] as [string, string],
					[`gap-${name}`, `gap-[${value}]`] as [string, string],
					[`h-${name}`, `h-[${value}]`] as [string, string],
					[`min-h-${name}`, `min-h-[${value}]`] as [string, string],
					[`max-w-${name}`, `max-w-[${value}]`] as [string, string],
				]),
			];
			for (const [token, generic] of tokens) {
				expect(theme.cn(`${token} ${generic}`).split(" ")).toEqual([generic]);
				expect(theme.cn(`${generic} ${token}`).split(" ")).toEqual([token]);
			}
		}
	});
});
