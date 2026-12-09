import {
	DEFAULT_LOCALE,
	getTranslator,
	isLocale,
	type Locale,
	type Translator,
} from "@forge614-design/i18n";
import { cookies } from "next/headers";
import { cache } from "react";

export const LOCALE_COOKIE = "locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
export const LOCALE_COOKIE_OPTIONS = {
	path: "/",
	maxAge: LOCALE_COOKIE_MAX_AGE,
	sameSite: "lax",
	httpOnly: false,
} as const;

export function resolveLocale(cookieValue: string | undefined): Locale {
	return isLocale(cookieValue) ? cookieValue : DEFAULT_LOCALE;
}

export const getLocale = cache(async (): Promise<Locale> => {
	const stored = (await cookies()).get(LOCALE_COOKIE)?.value;
	return resolveLocale(stored);
});

export async function getServerTranslator(): Promise<Translator> {
	return getTranslator(await getLocale());
}
