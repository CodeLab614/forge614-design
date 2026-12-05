import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IconsHero } from "./icons-hero";

function render(locale: "es" | "en", count: number) {
	return renderToStaticMarkup(
		<I18nProvider locale={locale}>
			<IconsHero count={count} />
		</I18nProvider>,
	);
}

describe("IconsHero", () => {
	it.each([
		{ count: 0, es: "0 iconos", en: "0 icons" },
		{ count: 1, es: "1 icono", en: "1 icon" },
		{ count: 2, es: "2 iconos", en: "2 icons" },
	])("renders the $count icon count in both locales", ({ count, es, en }) => {
		expect(render("es", count)).toContain(es);
		expect(render("en", count)).toContain(en);
	});

	it("renders the title and lead with the specified responsive scale", () => {
		const html = render("es", 0);

		expect(html).toContain("Icons</span>");
		expect(html).toContain("132px");
		expect(html).toContain("iconos en cuatro variantes");
		expect(html).toContain("data-icons-headline");
		expect(html).toContain("data-icons-lead");
	});
});
