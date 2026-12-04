/**
 * La lectura del contrato de idiomas y la comprobación del cableado de catálogos (`scripts/i18n/contract.ts`), sobre
 * árboles temporales con las dos piezas del package.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import {
	catalogPath,
	I18N_PACKAGE_DIR,
	LOCALE_CONTRACT_FILE,
} from "../constants.ts";
import { readLocaleContract, validateCatalogWiring } from "../contract.ts";

const created: string[] = [];

afterAll(() => {
	for (const path of created.splice(0)) {
		rmSync(path, { recursive: true, force: true });
	}
});

function treeWith(files: Readonly<Record<string, string>>): string {
	const root = mkdtempSync(join(tmpdir(), "i18n-contract-"));
	created.push(root);
	for (const [path, content] of Object.entries(files)) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), content);
	}
	return root;
}

const CATALOG_FILE = join(I18N_PACKAGE_DIR, "src", "catalog.ts");

function contractOf(source: string) {
	return readLocaleContract(treeWith({ [LOCALE_CONTRACT_FILE]: source }));
}

function problemsOf(source: string): readonly string[] {
	const result = contractOf(source);
	return result.kind === "error"
		? result.problems.map((problem) => problem.message)
		: [];
}

describe("readLocaleContract", () => {
	test("reads the supported locales and the default, whatever wraps the values", () => {
		const result = contractOf(
			[
				'export const SUPPORTED_LOCALES = (["es", "en"] as const) satisfies readonly string[];',
				'export const DEFAULT_LOCALE = "es" as const;',
			].join("\n"),
		);
		expect(result).toEqual({
			kind: "ok",
			contract: { supported: ["es", "en"], defaultLocale: "es" },
		});
	});

	test("a missing file is a problem", () => {
		const result = readLocaleContract(treeWith({}));
		expect(result.kind).toBe("error");
		if (result.kind === "error") {
			expect(result.problems[0]?.scope).toBe(LOCALE_CONTRACT_FILE);
		}
	});

	test("a contract without the two declarations reports both", () => {
		expect(problemsOf("export const OTHER = 1;")).toEqual([
			"no declara `SUPPORTED_LOCALES` como una lista literal de cadenas",
			"no declara `DEFAULT_LOCALE` como una cadena literal",
		]);
	});

	test("declarations that are not literals are problems, and so are non-string elements", () => {
		expect(
			problemsOf(
				[
					'import { LIST } from "./list";',
					"export const SUPPORTED_LOCALES = LIST;",
					"export const DEFAULT_LOCALE = 5;",
				].join("\n"),
			),
		).toEqual([
			"no declara `SUPPORTED_LOCALES` como una lista literal de cadenas",
			"no declara `DEFAULT_LOCALE` como una cadena literal",
		]);
		expect(
			problemsOf(
				'export const SUPPORTED_LOCALES = ["es", 3]; export const DEFAULT_LOCALE = "es";',
			),
		).toEqual([
			"`SUPPORTED_LOCALES` contiene un elemento que no es una cadena literal",
		]);
	});

	test("ignores statements that are not constants, destructurings and declarations without a value", () => {
		const result = contractOf(
			[
				"export function helper() {}",
				"export const { SUPPORTED_LOCALES: renamed } = {} as never;",
				"declare const DEFAULT_LOCALE: string;",
				'export const SUPPORTED_LOCALES = ["es"]; export const DEFAULT_LOCALE = "es";',
			].join("\n"),
		);
		expect(result.kind).toBe("ok");
	});

	test("an empty list, a default outside the list and a repeated locale are problems", () => {
		expect(
			problemsOf(
				'export const SUPPORTED_LOCALES = []; export const DEFAULT_LOCALE = "es";',
			),
		).toEqual(["`SUPPORTED_LOCALES` está vacío"]);
		expect(
			problemsOf(
				'export const SUPPORTED_LOCALES = ["en"]; export const DEFAULT_LOCALE = "es";',
			)[0],
		).toContain(
			'`DEFAULT_LOCALE` es "es" y no está en `SUPPORTED_LOCALES` (en)',
		);
		expect(
			problemsOf(
				'export const SUPPORTED_LOCALES = ["es", "en", "en", "en"]; export const DEFAULT_LOCALE = "es";',
			),
		).toEqual(["`SUPPORTED_LOCALES` repite en"]);
	});
});

describe("validateCatalogWiring", () => {
	const contract = { supported: ["es", "en"], defaultLocale: "es" };

	function wiring(catalog: string): readonly string[] {
		return validateCatalogWiring(
			contract,
			treeWith({ [CATALOG_FILE]: catalog }),
		).map((problem) => problem.message);
	}

	const COMPLETE = [
		'import es from "../locales/es.json";',
		'import en from "../locales/en.json";',
		"export const CATALOGS = { es, en };",
	].join("\n");

	test("a catalog module that imports and maps every locale has no problems", () => {
		expect(wiring(COMPLETE)).toEqual([]);
		expect(
			wiring(
				[
					'import es from "../locales/es.json";',
					'import en from "../locales/en.json";',
					'import "./side-effect";',
					'export const CATALOGS = { ...shared, "es": es, en: en, [computed]: 1, method() {} };',
				].join("\n"),
			),
		).toEqual([]);
	});

	test("a missing module is a problem", () => {
		expect(validateCatalogWiring(contract, treeWith({}))).toEqual([
			{
				scope: CATALOG_FILE,
				message: "no existe: nada cargaría los catálogos",
			},
		]);
	});

	test("CATALOGS has to be an object literal", () => {
		const expected =
			"no declara `CATALOGS` como un objeto literal: no se puede comprobar el cableado";
		expect(wiring("export const OTHER = 1;")).toEqual([expected]);
		expect(wiring("export const CATALOGS = build();")).toEqual([expected]);
	});

	test("reports the locales that are declared but not imported or not mapped, and the extra entries", () => {
		expect(
			wiring(
				[
					'import es from "../locales/es.json";',
					'import pt from "../locales/pt.json";',
					"export const CATALOGS = { es, pt };",
				].join("\n"),
			),
		).toEqual([
			"no importa `locales/en.json`: la locale `en` está declarada pero nunca se cargaría",
			"`CATALOGS` no tiene entrada para `en`: el catálogo se importaría y no se usaría",
			"`CATALOGS` tiene entrada para `pt`, que no está en `SUPPORTED_LOCALES`",
		]);
	});
});

describe("i18n paths", () => {
	test("a catalog lives under the locales directory, named after its locale", () => {
		expect(catalogPath("es")).toBe(
			join(I18N_PACKAGE_DIR, "locales", "es.json"),
		);
	});
});
