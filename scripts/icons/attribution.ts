export const ICON_LICENSES = ["CC-BY-4.0", "MIT", "CC0-1.0"] as const;
export type IconLicense = (typeof ICON_LICENSES)[number];

export interface IconAttribution {
	readonly source: string;
	readonly author: string;
	readonly license: IconLicense;
	readonly url: string;
	readonly original?: string;
}

export type AttributionResult =
	| { readonly attribution: IconAttribution }
	| { readonly problem: string };

function validateTextField(
	field: string,
	value: unknown,
	optional = false,
): string | undefined {
	if (value === undefined && optional) return undefined;
	if (typeof value !== "string" || value.trim() === "")
		return `el campo ${field} debe ser un texto no vacío`;
	if (value.length > 200)
		return `el campo ${field} no puede superar 200 caracteres`;
	if (
		value.includes("\r") ||
		value.includes("\n") ||
		value.includes("\u2028") ||
		value.includes("\u2029") ||
		[...value].some((character) => {
			const code = character.codePointAt(0) ?? 0;
			return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
		})
	)
		return `el campo ${field} no puede contener saltos de línea ni caracteres de control`;
	return undefined;
}

export function parseAttribution(json: string): AttributionResult {
	let value: unknown;
	try {
		value = JSON.parse(json);
	} catch {
		return { problem: "JSON de atribución inválido" };
	}
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		return { problem: "la atribución debe ser un objeto" };
	}
	const record = value as Record<string, unknown>;
	for (const field of ["source", "author", "license", "url"] as const) {
		const problem = validateTextField(field, record[field]);
		if (problem) return { problem };
	}
	if (
		!(ICON_LICENSES as readonly string[]).includes(record.license as string)
	) {
		return {
			problem: `el campo license debe ser uno de: ${ICON_LICENSES.join(", ")}`,
		};
	}
	const originalProblem = validateTextField("original", record.original, true);
	if (originalProblem) return { problem: originalProblem };
	try {
		const url = new URL(record.url as string);
		if (url.protocol !== "https:" && url.protocol !== "http:")
			return { problem: "el campo url debe usar el protocolo https: o http:" };
	} catch {
		return { problem: "el campo url debe ser una URL válida" };
	}
	return {
		attribution: {
			source: record.source as string,
			author: record.author as string,
			license: record.license as IconLicense,
			url: record.url as string,
			...(record.original === undefined
				? {}
				: { original: record.original as string }),
		},
	};
}

export function serializeAttribution(attribution: IconAttribution): string {
	const ordered = {
		source: attribution.source,
		author: attribution.author,
		license: attribution.license,
		url: attribution.url,
		...(attribution.original === undefined
			? {}
			: { original: attribution.original }),
	};
	return `${JSON.stringify(ordered, null, 2)}\n`;
}

export function attributionComment(
	name: string,
	attribution: IconAttribution,
): string {
	return `// ${name} — adaptado de ${attribution.source}${attribution.original === undefined ? "" : ` «${attribution.original}»`} (${attribution.author}) · ${attribution.license} · ${attribution.url}`;
}
