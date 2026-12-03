/**
 * El contrato de un ADR bilingüe: dónde vive, cómo se nombra y qué cabecera y secciones lleva en
 * cada idioma.
 *
 * ```
 * docs/adr/es/NNNN-slug.md   versión en español
 * docs/adr/en/NNNN-slug.md   versión en inglés, con el mismo nombre de fichero
 * ```
 *
 * El slug sale del título en inglés, así que las dos versiones de una decisión comparten nombre de
 * fichero y se emparejan sin tabla aparte. Funciones puras: no lee ni escribe el disco.
 */

export const ADR_ROOT = "docs/adr";

export const LANGUAGES = ["es", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

export const STATUSES = [
	"proposed",
	"accepted",
	"rejected",
	"superseded",
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Language, Record<Status, string>> = {
	es: {
		proposed: "propuesta",
		accepted: "aceptada",
		rejected: "rechazada",
		superseded: "reemplazada",
	},
	en: {
		proposed: "proposed",
		accepted: "accepted",
		rejected: "rejected",
		superseded: "superseded",
	},
};

export interface FieldLabels {
	readonly date: string;
	readonly status: string;
	readonly issue: string;
	readonly supersedes: string;
	readonly supersededBy: string;
}

export const FIELD_LABELS: Record<Language, FieldLabels> = {
	es: {
		date: "Fecha",
		status: "Estado",
		issue: "Issue",
		supersedes: "Reemplaza a",
		supersededBy: "Reemplazada por",
	},
	en: {
		date: "Date",
		status: "Status",
		issue: "Issue",
		supersedes: "Supersedes",
		supersededBy: "Superseded by",
	},
};

export const SECTIONS: Record<Language, readonly string[]> = {
	es: ["Contexto", "Decisión", "Alternativas descartadas", "Consecuencias"],
	en: ["Context", "Decision", "Alternatives considered", "Consequences"],
};

/** El valor de un campo que no aplica: «Reemplaza a: —». */
export const EMPTY_VALUE = "—";
export const TITLE_SEPARATOR = " — ";
export const MAX_ADR_NUMBER = 9999;

/** `0001-clean-monorepo.md`: número de cuatro dígitos y slug en minúsculas sin acentos. */
export const ADR_FILE_PATTERN = /^(\d{4})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

export type Result<Value> =
	| { readonly kind: "ok"; readonly value: Value }
	| { readonly kind: "error"; readonly problems: readonly string[] };

export function isLanguage(value: string): value is Language {
	return (LANGUAGES as readonly string[]).includes(value);
}

export function formatAdrNumber(number: number): string {
	return String(number).padStart(4, "0");
}

/** El título sin acentos, en minúsculas y con guiones: «Monorepo limpio» → `monorepo-limpio`. */
export function slugify(title: string): string {
	return title
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
}

export function adrFileName(number: number, slug: string): string {
	return `${formatAdrNumber(number)}-${slug}.md`;
}

/** Lo que el índice necesita saber de un ADR. */
export interface AdrHeader {
	readonly number: number;
	readonly title: string;
	readonly date: string;
	readonly status: Status;
	readonly issue: number;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISSUE_PATTERN = /^#([1-9]\d*)$/;

function readField(
	lines: readonly string[],
	label: string,
): string | undefined {
	const prefix = `**${label}:** `;
	return lines
		.find((line) => line.startsWith(prefix))
		?.slice(prefix.length)
		.trim();
}

function isRealDate(value: string): boolean {
	if (!DATE_PATTERN.test(value)) {
		return false;
	}
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Lee la cabecera de un ADR y comprueba que lleva todas las secciones de su idioma, en orden. */
export function parseAdr(
	content: string,
	language: Language,
): Result<AdrHeader> {
	const lines = content.split("\n");
	const problems: string[] = [];
	const labels = FIELD_LABELS[language];

	const heading = /^# (\d{4}) — (.+)$/.exec(lines[0] ?? "");
	if (heading === null) {
		problems.push(
			`la primera línea tiene que ser «# NNNN${TITLE_SEPARATOR}Título»`,
		);
	}

	const date = readField(lines, labels.date);
	if (date === undefined || !isRealDate(date)) {
		problems.push(`«${labels.date}» tiene que ser una fecha real AAAA-MM-DD`);
	}

	const statusLabel = readField(lines, labels.status);
	const status = STATUSES.find(
		(candidate) => STATUS_LABELS[language][candidate] === statusLabel,
	);
	if (status === undefined) {
		const allowed = STATUSES.map(
			(candidate) => STATUS_LABELS[language][candidate],
		).join(", ");
		problems.push(`«${labels.status}» tiene que ser uno de: ${allowed}`);
	}

	const issue = ISSUE_PATTERN.exec(readField(lines, labels.issue) ?? "");
	if (issue === null) {
		problems.push(
			`«${labels.issue}» tiene que ser el issue de GitHub, con su #: #2`,
		);
	}

	for (const label of [labels.supersedes, labels.supersededBy]) {
		if (readField(lines, label) === undefined) {
			problems.push(
				`falta el campo «${label}» (usa «${EMPTY_VALUE}» si no aplica)`,
			);
		}
	}

	let cursor = 0;
	for (const section of SECTIONS[language]) {
		const at = lines.indexOf(`## ${section}`, cursor);
		if (at === -1) {
			problems.push(`falta la sección «## ${section}» o está fuera de orden`);
		} else {
			cursor = at + 1;
		}
	}

	if (
		problems.length > 0 ||
		heading === null ||
		status === undefined ||
		issue === null
	) {
		return { kind: "error", problems };
	}
	return {
		kind: "ok",
		value: {
			number: Number.parseInt(heading[1] ?? "0", 10),
			title: (heading[2] ?? "").trim(),
			date: date ?? "",
			status,
			issue: Number.parseInt(issue[1] ?? "0", 10),
		},
	};
}
