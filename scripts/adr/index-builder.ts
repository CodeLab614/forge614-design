/**
 * El índice de ADRs de cada idioma y la comprobación de que las dos versiones van a la par.
 *
 * ```
 * collectAdrs()    lee la cabecera de cada ADR y exige que cada decisión exista en los dos
 *                  idiomas con el mismo número, fecha, estado e issue
 * renderIndex()    la tabla del índice de un idioma
 * spliceIndex()    pone la tabla entre los marcadores del README, sin tocar el resto del texto
 * ```
 *
 * Funciones puras: no lee ni escribe el disco.
 */

import {
	ADR_FILE_PATTERN,
	type AdrHeader,
	LANGUAGES,
	type Language,
	parseAdr,
	type Result,
	STATUS_LABELS,
} from "./contract.ts";

export interface AdrSource {
	readonly language: Language;
	readonly fileName: string;
	readonly content: string;
}

export interface AdrEntry extends AdrHeader {
	readonly fileName: string;
}

export type AdrCatalog = Record<Language, readonly AdrEntry[]>;

export const INDEX_START = "<!-- adr-index:start -->";
export const INDEX_END = "<!-- adr-index:end -->";

const INDEX_HEADINGS: Record<
	Language,
	readonly [string, string, string, string, string]
> = {
	es: ["ADR", "Título", "Estado", "Fecha", "Issue"],
	en: ["ADR", "Title", "Status", "Date", "Issue"],
};

const EMPTY_INDEX: Record<Language, string> = {
	es: "Todavía no hay ADRs.",
	en: "There are no ADRs yet.",
};

/** Las cabeceras de todos los ADRs, ordenadas por número, o la lista de lo que está mal. */
export function collectAdrs(sources: readonly AdrSource[]): Result<AdrCatalog> {
	const problems: string[] = [];
	const catalog: Record<Language, AdrEntry[]> = { es: [], en: [] };

	for (const source of sources) {
		const where = `${source.language}/${source.fileName}`;
		const name = ADR_FILE_PATTERN.exec(source.fileName);
		if (name === null) {
			problems.push(
				`${where}: el nombre tiene que ser NNNN-slug.md en minúsculas`,
			);
			continue;
		}
		const parsed = parseAdr(source.content, source.language);
		if (parsed.kind === "error") {
			problems.push(
				...parsed.problems.map((problem) => `${where}: ${problem}`),
			);
			continue;
		}
		if (parsed.value.number !== Number.parseInt(name[1] ?? "0", 10)) {
			problems.push(
				`${where}: el número del título no coincide con el del fichero`,
			);
			continue;
		}
		catalog[source.language].push({
			...parsed.value,
			fileName: source.fileName,
		});
	}

	for (const language of LANGUAGES) {
		const seen = new Map<number, string>();
		for (const entry of catalog[language]) {
			const previous = seen.get(entry.number);
			if (previous !== undefined) {
				problems.push(
					`${language}: el número ${entry.number} está repetido en ${previous} y ${entry.fileName}`,
				);
			}
			seen.set(entry.number, entry.fileName);
		}
		catalog[language].sort((left, right) => left.number - right.number);
	}

	const [first, second] = LANGUAGES;
	const byName = (language: Language) =>
		new Map(catalog[language].map((entry) => [entry.fileName, entry]));
	const firstByName = byName(first);
	const secondByName = byName(second);
	for (const [fileName, entry] of firstByName) {
		const other = secondByName.get(fileName);
		if (other === undefined) {
			problems.push(
				`${first}/${fileName}: falta su versión en ${second}/${fileName}`,
			);
			continue;
		}
		for (const field of ["date", "status", "issue"] as const) {
			if (entry[field] !== other[field]) {
				problems.push(
					`${fileName}: «${field}» no coincide entre ${first} (${entry[field]}) y ${second} (${other[field]})`,
				);
			}
		}
	}
	for (const fileName of secondByName.keys()) {
		if (!firstByName.has(fileName)) {
			problems.push(
				`${second}/${fileName}: falta su versión en ${first}/${fileName}`,
			);
		}
	}

	return problems.length > 0
		? { kind: "error", problems }
		: { kind: "ok", value: catalog };
}

/**
 * La tabla del índice de un idioma, con un enlace relativo a cada ADR.
 *
 * WHY las columnas van alineadas: Biome formatea el Markdown y rellena cada columna hasta su celda
 * más ancha; si el índice no saliera ya así, `bun run check` lo cambiaría y `adr:index --check`
 * lo daría por desactualizado.
 */
export function renderIndex(
	language: Language,
	entries: readonly AdrEntry[],
): string {
	if (entries.length === 0) {
		return EMPTY_INDEX[language];
	}
	const rows: string[][] = [
		[...INDEX_HEADINGS[language]],
		...entries.map((entry) => [
			entry.fileName.slice(0, 4),
			`[${entry.title}](${entry.fileName})`,
			STATUS_LABELS[language][entry.status],
			entry.date,
			`#${entry.issue}`,
		]),
	];
	const length = (cell: string) => [...cell].length;
	const widths = rows[0]?.map((_, column) =>
		Math.max(3, ...rows.map((row) => length(row[column] ?? ""))),
	);
	const line = (cells: readonly string[]) =>
		`| ${cells
			.map(
				(cell, column) =>
					cell + " ".repeat((widths?.[column] ?? 0) - length(cell)),
			)
			.join(" | ")} |`;
	const [headings = [], ...body] = rows;
	return [
		line(headings),
		line((widths ?? []).map((width) => "-".repeat(width))),
		...body.map(line),
	].join("\n");
}

/** El README con la tabla nueva entre sus marcadores, o por qué no se puede. */
export function spliceIndex(readme: string, table: string): Result<string> {
	const start = readme.indexOf(INDEX_START);
	const end = readme.indexOf(INDEX_END);
	if (start === -1 || end === -1 || end < start) {
		return {
			kind: "error",
			problems: [
				`el README necesita los marcadores ${INDEX_START} y ${INDEX_END}, en ese orden`,
			],
		};
	}
	return {
		kind: "ok",
		value: `${readme.slice(0, start + INDEX_START.length)}\n\n${table}\n\n${readme.slice(end)}`,
	};
}
