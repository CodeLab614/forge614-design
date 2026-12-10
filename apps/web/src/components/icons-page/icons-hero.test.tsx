import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IconsHero } from "./icons-hero";

function render(locale: "es" | "en", iconCount: number, brandCount: number) {
	return renderToStaticMarkup(
		<I18nProvider locale={locale}>
			<IconsHero iconCount={iconCount} brandCount={brandCount} />
		</I18nProvider>,
	);
}

describe("IconsHero", () => {
	it.each([
		{
			iconCount: 0,
			brandCount: 0,
			es: "0 iconos y 0 marcas",
			en: "0 icons and 0 brands",
		},
		{
			iconCount: 0,
			brandCount: 1,
			es: "0 iconos y 1 marca",
			en: "0 icons and 1 brand",
		},
		{
			iconCount: 0,
			brandCount: 2,
			es: "0 iconos y 2 marcas",
			en: "0 icons and 2 brands",
		},
		{
			iconCount: 1,
			brandCount: 0,
			es: "1 icono y 0 marcas",
			en: "1 icon and 0 brands",
		},
		{
			iconCount: 1,
			brandCount: 1,
			es: "1 icono y 1 marca",
			en: "1 icon and 1 brand",
		},
		{
			iconCount: 1,
			brandCount: 2,
			es: "1 icono y 2 marcas",
			en: "1 icon and 2 brands",
		},
		{
			iconCount: 2,
			brandCount: 0,
			es: "2 iconos y 0 marcas",
			en: "2 icons and 0 brands",
		},
		{
			iconCount: 2,
			brandCount: 1,
			es: "2 iconos y 1 marca",
			en: "2 icons and 1 brand",
		},
		{
			iconCount: 2,
			brandCount: 2,
			es: "2 iconos y 2 marcas",
			en: "2 icons and 2 brands",
		},
	])(
		"renders $iconCount icons and $brandCount brands in both locales",
		({ iconCount, brandCount, es, en }) => {
			expect(render("es", iconCount, brandCount)).toContain(es);
			expect(render("en", iconCount, brandCount)).toContain(en);
		},
	);

	it("renders the title and lead with the specified responsive scale", () => {
		const html = render("es", 0, 0);

		expect(html).toContain("Icons</span>");
		expect(html).toContain("132px");
		expect(html).not.toContain("cuatro variantes");
		expect(html).toContain("data-icons-headline");
		expect(html).toContain("data-icons-lead");
	});
});
