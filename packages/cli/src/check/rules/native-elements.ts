import ts from "typescript";
import type { CheckContext } from "../types";
import { type FindingInput, isExcepted } from "./common";

export function checkNativeElements(
	file: ts.SourceFile,
	fileName: string,
	context: CheckContext,
): FindingInput[] {
	if (isExcepted("native-elements", fileName, context)) return [];
	const replacements = new Map<string, string>();
	for (const component of context.manifest.components)
		for (const replaced of component.replaces)
			replacements.set(replaced, component.name);
	const findings: FindingInput[] = [];
	const report = (tag: string, offset: number): void => {
		const component = replacements.get(tag);
		if (!component) return;
		findings.push({
			rule: "native-elements",
			offset,
			message: `Native <${tag}> is replaced by the ${component} theme component.`,
			suggestion: `Import ${component} from "@/components/${component.toLowerCase()}".`,
		});
	};
	const visit = (node: ts.Node): void => {
		if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
			if (ts.isIdentifier(node.tagName) && /^[a-z]/.test(node.tagName.text))
				report(node.tagName.text, node.tagName.getStart(file));
		}
		if (
			ts.isCallExpression(node) &&
			node.arguments[0] &&
			ts.isStringLiteralLike(node.arguments[0]) &&
			((ts.isIdentifier(node.expression) &&
				node.expression.text === "createElement") ||
				(ts.isPropertyAccessExpression(node.expression) &&
					node.expression.name.text === "createElement"))
		) {
			report(node.arguments[0].text, node.arguments[0].getStart(file));
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	return findings;
}
