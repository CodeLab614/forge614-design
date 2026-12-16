import { readFile } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve } from "node:path";
import postcss from "postcss";
import ts from "typescript";
import { fingerprint } from "../fingerprint";
import { collectProjectClasses } from "./project-css";
import { checkArbitraryValues } from "./rules/arbitrary-values";
import { isExcepted, toViolation } from "./rules/common";
import { checkForbiddenUtilities } from "./rules/forbidden-utilities";
import { checkForeignTheme } from "./rules/foreign-theme";
import { checkForeignUi } from "./rules/foreign-ui";
import { checkInlineStyles } from "./rules/inline-style";
import { checkLiteralColors } from "./rules/literal-colors";
import { checkNativeElements } from "./rules/native-elements";
import { checkUnknownTokens } from "./rules/unknown-token";
import { extractClasses, type LocatedText, locateClasses } from "./tailwind";
import type { CheckContext, Violation } from "./types";

export { loadCheckContext } from "./context";
export type { LocatedText } from "./tailwind";
export type { CheckContext, RuleId, ThemeException, Violation } from "./types";

export function checkSource(
	path: string,
	content: string,
	context: CheckContext,
): Violation[] {
	const relativePath = (isAbsolute(path) ? relative(context.cwd, path) : path)
		.replaceAll("\\", "/")
		.replace(/^\.\//, "");
	if (Object.hasOwn(context.lock.files, relativePath)) return [];
	const extension = extname(relativePath).toLowerCase();
	const findings: import("./rules/common").FindingInput[] = [];
	if (extension === ".css") {
		let root: postcss.Root;
		try {
			root = postcss.parse(content, { from: relativePath });
		} catch {
			return [];
		}
		const classes: LocatedText[] = [];
		root.walkAtRules("apply", (rule) => {
			const offset = rule.source?.start?.offset ?? 0;
			classes.push(
				...locateClasses({
					value: rule.params,
					offset: content.indexOf(rule.params, offset),
				}),
			);
		});
		findings.push(...checkArbitraryValues(relativePath, classes, context));
		findings.push(...checkForbiddenUtilities(classes, relativePath, context));
		const projectClasses = new Set(context.projectClasses);
		for (const className of collectProjectClasses(root))
			projectClasses.add(className);
		findings.push(
			...checkUnknownTokens(classes, relativePath, context, projectClasses),
		);
		findings.push(
			...checkLiteralColors(
				content,
				relativePath,
				classes,
				context,
				undefined,
				root,
			),
		);
	} else if ([".tsx", ".jsx", ".ts", ".js"].includes(extension)) {
		const sourceFile = ts.createSourceFile(
			relativePath,
			content,
			ts.ScriptTarget.Latest,
			true,
			extension.endsWith("x")
				? ts.ScriptKind.TSX
				: extension === ".jsx"
					? ts.ScriptKind.JSX
					: ts.ScriptKind.TS,
		);
		const classes = extractClasses(sourceFile);
		findings.push(...checkArbitraryValues(relativePath, classes, context));
		findings.push(...checkForbiddenUtilities(classes, relativePath, context));
		findings.push(...checkUnknownTokens(classes, relativePath, context));
		findings.push(
			...checkLiteralColors(
				content,
				relativePath,
				classes,
				context,
				sourceFile,
			),
		);
		findings.push(...checkInlineStyles(sourceFile, relativePath, context));
		findings.push(...checkNativeElements(sourceFile, relativePath, context));
		findings.push(...checkForeignUi(sourceFile, relativePath, context));
		findings.push(
			...checkForeignTheme(sourceFile, relativePath, relativePath, context),
		);
	}
	const deduplicated = new Map<string, (typeof findings)[number]>();
	for (const finding of findings) {
		if (isExcepted(finding.rule, relativePath, context)) continue;
		const key = `${finding.rule}:${finding.offset}:${finding.message}`;
		deduplicated.set(key, finding);
	}
	return [...deduplicated.values()].map((finding) =>
		toViolation(relativePath, content, finding),
	);
}

export async function checkProject(
	context: CheckContext,
	paths?: string[],
): Promise<{ violations: Violation[]; customized: string[] }> {
	const candidatePaths =
		paths ??
		[...context.projectFiles]
			.filter((file) =>
				[".tsx", ".jsx", ".ts", ".js", ".css"].includes(
					extname(file).toLowerCase(),
				),
			)
			.map((file) => resolve(context.cwd, file));
	const customized: string[] = [];
	const locked = new Set(
		Object.keys(context.lock.files).map((file) => file.replaceAll("\\", "/")),
	);
	for (const file of locked) {
		const absolute = resolve(context.cwd, file);
		let contents: Buffer;
		try {
			contents = await readFile(absolute);
		} catch {
			customized.push(file);
			continue;
		}
		if (fingerprint(contents) !== context.lock.files[file])
			customized.push(file);
	}
	const violations: Violation[] = [];
	for (const inputPath of candidatePaths) {
		const file = inputPath.startsWith(context.cwd)
			? inputPath
			: resolve(context.cwd, inputPath);
		const relativePath = file
			.slice(context.cwd.length + 1)
			.replaceAll("\\", "/");
		if (locked.has(relativePath)) continue;
		let contents: string;
		try {
			contents = await readFile(file, "utf8");
		} catch {
			continue;
		}
		violations.push(...checkSource(relativePath, contents, context));
	}
	return { violations, customized: [...new Set(customized)].sort() };
}
