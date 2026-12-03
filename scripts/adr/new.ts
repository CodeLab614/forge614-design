/**
 * `bun run adr:new --es "<título>" --en "<title>" --issue <N>` — crea un ADR en los dos idiomas.
 *
 * ```
 * número    el mayor existente más uno; nunca reutiliza ni renumera
 * fichero   NNNN-<slug del título en inglés>.md, igual en docs/adr/es y docs/adr/en
 * estado    propuesta / proposed, con la fecha local del día
 * índices   se regeneran en el mismo acto
 * ```
 *
 * Todo se decide antes de escribir: si algo falla, no se escribe nada.
 */

import { planIndexes } from "./build-index.ts";
import {
	ADR_FILE_PATTERN,
	adrFileName,
	formatAdrNumber,
	LANGUAGES,
	type Language,
	MAX_ADR_NUMBER,
	parseAdr,
	type Result,
	slugify,
} from "./contract.ts";
import type { AdrSource } from "./index-builder.ts";
import {
	readAdrSources,
	readIndex,
	readTemplate,
	writeIndex,
	writeNewAdr,
} from "./repository.ts";

export interface NewAdrRequest {
	readonly titles: Readonly<Record<Language, string>>;
	readonly issue: number;
}

export interface NewAdrInputs {
	readonly sources: readonly AdrSource[];
	readonly readmes: Readonly<Record<Language, string | undefined>>;
	readonly templates: Readonly<Record<Language, string | undefined>>;
	readonly date: string;
}

export interface NewAdrPlan {
	readonly fileName: string;
	readonly adrs: Record<Language, string>;
	readonly readmes: Record<Language, string>;
}

const USAGE = 'uso: bun run adr:new --es "<título>" --en "<title>" --issue <N>';
const PLACEHOLDERS = ["number", "title", "date", "issue"] as const;

/** Lee `--es`, `--en` y `--issue` (también con la forma `--opción=valor`). */
export function parseNewAdrArguments(
	argv: readonly string[],
): Result<NewAdrRequest> {
	const options = new Map<string, string>();
	for (let at = 0; at < argv.length; at += 1) {
		const argument = argv[at] ?? "";
		const inline = /^--(es|en|issue)=(.*)$/s.exec(argument);
		if (inline !== null) {
			options.set(inline[1] ?? "", inline[2] ?? "");
		} else if (/^--(es|en|issue)$/.test(argument)) {
			const value = argv[at + 1];
			if (value === undefined) {
				return {
					kind: "error",
					problems: [`${argument} necesita un valor. ${USAGE}`],
				};
			}
			options.set(argument.slice(2), value);
			at += 1;
		} else {
			return {
				kind: "error",
				problems: [`argumento desconocido «${argument}». ${USAGE}`],
			};
		}
	}
	const problems: string[] = [];
	const titles: Partial<Record<Language, string>> = {};
	for (const language of LANGUAGES) {
		const title = options.get(language)?.trim() ?? "";
		if (title === "" || /[\r\n]/.test(title)) {
			problems.push(`--${language} tiene que ser un título de una sola línea`);
		}
		titles[language] = title;
	}
	if ((titles.en ?? "") !== "" && slugify(titles.en ?? "") === "") {
		problems.push(
			"--en no tiene letras ni números con los que nombrar el fichero",
		);
	}
	const issue = /^#?([1-9]\d*)$/.exec(options.get("issue") ?? "");
	if (issue === null) {
		problems.push(
			"--issue tiene que ser el número del issue de GitHub: 2 o #2",
		);
	}
	if (problems.length > 0) {
		return { kind: "error", problems: [...problems, USAGE] };
	}
	return {
		kind: "ok",
		value: {
			titles: titles as Record<Language, string>,
			issue: Number.parseInt(issue?.[1] ?? "0", 10),
		},
	};
}

