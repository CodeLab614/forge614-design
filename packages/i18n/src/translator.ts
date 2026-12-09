import { IntlMessageFormat } from "intl-messageformat";

import { catalogMessages, type TranslationKey } from "./catalog";
import { DEFAULT_LOCALE, type Locale } from "./locale";

export interface TranslationValues {
	[name: string]: string | number | boolean | Date | null | undefined;
}

export interface Translator {
	(key: TranslationKey, values?: TranslationValues): string;
	readonly locale: Locale;
}

function toText(formatted: string | string[], fallback: string): string {
	if (typeof formatted === "string") {
		return formatted;
	}
	return Array.isArray(formatted) ? formatted.join("") : fallback;
}

function createTranslator(locale: Locale): Translator {
	const compiled = new Map<string, IntlMessageFormat>();
	const own = catalogMessages(locale);
	const canonical = catalogMessages(DEFAULT_LOCALE);

	const translate = (
		key: TranslationKey,
		values?: TranslationValues,
	): string => {
		const ownPattern = own.get(key);
		const pattern = ownPattern ?? canonical.get(key);
		const source = ownPattern === undefined ? DEFAULT_LOCALE : locale;

		if (pattern === undefined) {
			console.error(
				`[i18n] clave desconocida "${key}" en la locale "${locale}"`,
			);
			return key;
		}

		try {
			const cacheKey = `${source}:${key}`;
			let message = compiled.get(cacheKey);
			if (message === undefined) {
				message = new IntlMessageFormat(pattern, source);
				compiled.set(cacheKey, message);
			}
			return toText(message.format<string>(values), pattern);
		} catch (error) {
			const detail = error instanceof Error ? error.message : String(error);
			console.error(
				`[i18n] no se pudo formatear "${key}" (${locale}): ${detail}`,
			);
			if (source !== DEFAULT_LOCALE) {
				const fallback = canonical.get(key);
				if (fallback !== undefined) {
					try {
						const fallbackCacheKey = `${DEFAULT_LOCALE}:${key}`;
						let fallbackMessage = compiled.get(fallbackCacheKey);
						if (fallbackMessage === undefined) {
							fallbackMessage = new IntlMessageFormat(fallback, DEFAULT_LOCALE);
							compiled.set(fallbackCacheKey, fallbackMessage);
						}
						return toText(fallbackMessage.format<string>(values), fallback);
					} catch {
						return fallback;
					}
				}
			}
			return canonical.get(key) ?? pattern;
		}
	};

	return Object.assign(translate, { locale });
}

const TRANSLATORS = new Map<Locale, Translator>();

/** Devuelve la instancia de traductor en caché para un idioma. */
export function getTranslator(locale: Locale): Translator {
	const cached = TRANSLATORS.get(locale);
	if (cached !== undefined) {
		return cached;
	}

	const translator = createTranslator(locale);
	TRANSLATORS.set(locale, translator);
	return translator;
}
