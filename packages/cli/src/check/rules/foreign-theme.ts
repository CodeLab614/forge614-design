import ts from "typescript";
import {
	normalizeProjectPath,
	resolveProjectImportPaths,
} from "../import-paths";
import type { CheckContext } from "../types";
import { type FindingInput, isExcepted } from "./common";
import { suggestThemeComponent } from "./suggestions";

export function checkForeignTheme(
	file: ts.SourceFile,
	fileName: string,
	sourcePath: string,
	context: CheckContext,
): FindingInput[] {
	if (isExcepted("foreign-theme", fileName, context)) return [];
	const findings: FindingInput[] = [];
	const locked = new Set(
		Object.keys(context.lock.files).map(normalizeProjectPath),
	);
	const visit = (node: ts.Node): void => {
		if (
			(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
			node.moduleSpecifier &&
			ts.isStringLiteral(node.moduleSpecifier)
		) {
			const specifier = node.moduleSpecifier.text;
			const resolved = resolveProjectImportPaths(
				specifier,
				sourcePath,
				context,
			);
			const foreignComponent = resolved.find(
				(path) =>
					/(?:^|\/)components\//.test(path) &&
					!/(?:^|\/)components\/ui\//.test(path) &&
					!locked.has(path),
			);
			if (foreignComponent) {
				findings.push({
					rule: "foreign-theme",
					offset: node.moduleSpecifier.getStart(file),
					message: `Component import "${specifier}" is not part of the installed theme.`,
					suggestion: suggestThemeComponent(context, node),
				});
			}
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	return findings;
}
