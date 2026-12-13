import postcss from "postcss";
import ts from "typescript";
import { locateClasses, splitVariants } from "../tailwind";
import type { CheckContext } from "../types";
import { type FindingInput, isExcepted } from "./common";

const namedColors = new Set(
	"aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent currentcolor".split(
		" ",
	),
);
const colorProperties =
	/(?:^|[-])(color|background|fill|stroke|border|outline|shadow|accent|caret|decoration)/i;
const namedColorValue = new RegExp(
	`(?<![\\w-])(${[...namedColors].join("|")})(?=$|[\\s,;)])`,
	"gi",
);

export function checkLiteralColors(
	source: string,
	fileName: string,
	classes: { value: string; offset: number }[],
	context: CheckContext,
	sourceFile?: ts.SourceFile,
	cssRoot?: postcss.Root,
): FindingInput[] {
	if (isExcepted("literal-colors", fileName, context)) return [];
	const findings: FindingInput[] = [];
	const tokens = Object.keys(context.manifest.tokens.color);
	const suggestion = `Use the closest color token (${tokens.join(", ")}).`;
	for (const occurrence of classes) {
		for (const { value: className, offset } of locateClasses(occurrence)) {
			const match =
				/(?:bg|text|fill|stroke|from|to|via|decoration|accent|caret|placeholder)-\[(.+)\]/.exec(
					splitVariants(className).utility,
				);
			if (match?.[1] && containsColor(match[1]))
				findings.push({
					rule: "literal-colors",
					offset,
					message: `Literal color in "${className}" is outside the ${context.manifest.title} theme.`,
					suggestion,
				});
		}
	}
	if (sourceFile) {
		const colorAttributes = new Set([
			"fill",
			"stroke",
			"color",
			"stopcolor",
			"floodcolor",
			"lightingcolor",
		]);
		const visit = (node: ts.Node): void => {
			if (
				ts.isJsxAttribute(node) &&
				colorAttributes.has(node.name.getText(sourceFile).toLowerCase())
			) {
				const initializer = node.initializer;
				const value =
					initializer && ts.isJsxExpression(initializer)
						? initializer.expression
						: initializer;
				if (
					value &&
					ts.isStringLiteralLike(value) &&
					!["currentcolor", "none", "inherit"].includes(
						value.text.toLowerCase(),
					) &&
					containsColor(value.text)
				)
					findings.push({
						rule: "literal-colors",
						offset: value.getStart(sourceFile) + 1 + colorOffset(value.text),
						message: `Literal color "${value.text}" is outside the ${context.manifest.title} theme.`,
						suggestion,
					});
			}
			if (
				ts.isJsxAttribute(node) &&
				node.name.getText(sourceFile).toLowerCase() === "style" &&
				node.initializer
			) {
				const expression = ts.isJsxExpression(node.initializer)
					? node.initializer.expression
					: node.initializer;
				if (expression && ts.isObjectLiteralExpression(expression)) {
					for (const property of expression.properties) {
						if (
							!ts.isPropertyAssignment(property) ||
							!ts.isStringLiteralLike(property.initializer)
						)
							continue;
						const propertyName = property.name
							.getText(sourceFile)
							.replace(/^['"]|['"]$/g, "");
						if (
							containsColor(
								property.initializer.text,
								propertyName.startsWith("--") ||
									colorProperties.test(propertyName),
							)
						)
							findings.push({
								rule: "literal-colors",
								offset:
									property.initializer.getStart(sourceFile) +
									1 +
									colorOffset(
										property.initializer.text,
										propertyName.startsWith("--") ||
											colorProperties.test(propertyName),
									),
								message: `Literal color in inline style is outside the ${context.manifest.title} theme.`,
								suggestion,
							});
					}
				}
			}
			ts.forEachChild(node, visit);
		};
		visit(sourceFile);
	}
	if (/\.css$/i.test(fileName)) {
		let root = cssRoot;
		if (!root) {
			try {
				root = postcss.parse(source, { from: fileName });
			} catch {
				return findings;
			}
		}
		root.walkDecls((decl) => {
			if (
				containsColor(
					decl.value,
					colorProperties.test(decl.prop) || decl.prop.startsWith("--"),
				)
			) {
				const declarationOffset = decl.source?.start?.offset ?? 0;
				findings.push({
					rule: "literal-colors",
					offset:
						source.indexOf(decl.value, declarationOffset) +
						colorOffset(
							decl.value,
							colorProperties.test(decl.prop) || decl.prop.startsWith("--"),
						),
					message: `Literal color in CSS property "${decl.prop}" is outside the ${context.manifest.title} theme.`,
					suggestion,
				});
			}
		});
	}
	return findings;
}

export function containsColor(value: string, colorProperty = true): boolean {
	if (
		/#(?:[\da-f]{3,8})\b/i.test(value) ||
		/\b(?:rgb|rgba|hsl|hsla|oklch)\s*\(/i.test(value)
	)
		return true;
	const searchable = value.replace(/url\([^)]*\)/gi, " ");
	for (const match of searchable.matchAll(/[a-z-]+\(([^()]*)\)/gi))
		if (match[1] && containsColor(match[1], true)) return true;
	if (!colorProperty) return false;
	return [...searchable.matchAll(namedColorValue)].length > 0;
}

function colorOffset(value: string, colorProperty = true): number {
	const candidates = [
		/#[\da-f]{3,8}\b/i.exec(value),
		/\b(?:rgb|rgba|hsl|hsla|oklch)\s*\(/i.exec(value),
		...(colorProperty
			? [new RegExp(namedColorValue.source, "i").exec(value)]
			: []),
	].filter((match): match is RegExpExecArray => match !== null);
	const offsets = candidates.map(({ index }) => index ?? 0);
	for (const match of value.matchAll(/[a-z-]+\(([^()]*)\)/gi)) {
		if (match[1] === undefined) continue;
		const innerOffset = colorOffset(match[1], true);
		if (Number.isFinite(innerOffset))
			offsets.push(
				(match.index ?? 0) + match[0].indexOf(match[1]) + innerOffset,
			);
	}
	return offsets.length > 0 ? Math.min(...offsets) : 0;
}
