import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import { describe, expect, it } from "vitest";
import { categoryCounts, filterCatalog } from "./catalog-filter";

const catalog = [
	{
		slug: "users",
		name: "Users",
		variants: ["Outline"],
		category: "people",
		attribution: {},
	},
	{
		slug: "cafe",
		name: "Cafe",
		variants: ["Fill"],
		category: "commerce",
		attribution: {},
	},
	{
		slug: "google",
		name: "Google",
		variants: ["Fill"],
		category: "brands",
		attribution: {},
	},
] as unknown as readonly IconCatalogEntry[];

describe("filterCatalog", () => {
	it("matches without case or accent sensitivity", () => {
		expect(filterCatalog(catalog, "USERS", "Outline", "all")).toEqual([
			catalog[0],
		]);
		expect(filterCatalog(catalog, "café", "Fill", "all")).toEqual([catalog[1]]);
	});

	it("returns the full catalog for an empty query", () => {
		expect(filterCatalog(catalog, "  ", "Outline", "all")).toEqual([
			catalog[0],
		]);
	});

	it("requires the selected variant even when the query matches", () => {
		expect(filterCatalog(catalog, "cafe", "Outline", "all")).toEqual([]);
	});

	it("filters by category together with the query and variant", () => {
		expect(filterCatalog(catalog, "goo", "Fill", "brands")).toEqual([
			catalog[2],
		]);
		expect(filterCatalog(catalog, "goo", "Outline", "brands")).toEqual([]);
		expect(filterCatalog(catalog, "", "Fill", "brands")).toEqual([catalog[2]]);
	});

	it("counts categories after applying the query and variant", () => {
		expect(categoryCounts(catalog, "", "Fill")).toMatchObject({
			brands: 1,
			commerce: 1,
			people: 0,
		});
		expect(categoryCounts(catalog, "goo", "Fill")).toMatchObject({
			brands: 1,
			commerce: 0,
			people: 0,
		});
	});
});
