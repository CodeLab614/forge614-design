import { describe, expect, it } from "vitest";

import {
	collectAdrs,
	INDEX_END,
	INDEX_START,
	renderIndex,
	spliceIndex,
} from "../index-builder.ts";
import { adrText } from "./fixtures.ts";

const pair = (
	fileName: string,
	overrides: Parameters<typeof adrText>[1] = {},
) =>
	(["es", "en"] as const).map((language) => ({
		language,
		fileName,
		content: adrText(language, overrides),
	}));

describe("collectAdrs", () => {
	it("acepta una decisión con sus dos versiones", () => {
		const catalog = collectAdrs(pair("0001-a-decision.md"));
		expect(catalog.kind).toBe("ok");
		if (catalog.kind === "ok") {
			expect(catalog.value.es).toHaveLength(1);
			expect(catalog.value.en[0]?.fileName).toBe("0001-a-decision.md");
		}
	});

	it("exige la versión en el otro idioma", () => {
		const [spanish] = pair("0001-a-decision.md");
		const catalog = collectAdrs(spanish ? [spanish] : []);
		expect(catalog).toEqual({
			kind: "error",
			problems: [
				"es/0001-a-decision.md: falta su versión en en/0001-a-decision.md",
			],
		});
	});

	it("exige el mismo estado en los dos idiomas", () => {
		const catalog = collectAdrs([
			{
				language: "es",
				fileName: "0001-a-decision.md",
				content: adrText("es"),
			},
			{
				language: "en",
				fileName: "0001-a-decision.md",
				content: adrText("en", { status: "accepted" }),
			},
		]);
		expect(catalog.kind).toBe("error");
		if (catalog.kind === "error") {
			expect(catalog.problems.join()).toContain("«status» no coincide");
		}
	});

	it("rechaza un número de fichero distinto al del título y nombres inválidos", () => {
		const catalog = collectAdrs([
			...pair("0002-a-decision.md"),
			{ language: "es", fileName: "Mal Nombre.md", content: "" },
		]);
		expect(catalog.kind).toBe("error");
		if (catalog.kind === "error") {
			expect(catalog.problems.join("\n")).toContain(
				"no coincide con el del fichero",
			);
			expect(catalog.problems.join("\n")).toContain("NNNN-slug.md");
		}
	});
});

describe("renderIndex y spliceIndex", () => {
	it("pinta la tabla con el estado en el idioma del índice", () => {
		const catalog = collectAdrs(pair("0001-a-decision.md"));
		if (catalog.kind !== "ok") throw new Error("catálogo inválido");
		expect(renderIndex("es", catalog.value.es)).toBe(
			[
				"| ADR  | Título                             | Estado    | Fecha      | Issue |",
				"| ---- | ---------------------------------- | --------- | ---------- | ----- |",
				"| 0001 | [Una decisión](0001-a-decision.md) | propuesta | 2026-12-02 | #2    |",
			].join("\n"),
		);
		expect(renderIndex("en", [])).toBe("There are no ADRs yet.");
	});

	it("solo reemplaza lo que hay entre los marcadores", () => {
		const readme = `# Título\n\n${INDEX_START}\nviejo\n${INDEX_END}\n\nPie.\n`;
		expect(spliceIndex(readme, "nuevo")).toEqual({
			kind: "ok",
			value: `# Título\n\n${INDEX_START}\n\nnuevo\n\n${INDEX_END}\n\nPie.\n`,
		});
		expect(spliceIndex("# Sin marcadores\n", "x").kind).toBe("error");
	});
});
