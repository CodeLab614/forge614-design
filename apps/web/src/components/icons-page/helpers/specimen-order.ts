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
			entry.category !== "brands" &&
			entry.variants.includes("Outline") &&
			entry.variants.includes("DuoTone"),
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
		if (entry.category === "brands") return [];
		const drawVariant = entry.variants.includes("Outline")
			? ("Outline" as const)
			: undefined;
		const filledVariant = entry.variants.includes("DuoTone")
			? ("DuoTone" as const)
			: undefined;
		return drawVariant || filledVariant
			? [{ entry, drawVariant, filledVariant, static: false }]
			: [];
	});
	if (partial.length) return partial;

	const first = catalog.find((entry) => entry.category !== "brands");
	if (!first) return [];
	return [
		{
			entry: first,
			drawVariant: undefined,
			filledVariant: first.variants[0],
			static: true,
		},
	];
}
