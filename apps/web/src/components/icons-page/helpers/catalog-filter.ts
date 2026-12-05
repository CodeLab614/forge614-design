import type { IconVariant } from "@forge614-design/icons";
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
	variant: IconVariant,
): readonly IconCatalogEntry[] {
	const normalizedQuery = normalize(query.trim());
	return catalog.filter(
		(entry) =>
			entry.variants.includes(variant) &&
			(!normalizedQuery ||
				normalize(`${entry.name} ${entry.slug}`).includes(normalizedQuery)),
	);
}
