import type { AnyIconVariant, IconVariant } from "@forge614-design/icons";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import { BRAND_VARIANTS } from "@forge614-design/icons/catalog-types";

export function tileVariant(
	entry: IconCatalogEntry,
	dockVariant: IconVariant,
): AnyIconVariant {
	if (entry.category !== "brands") return dockVariant;
	if (entry.variants.includes("Mono")) return "Mono";
	return (
		BRAND_VARIANTS.find((variant) => entry.variants.includes(variant)) ?? "Mono"
	);
}
