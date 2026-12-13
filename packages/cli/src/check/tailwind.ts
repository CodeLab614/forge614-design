import ts from "typescript";

export type LocatedText = { value: string; offset: number };

const classHelpers = new Set([
	"cn",
	"clsx",
	"cx",
	"cva",
	"twMerge",
	"tv",
	"classNames",
]);

export function extractClasses(file: ts.SourceFile): LocatedText[] {
	const found: LocatedText[] = [];
	const seen = new Set<string>();
	const constants = new Map<string, ts.Expression>();
	const add = (node: ts.Node, value: string, innerOffset = 1) => {
		const leading = value.length - value.trimStart().length;
		const trimmed = value.trim();
		if (!trimmed) return;
		const offset = node.getStart(file) + innerOffset + leading;
		const key = `${offset}:${trimmed}`;
		if (!seen.has(key)) {
			seen.add(key);
			found.push({ value: trimmed, offset });
		}
	};
	const collect = (
		node: ts.Node,
		mode: "values" | "keys-and-values" = "values",
	): void => {
		if (
			ts.isStringLiteralLike(node) ||
			ts.isNoSubstitutionTemplateLiteral(node)
		) {
			add(node, node.text);
			return;
		}
		if (ts.isTemplateExpression(node)) {
			add(node.head, node.head.text);
			for (const span of node.templateSpans) {
				collect(span.expression, mode);
				add(span.literal, span.literal.text);
			}
			return;
		}
		if (ts.isIdentifier(node) && constants.has(node.text)) {
			collect(constants.get(node.text) as ts.Expression, mode);
			return;
		}
		if (ts.isArrayLiteralExpression(node)) {
			for (const element of node.elements)
				if (!ts.isSpreadElement(element)) collect(element, mode);
			return;
		}
		if (ts.isObjectLiteralExpression(node)) {
			for (const property of node.properties) {
				if (ts.isPropertyAssignment(property)) {
					if (
						mode === "keys-and-values" &&
						(ts.isStringLiteralLike(property.name) ||
							ts.isIdentifier(property.name))
					)
						add(
							property.name,
							property.name.text,
							ts.isIdentifier(property.name) ? 0 : 1,
						);
					collect(property.initializer, mode);
				} else if (ts.isShorthandPropertyAssignment(property)) {
					if (mode === "keys-and-values")
						add(property.name, property.name.text, 0);
					collect(property.name, mode);
				} else if (ts.isSpreadAssignment(property))
					collect(property.expression, mode);
			}
			return;
		}
		if (ts.isPropertyAssignment(node)) collect(node.initializer, mode);
		else if (ts.isParenthesizedExpression(node)) collect(node.expression, mode);
		else if (ts.isConditionalExpression(node)) {
			collect(node.whenTrue, mode);
			collect(node.whenFalse, mode);
		} else if (ts.isBinaryExpression(node)) {
			collect(node.left, mode);
			collect(node.right, mode);
		} else if (ts.isCallExpression(node)) {
			const callee = node.expression.getText(file).split(".").pop();
			if (callee && classHelpers.has(callee))
				for (const argument of node.arguments) collect(argument, mode);
		}
	};
	const visit = (node: ts.Node): void => {
		if (
			ts.isVariableDeclaration(node) &&
			ts.isIdentifier(node.name) &&
			node.initializer
		)
			constants.set(node.name.text, node.initializer);
		if (
			ts.isJsxAttribute(node) &&
			/.*classnames?$/i.test(node.name.getText(file)) &&
			node.initializer
		) {
			if (ts.isStringLiteralLike(node.initializer))
				add(node.initializer, node.initializer.text);
			else if (
				ts.isJsxExpression(node.initializer) &&
				node.initializer.expression
			) {
				const expression = node.initializer.expression;
				if (
					ts.isObjectLiteralExpression(expression) &&
					/classNames$/i.test(node.name.getText(file))
				)
					collect(expression, "values");
				else collect(expression);
			}
		}
		if (ts.isCallExpression(node)) {
			const callee = node.expression.getText(file).split(".").pop();
			if (callee && classHelpers.has(callee)) {
				for (const argument of node.arguments)
					collect(
						argument,
						callee === "cn" || callee === "clsx" ? "keys-and-values" : "values",
					);
			}
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	return found;
}

export function locationAt(
	source: string,
	offset: number,
): { line: number; column: number } {
	const prefix = source.slice(0, offset);
	const line = prefix.split("\n").length;
	return { line, column: prefix.length - prefix.lastIndexOf("\n") };
}

export function splitClasses(value: string): string[] {
	return value.split(/\s+/).filter(Boolean);
}

export function locateClasses(occurrence: LocatedText): LocatedText[] {
	return [...occurrence.value.matchAll(/\S+/g)].map((match) => ({
		value: match[0],
		offset: occurrence.offset + (match.index ?? 0),
	}));
}

export function splitVariants(className: string): {
	variants: string[];
	utility: string;
} {
	const parts: string[] = [];
	let start = 0;
	let depth = 0;
	for (let index = 0; index < className.length; index++) {
		if (className[index] === "[") depth++;
		else if (className[index] === "]") depth = Math.max(0, depth - 1);
		else if (className[index] === ":" && depth === 0) {
			parts.push(className.slice(start, index));
			start = index + 1;
		}
	}
	parts.push(className.slice(start));
	let utility = parts.pop() ?? "";
	utility = utility.replace(/^[-!]+/, "");
	return { variants: parts, utility };
}
