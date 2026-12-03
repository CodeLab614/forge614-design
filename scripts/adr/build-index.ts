/**
 * `bun run adr:index` — regenera el índice de ADRs de cada idioma (`docs/adr/<idioma>/README.md`).
 * `bun run adr:index --check` — no escribe: falla si algún ADR está mal o algún índice no está al día.
 */

import { LANGUAGES, type Language, type Result } from "./contract.ts";
import {
	type AdrSource,
	collectAdrs,
	renderIndex,
	spliceIndex,
} from "./index-builder.ts";
import { readAdrSources, readIndex, writeIndex } from "./repository.ts";

/** El README de cada idioma con su índice regenerado, sin escribir nada. */
export function planIndexes(
	sources: readonly AdrSource[],
	readmes: Readonly<Record<Language, string | undefined>>,
): Result<Record<Language, string>> {
	const catalog = collectAdrs(sources);
	if (catalog.kind === "error") {
		return catalog;
	}
	const problems: string[] = [];
	const planned: Partial<Record<Language, string>> = {};
	for (const language of LANGUAGES) {
		const readme = readmes[language];
		if (readme === undefined) {
			problems.push(`${language}: no existe el índice README.md`);
			continue;
		}
		const spliced = spliceIndex(
			readme,
			renderIndex(language, catalog.value[language]),
		);
		if (spliced.kind === "error") {
			problems.push(
				...spliced.problems.map(
					(problem) => `${language}/README.md: ${problem}`,
				),
			);
			continue;
		}
		planned[language] = spliced.value;
	}
	return problems.length > 0
		? { kind: "error", problems }
		: { kind: "ok", value: planned as Record<Language, string> };
}

function readReadmes(root: string): Record<Language, string | undefined> {
	return { es: readIndex(root, "es"), en: readIndex(root, "en") };
}

if (import.meta.main) {
	const root = process.cwd();
	const check = process.argv.includes("--check");
	const readmes = readReadmes(root);
	const planned = planIndexes(readAdrSources(root), readmes);
	if (planned.kind === "error") {
		console.error(
			`adr:index — hay problemas:\n${planned.problems.map((p) => `  - ${p}`).join("\n")}`,
		);
		process.exit(1);
	}
	const stale = LANGUAGES.filter(
		(language) => planned.value[language] !== readmes[language],
	);
	if (check) {
		if (stale.length > 0) {
			console.error(
				`adr:index — el índice no está al día en: ${stale.join(", ")}. Ejecuta bun run adr:index.`,
			);
			process.exit(1);
		}
		console.log("adr:index — ADRs válidos e índices al día.");
	} else {
		for (const language of stale) {
			writeIndex(root, language, planned.value[language]);
		}
		console.log(
			stale.length > 0
				? `adr:index — índice regenerado en: ${stale.join(", ")}.`
				: "adr:index — los índices ya estaban al día.",
		);
	}
}
