import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { INSTALL_COMMAND } from "./constants";
import { HomeHero } from "./home-hero";

function render(locale: "es" | "en") {
	return renderToStaticMarkup(
		<I18nProvider locale={locale}>
			<HomeHero />
		</I18nProvider>,
	);
}

describe("HomeHero", () => {
	it.each([
		{
			locale: "es" as const,
			line1: "Interfaces vivas.",
			line2: "En un comando.",
			lead: "Temas completos con componentes animados con GSAP e iconos para web y React Native. Elige un tema, copia lo que necesites y el código queda en tu proyecto.",
			label: "Copiar el comando de instalación",
			explore: "Ver iconos",
		},
		{
			locale: "en" as const,
			line1: "Living interfaces.",
			line2: "In one command.",
			lead: "Complete themes with GSAP-animated components and icons for web and React Native. Pick a theme, copy what you need and the code stays in your project.",
			label: "Copy the install command",
			explore: "Browse icons",
		},
	])(
		"renders the $locale home copy and install command",
		({ locale, line1, line2, lead, label, explore }) => {
			const html = render(locale);
			const visibleText = html.replace(/<[^>]*>/g, "");

			expect(html).toContain(line1);
			expect(html).toContain(line2);
			expect(html).toContain(lead);
			expect(html.match(/data-home-headline/g) ?? []).toHaveLength(2);
			expect(html.match(/data-home-copy/g) ?? []).toHaveLength(2);
			expect(visibleText).toContain(INSTALL_COMMAND);
			expect(html).toContain(`aria-label="${label}"`);
			expect(html).toContain(`href="/icons"`);
			expect(html).toContain('data-transition-name="forge614-icons-dock"');
			expect(visibleText).toContain(explore);
		},
	);
});
