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
		variants: ["Mono"],
		category: "brands",
		attribution: {},
	},
	{
		slug: "github",
		name: "GitHub",
		variants: ["Color"],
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
			catalog[2],
			catalog[3],
		]);
	});

	it("requires the selected variant even when the query matches", () => {
		expect(filterCatalog(catalog, "cafe", "Outline", "all")).toEqual([]);
	});

	it("keeps brands across drawing variants while respecting category and query", () => {
		expect(filterCatalog(catalog, "goo", "Outline", "brands")).toEqual([
			catalog[2],
		]);
		expect(filterCatalog(catalog, "", "Outline", "brands")).toEqual([
			catalog[2],
			catalog[3],
		]);
		expect(filterCatalog(catalog, "missing", "Outline", "all")).toEqual([]);
	});

	it("counts categories after applying the query and variant", () => {
		expect(categoryCounts(catalog, "", "Outline")).toMatchObject({
			brands: 2,
			commerce: 0,
			people: 1,
		});
		expect(categoryCounts(catalog, "goo", "Outline")).toMatchObject({
			brands: 1,
			commerce: 0,
			people: 0,
		});
	});
});
