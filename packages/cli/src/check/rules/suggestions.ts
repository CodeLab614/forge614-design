import type ts from "typescript";
import type { CheckContext } from "../types";

export function suggestThemeComponent(
	context: CheckContext,
	importNode?: ts.ImportDeclaration | ts.ExportDeclaration,
): string {
	const importedNames: string[] = [];
	if (importNode && "importClause" in importNode && importNode.importClause) {
		const bindings = importNode.importClause.namedBindings;
		if (bindings && "elements" in bindings)
			for (const element of bindings.elements)
				importedNames.push(element.propertyName?.text ?? element.name.text);
	}
	const matching = context.manifest.components.find((component) =>
		importedNames.some(
			(name) =>
				name.toLowerCase() === component.name.toLowerCase() ||
				name.toLowerCase() === component.slug.toLowerCase(),
		),
	);
	const components = matching ? [matching] : context.manifest.components;
	return `Use ${components
		.map((component) => {
			const file = component.files.find((path) =>
				path.startsWith("components/"),
			);
			const importPath =
				file?.replace(/\.(?:tsx?|jsx?)$/, "") ?? component.slug;
			return `${component.name} from "@/${importPath}"`;
		})
		.join(", ")}.`;
}
