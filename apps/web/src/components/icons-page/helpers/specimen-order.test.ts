import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import { describe, expect, it } from "vitest";
import { specimenOrder } from "./specimen-order";

const catalog = [
	{ slug: "fill", name: "Fill", variants: ["Fill"], attribution: {} },
	{
		slug: "pair-a",
		name: "PairA",
		variants: ["Outline", "DuoTone"],
		attribution: {},
	},
	{
		slug: "outline",
		name: "Outline",
		variants: ["Outline"],
		attribution: {},
	},
	{
		slug: "pair-b",
		name: "PairB",
		variants: ["Outline", "DuoTone"],
		attribution: {},
	},
	{
		slug: "google",
		name: "Google",
		category: "brands",
		variants: ["Mono", "Color"],
		attribution: {},
	},
] as unknown as readonly IconCatalogEntry[];

describe("specimenOrder", () => {
	it("keeps only Outline and DuoTone pairs in catalog order when pairs exist", () => {
		expect(specimenOrder(catalog).map(({ entry }) => entry.slug)).toEqual([
			"pair-a",
			"pair-b",
		]);
	});

	it("excludes brands even when no drawing pairs are available", () => {
		expect(
			specimenOrder(catalog.filter((entry) => entry.category === "brands")),
		).toEqual([]);
	});

	it("uses entries with either drawing variant when there are no pairs", () => {
		const partial = catalog.filter(
			(entry) => entry.slug !== "pair-a" && entry.slug !== "pair-b",
		);
		expect(specimenOrder(partial).map(({ entry }) => entry.slug)).toEqual([
			"outline",
		]);
	});

	it("falls back to the first catalog entry and its first variant", () => {
		const fillOnly = [catalog[0]] as readonly IconCatalogEntry[];
		expect(specimenOrder(fillOnly)).toEqual([
			{
				entry: fillOnly[0],
				drawVariant: undefined,
				filledVariant: "Fill",
				static: true,
			},
		]);
	});
});