/** Sustituye `{{number}}`, `{{title}}`, `{{date}}` e `{{issue}}`; todos tienen que aparecer. */
export function fillTemplate(
	template: string,
	values: Record<string, string>,
): Result<string> {
	const used = new Set(
		[...template.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1] ?? ""),
	);
	const missing = PLACEHOLDERS.filter((name) => !used.has(name));
	const unknown = [...used].filter(
		(name) => !(PLACEHOLDERS as readonly string[]).includes(name),
	);
	if (missing.length > 0 || unknown.length > 0) {
		return {
			kind: "error",
			problems: [
				`la plantilla tiene que usar exactamente ${PLACEHOLDERS.map((name) => `{{${name}}}`).join(", ")}`,
			],
		};
	}
	return {
		kind: "ok",
		value: template.replace(
			/\{\{(\w+)\}\}/g,
			(_, name: string) => values[name] ?? "",
		),
	};
}

/** Decide el ADR nuevo y los índices regenerados, sin escribir nada. */
export function planNewAdr(
	request: NewAdrRequest,
	inputs: NewAdrInputs,
): Result<NewAdrPlan> {
	const numbers = inputs.sources.map((source) =>
		Number.parseInt(ADR_FILE_PATTERN.exec(source.fileName)?.[1] ?? "0", 10),
	);
	const number = Math.max(0, ...numbers) + 1;
	if (number > MAX_ADR_NUMBER) {
		return {
			kind: "error",
			problems: [`no quedan números de cuatro dígitos (${number})`],
		};
	}
	const fileName = adrFileName(number, slugify(request.titles.en));

	const problems: string[] = [];
	const adrs: Partial<Record<Language, string>> = {};
	for (const language of LANGUAGES) {
		const template = inputs.templates[language];
		if (template === undefined) {
			problems.push(`${language}: no existe la plantilla`);
			continue;
		}
		const filled = fillTemplate(template, {
			number: formatAdrNumber(number),
			title: request.titles[language],
			date: inputs.date,
			issue: `#${request.issue}`,
		});
		if (filled.kind === "error") {
			problems.push(
				...filled.problems.map((problem) => `${language}: ${problem}`),
			);
			continue;
		}
		const parsed = parseAdr(filled.value, language);
		if (parsed.kind === "error") {
			problems.push(
				...parsed.problems.map(
					(problem) => `${language}: la plantilla rellena no vale: ${problem}`,
				),
			);
			continue;
		}
		adrs[language] = filled.value;
	}
	if (problems.length > 0) {
		return { kind: "error", problems };
	}

	const created = LANGUAGES.map((language) => ({
		language,
		fileName,
		content: adrs[language] ?? "",
	}));
	const readmes = planIndexes([...inputs.sources, ...created], inputs.readmes);
	if (readmes.kind === "error") {
		return readmes;
	}
	return {
		kind: "ok",
		value: {
			fileName,
			adrs: adrs as Record<Language, string>,
			readmes: readmes.value,
		},
	};
}

/** La fecha local de hoy, AAAA-MM-DD. */
export function localDate(now: Date = new Date()): string {
	const pad = (value: number) => String(value).padStart(2, "0");
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

if (import.meta.main) {
	const root = process.cwd();
	const request = parseNewAdrArguments(process.argv.slice(2));
	const planned =
		request.kind === "error"
			? request
			: planNewAdr(request.value, {
					sources: readAdrSources(root),
					readmes: { es: readIndex(root, "es"), en: readIndex(root, "en") },
					templates: {
						es: readTemplate(root, "es"),
						en: readTemplate(root, "en"),
					},
					date: localDate(),
				});
	if (planned.kind === "error") {
		console.error(
			`adr:new — no se escribe nada:\n${planned.problems.map((p) => `  - ${p}`).join("\n")}`,
		);
		process.exit(1);
	}
	for (const language of LANGUAGES) {
		writeNewAdr(
			root,
			language,
			planned.value.fileName,
			planned.value.adrs[language],
		);
		writeIndex(root, language, planned.value.readmes[language]);
	}
	console.log(
		`adr:new — creado ${planned.value.fileName} en docs/adr/es y docs/adr/en (propuesta) e índices regenerados.`,
	);
}
