/** Los idiomas del producto, en orden estable. */
export const SUPPORTED_LOCALES = ["es", "en"] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

/** Idioma por defecto y fallback absoluto del producto. */
export const DEFAULT_LOCALE = "es" as const satisfies Locale;

/** Comprueba si un valor es uno de los idiomas soportados. */
export function isLocale(value: unknown): value is Locale {
	return (
		typeof value === "string" &&
		(SUPPORTED_LOCALES as readonly string[]).includes(value)
	);
}

/** Normaliza una etiqueta de idioma a un idioma soportado. */
export function normalizeLocale(value: unknown): Locale | undefined {
	if (typeof value !== "string") {
		return undefined;
	}

	const primary = value.trim().toLowerCase().replace(/_/g, "-").split("-")[0];
	return isLocale(primary) ? primary : undefined;
}
