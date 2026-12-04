import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, useI18n, useLocale, useTranslator } from "./context";

function TranslatedContent() {
	const t = useTranslator();
	const locale = useLocale();

	return (
		<p>
			{locale}: {t("home.comingSoon")}
		</p>
	);
}

function TranslatorOutsideProvider() {
	useTranslator();
	return null;
}

function LocaleChangePendingValue() {
	return <p>{String(useI18n().localeChangePending)}</p>;
}

describe("React i18n context", () => {
	it("provides the selected locale and translator", () => {
		const markup = renderToStaticMarkup(
			<I18nProvider locale="en">
				<TranslatedContent />
			</I18nProvider>,
		);

		expect(markup).toBe("<p>en: The site is under construction.</p>");
	});

	it("throws a provider-specific error when used outside the provider", () => {
		expect(() => renderToStaticMarkup(<TranslatorOutsideProvider />)).toThrow(
			"I18nProvider",
		);
	});

	it("defaults localeChangePending to false", () => {
		const markup = renderToStaticMarkup(
			<I18nProvider locale="en">
				<LocaleChangePendingValue />
			</I18nProvider>,
		);

		expect(markup).toBe("<p>false</p>");
	});

	it("provides localeChangePending when set by the adapter", () => {
		const markup = renderToStaticMarkup(
			<I18nProvider locale="en" localeChangePending={true}>
				<LocaleChangePendingValue />
			</I18nProvider>,
		);

		expect(markup).toBe("<p>true</p>");
	});
});
