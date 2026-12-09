import { describe, expect, test } from "vitest";
import { analyzeHardcodedSource } from "../hardcoded.ts";
import { validateKeyConvention, validateParity } from "../keys.ts";
import { validatePlaceholders } from "../placeholders.ts";
import type { CatalogFile } from "../types.ts";

function catalog(
	locale: string,
	entries: Readonly<Record<string, string>>,
): CatalogFile {
	const messages = new Map(Object.entries(entries));
	return {
		locale,
		path: `packages/i18n/locales/${locale}.json`,
		source: "",
		shapes: new Map(
			[...messages.keys()].map((key) => [key, "string" as const]),
		),
		messages,
		problems: [],
	};
}

describe("i18n catalog validation", () => {
	test("reports differing placeholder names", () => {
		const [problem] = validatePlaceholders(
			catalog("es", { "a.b": "{count} iconos" }),
			catalog("en", { "a.b": "{total} icons" }),
		);

		expect(problem?.message).toContain("a.b");
		expect(problem?.message).toContain("count");
		expect(problem?.message).toContain("total");
	});

	test("reports a key missing from the other locale", () => {
		const [problem] = validateParity(
			catalog("es", { "home.title": "Inicio" }),
			catalog("en", {}),
		);

		expect(problem?.message).toContain("home.title");
		expect(problem?.message).toContain("en");
	});

	test("reports keys that do not follow the naming convention", () => {
		const problems = validateKeyConvention(
			catalog("es", { "Home.Title": "Inicio", a: "Texto" }),
		);

		expect(problems).toHaveLength(2);
		expect(problems.map(({ message }) => message).join(" ")).toContain(
			"Home.Title",
		);
	});

	test("reports an invalid ICU message with its key and locale", () => {
		const [problem] = validatePlaceholders(
			catalog("es", { "home.title": "Bienvenido" }),
			catalog("en", { "home.title": "{count" }),
		);

		expect(problem?.scope).toContain("en.json");
		expect(problem?.message).toContain("home.title");
	});

	test("reports an invalid ICU message in the canonical locale", () => {
		const [problem] = validatePlaceholders(
			catalog("es", { "home.title": "{count" }),
			catalog("en", { "home.title": "{count" }),
		);

		expect(problem?.message).toContain("home.title");
	});
});

describe("hardcoded copy validation", () => {
	test("reports JSX text with its path and line", () => {
		const result = analyzeHardcodedSource(
			"apps/web/src/page.tsx",
			"const Page = () => (\n  <p>Hola</p>\n);",
		);

		expect(result.hits).toContainEqual(
			expect.objectContaining({
				file: "apps/web/src/page.tsx",
				line: 2,
				text: "Hola",
			}),
		);
	});

	test("does not report class names as copy", () => {
		const result = analyzeHardcodedSource(
			"apps/web/src/page.tsx",
			'<div className="p-4" />',
		);

		expect(result.hits).toEqual([]);
	});

	test("accepts an ignore marker with a reason", () => {
		const result = analyzeHardcodedSource(
			"apps/web/src/page.tsx",
			"// i18n-ignore: marca registrada\n<p>Hola</p>",
		);

		expect(result.hits).toEqual([]);
		expect(result.problems).toEqual([]);
	});

	test("reports an ignore marker without a sufficient reason", () => {
		const result = analyzeHardcodedSource(
			"apps/web/src/page.tsx",
			"// i18n-ignore: x\n<p>Hola</p>",
		);

		expect(result.problems[0]?.scope).toBe("apps/web/src/page.tsx:1");
		expect(result.problems[0]?.message).toContain("sin motivo");
	});

	test("reports literal JSX expressions through the shared analyzer", () => {
		const result = analyzeHardcodedSource(
			"apps/web/src/page.tsx",
			'<p>{"Hola"}</p>',
		);

		expect(result.hits).toContainEqual(
			expect.objectContaining({ kind: "expresión JSX", text: "Hola" }),
		);
	});
});
