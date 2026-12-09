import { describe, expect, it } from "vitest";
import {
	attributionComment,
	ICON_LICENSES,
	parseAttribution,
} from "../attribution.ts";

const valid = {
	source: "Solar",
	author: "Forge",
	license: "CC-BY-4.0" as const,
	url: "https://example.com/icon",
};

describe("atribución de iconos", () => {
	it("acepta una atribución válida", () => {
		expect(parseAttribution(JSON.stringify(valid))).toEqual({
			attribution: valid,
		});
	});

	it("rechaza licencias fuera de la lista e identifica el campo", () => {
		expect(ICON_LICENSES).toEqual(["CC-BY-4.0", "MIT", "CC0-1.0"]);
		expect(
			parseAttribution(JSON.stringify({ ...valid, license: "GPL-3.0" })),
		).toEqual({
			problem: expect.stringContaining("license"),
		});
	});

	it("rechaza campos vacíos", () => {
		expect(
			parseAttribution(JSON.stringify({ ...valid, author: "  " })),
		).toEqual({
			problem: expect.stringContaining("author"),
		});
	});

	it.each(["\n", "\r", "\u2028", "\u2029", "\u0000"])(
		"rechaza caracteres de control o salto en todos los campos (%s)",
		(character) => {
			for (const field of [
				"source",
				"author",
				"license",
				"url",
				"original",
			] as const) {
				const value = {
					...valid,
					[field]: `${field === "license" ? "MIT" : "x"}${character}y`,
				};
				expect(parseAttribution(JSON.stringify(value))).toEqual({
					problem: expect.stringContaining(field),
				});
			}
		},
	);

	it("limita cada campo a 200 caracteres y valida URLs HTTP(S)", () => {
		for (const field of ["source", "author", "url", "original"] as const) {
			expect(
				parseAttribution(
					JSON.stringify({ ...valid, [field]: "x".repeat(201) }),
				),
			).toEqual({ problem: expect.stringContaining(field) });
		}
		for (const url of ["not a url", "ftp://example.com/icon"]) {
			expect(parseAttribution(JSON.stringify({ ...valid, url }))).toEqual({
				problem: expect.stringContaining("url"),
			});
		}
	});

	it("formatea la línea de atribución", () => {
		expect(attributionComment("Users", valid)).toBe(
			"// Users — adaptado de Solar (Forge) · CC-BY-4.0 · https://example.com/icon",
		);
		expect(attributionComment("Users", { ...valid, original: "Users" })).toBe(
			"// Users — adaptado de Solar «Users» (Forge) · CC-BY-4.0 · https://example.com/icon",
		);
	});
});
