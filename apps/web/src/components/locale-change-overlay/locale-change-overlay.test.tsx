import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LocaleChangeOverlay } from "./locale-change-overlay";

function render(locale: "es" | "en", pendingLocale: "es" | "en" | null) {
	return renderToStaticMarkup(
		<I18nProvider locale={locale}>
			<LocaleChangeOverlay pendingLocale={pendingLocale} />
		</I18nProvider>,
	);
}

describe("LocaleChangeOverlay", () => {
	it("announces the target language in the current Spanish locale", () => {
		const html = render("es", "en");

		expect(html).toContain("Cambiando a English…");
		expect(html).toContain('role="status"');
		expect(html).toContain('aria-live="polite"');
		expect(html).toContain('data-state="open"');
	});

	it("announces the target language in the current English locale", () => {
		expect(render("en", "es")).toContain("Switching to Español…");
	});

	it("does not show text or capture clicks when there is no pending locale", () => {
		const html = render("es", null);

		expect(html).toContain('role="status"');
		expect(html).toContain(
			'<span class="text-fg text-[14px] font-medium"></span>',
		);
		expect(html).toContain("pointer-events-none");
		expect(html).toContain("invisible");
		expect(html).toContain('data-state="closed"');
	});

	it("captures clicks while the target locale is pending", () => {
		expect(render("es", "en")).toContain("pointer-events-auto");
	});
});
