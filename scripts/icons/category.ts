import {
	ICON_CATEGORIES,
	type IconCategory,
} from "../../packages/icons/src/catalog.ts";

export { ICON_CATEGORIES, type IconCategory };

export type IconMetadataResult =
	| { readonly category: IconCategory }
	| { readonly problem: string };

export function parseIconMetadata(json: string): IconMetadataResult {
	let value: unknown;
	try {
		value = JSON.parse(json);
	} catch {
		return { problem: "JSON de metadatos inválido" };
	}
	if (typeof value !== "object" || value === null || Array.isArray(value))
		return { problem: "los metadatos deben ser un objeto" };
	const category = Reflect.get(value, "category");
	if (!(ICON_CATEGORIES as readonly unknown[]).includes(category))
		return {
			problem: `el campo category debe ser uno de: ${ICON_CATEGORIES.join(", ")}`,
		};
	return { category: category as IconCategory };
}

export function serializeIconMetadata(category: IconCategory): string {
	return `${JSON.stringify({ category }, null, 2)}\n`;
}
