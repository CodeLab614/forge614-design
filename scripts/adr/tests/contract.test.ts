import { describe, expect, it } from "vitest";

import {
	adrFileName,
	formatAdrNumber,
	parseAdr,
	slugify,
} from "../contract.ts";
import { adrText } from "./fixtures.ts";

describe("slugify", () => {
	it("quita acentos, pasa a minúsculas y une con guiones", () => {
		expect(slugify("Monorepo limpio: registry de shadcn, no npm")).toBe(
			"monorepo-limpio-registry-de-shadcn-no-npm",
		);
		expect(slugify("  Ñandú — ¿Árbol?  ")).toBe("nandu-arbol");
	});

	it("devuelve vacío si no hay letras ni números", () => {
		expect(slugify("— ¿? —")).toBe("");
	});
});

describe("adrFileName", () => {
	it("usa cuatro dígitos", () => {
		expect(formatAdrNumber(7)).toBe("0007");
		expect(adrFileName(12, "clean-monorepo")).toBe("0012-clean-monorepo.md");
	});
});

describe("parseAdr", () => {
	it("lee la cabecera en los dos idiomas", () => {
		for (const language of ["es", "en"] as const) {
			const parsed = parseAdr(adrText(language), language);
			expect(parsed).toEqual({
				kind: "ok",
				value: {
					number: 1,
					title: language === "es" ? "Una decisión" : "A decision",
					date: "2026-12-02",
					status: "proposed",
					issue: 2,
				},
			});
		}
	});

	it("rechaza un estado, una fecha o un issue inválidos", () => {
		const parsed = parseAdr(
			adrText("es", { status: "proposed", date: "2026-02-30", issue: "2" }),
			"es",
		);
		expect(parsed.kind).toBe("error");
		if (parsed.kind === "error") {
			expect(parsed.problems).toHaveLength(3);
		}
	});

	it("exige las secciones del idioma, en orden", () => {
		const parsed = parseAdr(
			adrText("en").replace("## Decision", "## Decisión"),
			"en",
		);
		expect(parsed.kind).toBe("error");
		if (parsed.kind === "error") {
			expect(parsed.problems.join()).toContain("## Decision");
		}
	});

	it("no confunde un ADR en inglés con uno en español", () => {
		expect(parseAdr(adrText("en"), "es").kind).toBe("error");
	});
});
