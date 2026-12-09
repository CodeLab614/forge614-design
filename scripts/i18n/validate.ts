/** Valida el contrato, los catálogos y el texto visible de la web. */

import { catalogFilesOnDisk, readCatalog } from "./catalogs.ts";
import { LOCALES_DIR } from "./constants.ts";
import { readLocaleContract, validateCatalogWiring } from "./contract.ts";
import { scanHardcodedCopy } from "./hardcoded.ts";
import { validateKeyConvention, validateParity } from "./keys.ts";
import { validatePlaceholders } from "./placeholders.ts";
import type { LocaleContract, Problem } from "./types.ts";

const problems: Problem[] = [];

function reportAll(found: readonly Problem[]): void {
	problems.push(...found);
}

function validateSupportedLocales(
	contract: LocaleContract,
): readonly Problem[] {
	return JSON.stringify(contract.supported) === JSON.stringify(["es", "en"])
		? []
		: [
				{
					scope: "packages/i18n/src/locale.ts",
					message: '`SUPPORTED_LOCALES` debe declarar exactamente ["es", "en"]',
				},
			];
}

function fail(): never {
	let currentScope = "";
	for (const problem of problems) {
		if (problem.scope !== currentScope) {
			currentScope = problem.scope;
			console.error(`  FAIL ${currentScope}`);
		}
		console.error(`       · ${problem.message}`);
	}
	console.error(
		`\ni18n:validate — ${problems.length} problema(s) encontrado(s).`,
	);
	process.exit(1);
}

function main(): void {
	const contract = readLocaleContract();
	if (contract.kind === "error") {
		reportAll(contract.problems);
		fail();
	}

	const { supported, defaultLocale } = contract.contract;
	reportAll(validateSupportedLocales(contract.contract));
	if (defaultLocale !== "es") {
		problems.push({
			scope: "packages/i18n/src/locale.ts",
			message: '`DEFAULT_LOCALE` debe ser "es"',
		});
	}
	reportAll(validateCatalogWiring(contract.contract));

	for (const locale of catalogFilesOnDisk()) {
		if (!supported.includes(locale)) {
			problems.push({
				scope: `${LOCALES_DIR}/${locale}.json`,
				message: "el catálogo no corresponde a una locale declarada",
			});
		}
	}

	const catalogs = new Map(
		supported.map((locale) => [locale, readCatalog(locale)]),
	);
	for (const catalog of catalogs.values()) reportAll(catalog.problems);
	const canonical = catalogs.get(defaultLocale);
	if (
		canonical === undefined ||
		canonical.problems.length > 0 ||
		canonical.messages.size === 0
	) {
		if (problems.length === 0) {
			problems.push({
				scope: `${LOCALES_DIR}/${defaultLocale}.json`,
				message: "el catálogo está vacío",
			});
		}
		fail();
	}

	reportAll(validateKeyConvention(canonical));
	for (const locale of supported) {
		if (locale === defaultLocale) continue;
		const other = catalogs.get(locale);
		if (other === undefined || other.problems.length > 0) continue;
		reportAll(validateParity(canonical, other));
		reportAll(validatePlaceholders(canonical, other));
	}

	const scan = scanHardcodedCopy();
	reportAll(scan.problems);
	for (const hit of scan.hits) {
		problems.push({
			scope: `${hit.file}:${hit.line}`,
			message: `copy sin traducir en ${hit.kind}: "${hit.text}" — regístralo con \`bun run i18n:add\``,
		});
	}

	if (problems.length > 0) fail();
	console.log(
		`i18n:validate — ${supported.length} locale(s) (${supported.join(", ")}), ` +
			`${canonical.messages.size} clave(s) con paridad completa, ` +
			`${scan.filesScanned} fichero(s) escaneado(s) sin copy hardcodeado.`,
	);
}

main();
