import ts from "typescript";
import { resolveProjectImportPaths } from "../import-paths";
import type { CheckContext } from "../types";
import { type FindingInput, isExcepted } from "./common";
import { suggestThemeComponent } from "./suggestions";

const forbiddenPackage =
	/^(?:@mui\/|@chakra-ui\/|antd(?:\/|$)|@mantine\/|@radix-ui\/|@base-ui\/react(?:\/|$)|@base-ui-components\/react(?:\/|$)|@headlessui\/|react-aria-components(?:\/|$))/;

export function checkForeignUi(
	file: ts.SourceFile,
	fileName: string,
	context: CheckContext,
): FindingInput[] {
	if (isExcepted("foreign-ui", fileName, context)) return [];
	const findings: FindingInput[] = [];
	const inLock = Object.hasOwn(
		context.lock.files,
		fileName.replaceAll("\\", "/"),
	);
	const inspect = (specifier: string, offset: number): void => {
		const shadcnPaths = resolveProjectImportPaths(
			specifier,
			fileName,
			context,
		).filter((path) => /(?:^|\/)components\/ui\//.test(path));
		const foreignShadcn = shadcnPaths.some(
			(path) => !Object.hasOwn(context.lock.files, path),
		);
		if (!inLock && (forbiddenPackage.test(specifier) || foreignShadcn)) {
			findings.push({
				rule: "foreign-ui",
				offset,
				message: `Import from "${specifier}" uses a UI library outside the installed theme.`,
				suggestion: suggestThemeComponent(context),
			});
		}
	};
	const visit = (node: ts.Node): void => {
		if (
			(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
			node.moduleSpecifier &&
			ts.isStringLiteral(node.moduleSpecifier)
		) {
			inspect(node.moduleSpecifier.text, node.moduleSpecifier.getStart(file));
		} else if (
			ts.isCallExpression(node) &&
			node.arguments[0] &&
			ts.isStringLiteralLike(node.arguments[0]) &&
			((ts.isIdentifier(node.expression) &&
				node.expression.text === "require") ||
				node.expression.kind === ts.SyntaxKind.ImportKeyword)
		) {
			inspect(node.arguments[0].text, node.arguments[0].getStart(file));
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	return findings;
}
