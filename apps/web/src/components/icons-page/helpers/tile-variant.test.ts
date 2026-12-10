import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import { describe, expect, it } from "vitest";
import { tileVariant } from "./tile-variant";

const monoAndColor = {
	slug: "google",
	name: "Google",
	category: "brands",
	variants: ["Color", "Mono"],
	attribution: {},
} as unknown as IconCatalogEntry;
const colorOnly = {
	slug: "github",
	name: "GitHub",
	category: "brands",
	variants: ["Color"],
	attribution: {},
} as unknown as IconCatalogEntry;
const drawing = {
	slug: "users",
	name: "Users",
	category: "people",
	variants: ["Fill", "Outline"],
	attribution: {},
} as unknown as IconCatalogEntry;

describe("tileVariant", () => {
	it("prefers Mono on brands, then uses the available brand variant", () => {
		expect(tileVariant(monoAndColor, "Outline")).toBe("Mono");
		expect(tileVariant(colorOnly, "Outline")).toBe("Color");
	});

	it("uses the dock variant for drawing icons", () => {
		expect(tileVariant(drawing, "Outline")).toBe("Outline");
	});
});
