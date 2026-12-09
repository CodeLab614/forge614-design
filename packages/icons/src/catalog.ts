import type { AnyIconVariant, BrandVariant, IconVariant } from "./contract";

export { BRAND_VARIANTS, ICON_VARIANTS } from "./contract";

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

interface IconCatalogBase {
	readonly slug: string;
	readonly name: string;
	readonly variantAttributions?: Partial<
		Record<AnyIconVariant, IconAttribution>
	>;
	readonly attribution: {
		readonly source: string;
		readonly author: string;
		readonly license: IconLicense;
		readonly url: string;
		readonly original?: string;
	};
}

export type IconCatalogEntry =
	| (IconCatalogBase & {
			readonly category: Exclude<IconCategory, "brands">;
			readonly variants: readonly IconVariant[];
	  })
	| (IconCatalogBase & {
			readonly category: "brands";
			readonly variants: readonly BrandVariant[];
	  });

export interface IconAttribution {
	readonly source: string;
	readonly author: string;
	readonly license: IconLicense;
	readonly url: string;
	readonly original?: string;
}

export function effectiveAttribution(
	entry: IconCatalogEntry,
	variant: AnyIconVariant,
): IconAttribution {
	return entry.variantAttributions?.[variant] ?? entry.attribution;
}

export function iconComponentName(
	entry: Pick<IconCatalogEntry, "name">,
	variant: AnyIconVariant,
): string {
	return `${entry.name}${variant}`;
}
