import type { IconVariant } from "@forge614-design/icons";
import {
	ICON_CATEGORIES,
	type IconCatalogEntry,
	type IconCategory,
} from "@forge614-design/icons/catalog-types";

function normalize(value: string): string {
	return value
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLocaleLowerCase();
}

export function filterCatalog(
	catalog: readonly IconCatalogEntry[],
	query: string,
	variant: IconVariant,
	category: IconCategory | "all",
): readonly IconCatalogEntry[] {
	const normalizedQuery = normalize(query.trim());
	return catalog.filter(
		(entry) =>
			(entry.category === "brands" || entry.variants.includes(variant)) &&
			(category === "all" || entry.category === category) &&
			(!normalizedQuery ||
				normalize(`${entry.name} ${entry.slug}`).includes(normalizedQuery)),
	);
}

export function categoryCounts(
	catalog: readonly IconCatalogEntry[],
	query: string,
	variant: IconVariant,
): Record<IconCategory, number> {
	const counts = Object.fromEntries(
		ICON_CATEGORIES.map((category) => [category, 0]),
	) as Record<IconCategory, number>;
	for (const entry of filterCatalog(catalog, query, variant, "all"))
		counts[entry.category] += 1;
	return counts;
}
