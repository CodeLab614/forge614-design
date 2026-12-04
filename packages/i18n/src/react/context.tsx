"use client";

import { createContext, type ReactNode, useContext, useMemo } from "react";

import type { Locale } from "../locale";
import { getTranslator, type Translator } from "../translator";

export interface I18nContextValue {
	readonly locale: Locale;
	readonly t: Translator;
	readonly setLocale: (locale: Locale) => void;
	readonly localeChangePending: boolean;
}

export interface I18nProviderProps {
	readonly locale: Locale;
	readonly onLocaleChange?: (next: Locale) => void;
	readonly localeChangePending?: boolean;
	readonly children: ReactNode;
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

export function I18nProvider({
	locale,
	onLocaleChange,
	localeChangePending = false,
	children,
}: I18nProviderProps) {
	const value = useMemo<I18nContextValue>(
		() => ({
			locale,
			t: getTranslator(locale),
			localeChangePending,
			setLocale: (next: Locale) => {
				if (onLocaleChange === undefined) {
					console.warn(
						"[i18n] setLocale se ha llamado sin onLocaleChange: no habrá cambio",
					);
					return;
				}
				onLocaleChange(next);
			},
		}),
		[locale, onLocaleChange, localeChangePending],
	);

	return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
	const context = useContext(I18nContext);
	if (context === undefined) {
		throw new Error("useI18n debe usarse dentro de <I18nProvider>");
	}
	return context;
}

export function useTranslator(): Translator {
	return useI18n().t;
}

export function useLocale(): Locale {
	return useI18n().locale;
}
