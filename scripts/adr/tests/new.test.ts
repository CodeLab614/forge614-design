import { describe, expect, it } from "vitest";

import {
	fillTemplate,
	localDate,
	type NewAdrInputs,
	parseNewAdrArguments,
	planNewAdr,
} from "../new.ts";
import { readTemplate } from "../repository.ts";
import { adrText } from "./fixtures.ts";

const root = process.cwd();
const readme = "# Índice\n\n<!-- adr-index:start -->\n<!-- adr-index:end -->\n";

function inputs(overrides: Partial<NewAdrInputs> = {}): NewAdrInputs {
	return {
		sources: [],
		readmes: { es: readme, en: readme },
		templates: { es: readTemplate(root, "es"), en: readTemplate(root, "en") },
		date: "2026-12-02",
		...overrides,
	};
}

describe("parseNewAdrArguments", () => {
	it("lee los dos títulos y el issue, con o sin #", () => {
		expect(
			parseNewAdrArguments([
				"--es",
				"Monorepo limpio",
				"--en=Clean monorepo",
				"--issue",
				"#2",
			]),
		).toEqual({
			kind: "ok",
			value: {
				titles: { es: "Monorepo limpio", en: "Clean monorepo" },
				issue: 2,
			},
		});
	});

	it("explica todo lo que falta de una vez", () => {
		const parsed = parseNewAdrArguments(["--issue", "02"]);
		expect(parsed.kind).toBe("error");
		if (parsed.kind === "error") {
			expect(parsed.problems.join("\n")).toMatch(
				/--es[\s\S]*--en[\s\S]*--issue/,
			);
		}
	});

	it("rechaza argumentos desconocidos", () => {
		expect(parseNewAdrArguments(["Título suelto"]).kind).toBe("error");
	});
});

describe("fillTemplate", () => {
	it("exige todos los marcadores y ninguno desconocido", () => {
		expect(fillTemplate("{{number}} {{title}} {{date}}", {}).kind).toBe(
			"error",
		);
		expect(
			fillTemplate("{{number}} {{title}} {{date}} {{issue}} {{area}}", {}).kind,
		).toBe("error");
	});
});

describe("planNewAdr", () => {
	const request = {
		titles: { es: "Monorepo limpio", en: "Clean monorepo" },
		issue: 2,
	};

	it("crea las dos versiones desde las plantillas reales, en propuesta", () => {
		const planned = planNewAdr(request, inputs());
		expect(planned.kind).toBe("ok");
		if (planned.kind === "ok") {
			expect(planned.value.fileName).toBe("0001-clean-monorepo.md");
			expect(planned.value.adrs.es).toContain("# 0001 — Monorepo limpio");
			expect(planned.value.adrs.es).toContain("**Estado:** propuesta");
			expect(planned.value.adrs.en).toContain("**Status:** proposed");
			expect(planned.value.readmes.es).toContain(
				"| 0001 | [Monorepo limpio](0001-clean-monorepo.md) | propuesta | 2026-12-02 | #2    |",
			);
		}
	});

	it("toma el número siguiente al mayor existente", () => {
		const sources = (["es", "en"] as const).map((language) => ({
			language,
			fileName: "0007-older.md",
			content: adrText(language, { number: "0007" }),
		}));
		const planned = planNewAdr(request, inputs({ sources }));
		expect(planned.kind === "ok" && planned.value.fileName).toBe(
			"0008-clean-monorepo.md",
		);
	});

	it("no planifica nada si falta una plantilla", () => {
		const planned = planNewAdr(
			request,
			inputs({ templates: { es: undefined, en: undefined } }),
		);
		expect(planned.kind).toBe("error");
	});
});

describe("localDate", () => {
	it("formatea la fecha local como AAAA-MM-DD", () => {
		expect(localDate(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
	});
});
