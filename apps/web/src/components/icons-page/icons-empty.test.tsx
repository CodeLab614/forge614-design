import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SPECIMEN_PANEL_CLASS } from "./constants";
import { IconsEmpty } from "./icons-empty";

function render(locale: "es" | "en") {
	return renderToStaticMarkup(
		<I18nProvider locale={locale}>
			<IconsEmpty />
		</I18nProvider>,
	);
}

describe("IconsEmpty", () => {
	it("announces the empty state and provides a home link in Spanish", () => {
		const html = render("es");

		expect(html).toContain('role="status"');
		expect(html).toContain("0 iconos en cuatro variantes");
		expect(html).toContain("<h1");
		expect(html).toContain("Aún no hay iconos");
		expect(html).toContain(
			"Se añaden de uno en uno y cada uno se revisa antes de publicarse.",
		);
		expect(html).toContain("Vuelve pronto.");
		const specimenPanel = html.match(/aria-hidden="true" class="([^"]*)"/);
		for (const className of SPECIMEN_PANEL_CLASS.split(" ")) {
			expect(specimenPanel?.[1]).toContain(className);
		}
		expect(html).toContain('href="/"');
		expect(html).toContain("Volver al inicio");
		expect(html).toContain('viewBox="0 0 24 24"');
	});

	it("renders the English empty state", () => {
		const html = render("en");

		expect(html).toContain("No icons yet");
		expect(html).toContain("0 icons in four variants");
		expect(html).toContain(
			"They are added one at a time and each one is reviewed before it is published. Check back soon.",
		);
		expect(html).toContain("Back to home");
	});
});
