import enCatalog from "../locales/en.json";
import esCatalog from "../locales/es.json";

import type { Locale } from "./locale";

/** La forma del catálogo canónico. */
export type Catalog = typeof esCatalog;

type LeafPaths<T> = {
	[K in keyof T & string]: T[K] extends string ? K : `${K}.${LeafPaths<T[K]>}`;
}[keyof T & string];

/** Rutas con punto que llevan a una hoja del catálogo español. */
export type TranslationKey = LeafPaths<Catalog>;

const CATALOGS: Readonly<Record<Locale, Catalog>> = {
	es: esCatalog,
	en: enCatalog,
};

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function flatten(
	node: Readonly<Record<string, unknown>>,
	prefix: string,
	out: Map<string, string>,
): void {
	for (const [key, value] of Object.entries(node)) {
		const path = prefix === "" ? key : `${prefix}.${key}`;
		if (typeof value === "string") {
			out.set(path, value);
		} else if (isRecord(value)) {
			flatten(value, path, out);
		}
	}
}

const FLATTENED = new Map<Locale, ReadonlyMap<string, string>>();

/** Devuelve los mensajes de un idioma indexados por su clave con puntos. */
export function catalogMessages(locale: Locale): ReadonlyMap<string, string> {
	const cached = FLATTENED.get(locale);
	if (cached !== undefined) {
		return cached;
	}

	const messages = new Map<string, string>();
	flatten(CATALOGS[locale], "", messages);
	FLATTENED.set(locale, messages);
	return messages;
}

/** Todas las claves del catálogo español, en orden estable. */
export function translationKeys(): readonly TranslationKey[] {
	return [...catalogMessages("es").keys()].sort() as TranslationKey[];
}

/** Devuelve el catálogo anidado de un idioma. */
export function catalog(locale: Locale): Catalog {
	return CATALOGS[locale];
}
