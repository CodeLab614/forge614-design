import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";

function normalize(value: string): string {
	return value
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLocaleLowerCase();
}

export function filterCatalog(
	catalog: readonly IconCatalogEntry[],
	query: string,
): readonly IconCatalogEntry[] {
	const normalizedQuery = normalize(query.trim());
	if (!normalizedQuery) return catalog;
	return catalog.filter((entry) =>
		normalize(`${entry.name} ${entry.slug}`).includes(normalizedQuery),
	);
}
