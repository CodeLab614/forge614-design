import type { IconVariant } from "@forge614-design/icons";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";

export interface SpecimenEntry {
	readonly entry: IconCatalogEntry;
	readonly drawVariant?: IconVariant;
	readonly filledVariant?: IconVariant;
	readonly static: boolean;
}

export function specimenOrder(
	catalog: readonly IconCatalogEntry[],
): SpecimenEntry[] {
	const pairs = catalog.filter(
		(entry) =>
			(entry.variants as readonly IconVariant[]).includes("Outline") &&
			(entry.variants as readonly IconVariant[]).includes("DuoTone"),
	);
	if (pairs.length) {
		return pairs.map((entry) => ({
			entry,
			drawVariant: "Outline",
			filledVariant: "DuoTone",
			static: false,
		}));
	}

	const partial = catalog.flatMap((entry) => {
		const drawVariant = (entry.variants as readonly IconVariant[]).includes(
			"Outline",
		)
			? ("Outline" as const)
			: undefined;
		const filledVariant = (entry.variants as readonly IconVariant[]).includes(
			"DuoTone",
		)
			? ("DuoTone" as const)
			: undefined;
		return drawVariant || filledVariant
			? [{ entry, drawVariant, filledVariant, static: false }]
			: [];
	});
	if (partial.length) return partial;

	const first = catalog[0];
	if (!first) return [];
	return [
		{
			entry: first,
			drawVariant: undefined,
			filledVariant: first.variants[0] as IconVariant | undefined,
			static: true,
		},
	];
}
