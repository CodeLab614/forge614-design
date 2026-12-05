import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import { describe, expect, it } from "vitest";
import { filterCatalog } from "./catalog-filter";

const catalog = [
	{ slug: "users", name: "Users", variants: ["Outline"], attribution: {} },
	{ slug: "cafe", name: "Cafe", variants: ["Fill"], attribution: {} },
] as unknown as readonly IconCatalogEntry[];

describe("filterCatalog", () => {
	it("matches without case or accent sensitivity", () => {
		expect(filterCatalog(catalog, "USERS", "Outline")).toEqual([catalog[0]]);
		expect(filterCatalog(catalog, "café", "Fill")).toEqual([catalog[1]]);
	});

	it("returns the full catalog for an empty query", () => {
		expect(filterCatalog(catalog, "  ", "Outline")).toEqual([catalog[0]]);
	});

	it("requires the selected variant even when the query matches", () => {
		expect(filterCatalog(catalog, "cafe", "Outline")).toEqual([]);
	});
});
