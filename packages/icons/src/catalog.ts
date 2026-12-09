import type { IconVariant } from "./contract";

export const ICON_LICENSES = ["CC-BY-4.0", "MIT", "CC0-1.0"] as const;
export type IconLicense = (typeof ICON_LICENSES)[number];

export const ICON_CATEGORIES = [
	"arrows",
	"status",
	"actions",
	"navigation",
	"communication",
	"devices",
	"people",
	"charts",
	"commerce",
	"weather",
	"brands",
] as const;
export type IconCategory = (typeof ICON_CATEGORIES)[number];

export interface IconCatalogEntry {
	readonly slug: string;
	readonly name: string;
	readonly variants: readonly IconVariant[];
	readonly category: IconCategory;
	readonly attribution: {
		readonly source: string;
		readonly author: string;
		readonly license: IconLicense;
		readonly url: string;
		readonly original?: string;
	};
}

export function iconComponentName(
	entry: Pick<IconCatalogEntry, "name">,
	variant: IconVariant,
): string {
	return `${entry.name}${variant}`;
}
