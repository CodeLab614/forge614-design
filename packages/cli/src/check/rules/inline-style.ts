import ts from "typescript";
import type { CheckContext } from "../types";
import { type FindingInput, isExcepted } from "./common";

export function checkInlineStyles(
	file: ts.SourceFile,
	fileName: string,
	context: CheckContext,
): FindingInput[] {
	if (isExcepted("inline-style", fileName, context)) return [];
	const findings: FindingInput[] = [];
	const visit = (node: ts.Node): void => {
		if (
			ts.isJsxAttribute(node) &&
			node.name.getText(file).toLowerCase() === "style" &&
			node.initializer
		) {
			const expression = ts.isJsxExpression(node.initializer)
				? node.initializer.expression
				: node.initializer;
			if (!expression || !ts.isObjectLiteralExpression(expression)) {
				findings.push(uncheckable(node.getStart(file)));
			} else {
				for (const property of expression.properties) {
					if (ts.isSpreadAssignment(property)) {
						findings.push(uncheckable(property.getStart(file)));
						continue;
					}
					if (!ts.isPropertyAssignment(property)) {
						findings.push(uncheckable(property.getStart(file)));
						continue;
					}
					const styleProperty = property.name
						.getText(file)
						.replace(/^['"]|['"]$/g, "");
					const isCustomProperty = styleProperty.startsWith("--");
					const value = property.initializer;
					if (isCustomProperty && context.manifest.rules.allowInlineStyleVars)
						continue;
					if (
						!ts.isStringLiteralLike(value) ||
						!isThemeVariable(value.text, context)
					)
						findings.push({
							rule: "inline-style",
							offset: value.getStart(file),
							message:
								"Inline style cannot be checked against the installed theme.",
							suggestion:
								"Use a theme utility or a CSS custom property from the theme.",
						});
				}
			}
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	return findings;
}

function uncheckable(offset: number): FindingInput {
	return {
		rule: "inline-style",
		offset,
		message:
			"Inline style cannot be checked because it uses a spread or a non-literal object.",
		suggestion:
			"Use a literal style object with theme variables or theme utilities.",
	};
}

function isThemeVariable(value: string, context: CheckContext): boolean {
	const names = Object.keys(context.manifest.tokens).flatMap((namespace) =>
		Object.keys(
			context.manifest.tokens[
				namespace as keyof CheckContext["manifest"]["tokens"]
			],
		).map((token) => `--${namespace}-${token}`),
	);
	const match = /^var\((--[\w-]+)(?:,\s*[^)]+)?\)$/.exec(value.trim());
	return match?.[1] !== undefined && names.includes(match[1]);
}
