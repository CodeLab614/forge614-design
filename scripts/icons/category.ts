import {
	ICON_CATEGORIES,
	type IconCategory,
} from "../../packages/icons/src/catalog.ts";
import { normalizeIconName } from "./naming.ts";

export { ICON_CATEGORIES, type IconCategory };

export type IconMetadataResult =
	| { readonly category: IconCategory; readonly name?: string }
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
	const name = Reflect.get(value, "name");
	if (name !== undefined) {
		if (typeof name !== "string")
			return { problem: "el campo name debe ser un nombre PascalCase válido" };
		const normalized = normalizeIconName(name);
		if (normalized.kind !== "ok" || normalized.name !== name)
			return { problem: "el campo name debe ser un nombre PascalCase válido" };
	}
	return {
		category: category as IconCategory,
		...(name === undefined ? {} : { name }),
	};
}

export function serializeIconMetadata(
	category: IconCategory,
	name?: string,
): string {
	return `${JSON.stringify({ category, ...(name === undefined ? {} : { name }) }, null, 2)}\n`;
}
