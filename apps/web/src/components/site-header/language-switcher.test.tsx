import {
	getTranslator,
	type Locale,
	SUPPORTED_LOCALES,
} from "@forge614-design/i18n";
import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
	getLanguageOptions,
	LanguageSwitcher,
	requestLocaleChange,
} from "./language-switcher";

function render(locale: Locale, localeChangePending = false) {
	return renderToStaticMarkup(
		<I18nProvider locale={locale} localeChangePending={localeChangePending}>
			<LanguageSwitcher />
		</I18nProvider>,
	);
}

describe("LanguageSwitcher", () => {
	it("renders the closed Spanish menu trigger with its accessible name", () => {
		const html = render("es");
		const trigger = html.match(/<button\b[^>]*>/)?.[0];

		expect(html).toContain(">ES<svg");
		expect(trigger).toContain('aria-label="Cambiar idioma"');
		expect(trigger).toContain('aria-haspopup="menu"');
	});

	it("marks pending changes busy and aria-disabled without disabling the trigger", () => {
		const html = render("es", true);
		const trigger = html.match(/<button\b[^>]*>/)?.[0];

		expect(trigger).toContain('aria-disabled="true"');
		expect(trigger).toContain('aria-busy="true"');
		expect(trigger).not.toContain(" disabled");
	});

	it.each(["es", "en"] as const)(
		"returns every supported language in order with %s translations",
		(locale) => {
			const options = getLanguageOptions(locale, getTranslator(locale));

			expect(options).toEqual(
				SUPPORTED_LOCALES.map((code) => ({
					code,
					label: getTranslator(locale)(`language.names.${code}`),
					checked: code === locale,
				})),
			);
		},
	);

	it("does not request a locale change while one is pending", () => {
		const setLocale = vi.fn();

		requestLocaleChange(true, setLocale, "en", "es");

		expect(setLocale).not.toHaveBeenCalled();
	});

	it("does not request the current locale", () => {
		const setLocale = vi.fn();

		requestLocaleChange(false, setLocale, "es", "es");

		expect(setLocale).not.toHaveBeenCalled();
	});
});
