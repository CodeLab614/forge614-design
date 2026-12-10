import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "../theme-provider";
import { GITHUB_URL } from "./constants";
import { SiteHeader } from "./site-header";

vi.mock("gsap", () => ({
	gsap: { set: vi.fn(), context: vi.fn() },
	default: {},
}));

function render(locale: "es" | "en", active?: "icons") {
	return renderToStaticMarkup(
		<I18nProvider locale={locale}>
			<ThemeProvider>
				<SiteHeader active={active} />
			</ThemeProvider>
		</I18nProvider>,
	);
}

describe("SiteHeader", () => {
	it("renders Spanish navigation and theme label", () => {
		const html = render("es");

		expect(html).toContain("Temas");
		expect(html).toContain("Próximamente");
		expect(html).toContain('aria-label="Tema de la web"');
		expect(html).toContain('<nav aria-label="Navegación principal"');
	});

	it("renders English navigation and theme label", () => {
		const html = render("en");

		expect(html).toContain("Themes");
		expect(html).toContain("Coming soon");
		expect(html).toContain('aria-label="Site theme"');
		expect(html).toContain('<nav aria-label="Main navigation"');
	});

	it("uses one shared transition for the header without named child elements", () => {
		const html = render("en", "icons");
		expect(html).toContain('data-header-transition="forge614-site-header"');
		expect(html).not.toContain("data-transition-name=");
	});

	it("keeps the header and home layout within the viewport on narrow screens", () => {
		const html = render("es");
		const header = html.match(/<header[^>]*>/)?.[0] ?? "";
		const nav = html.match(/<nav[^>]*>/)?.[0] ?? "";
		const logo = html.match(/<a[^>]*href="\/"[^>]*>(.*?)<\/a>/)?.[1] ?? "";

		expect(nav).toContain("max-[899px]:hidden");
		expect(header).toContain("max-[639px]:gap-3");
		expect(logo).toContain("sr-only");
	});

	it("links the logo to the home page", () => {
		expect(render("es")).toMatch(
			/<a\b(?=[^>]*href="\/")(?=[^>]*aria-label="Inicio de forge614-design")[^>]*>/,
		);
	});

	it("links GitHub with a safe external target", () => {
		const html = render("es");

		expect(html).toContain(`href="${GITHUB_URL}"`);
		expect(html).toContain('rel="noreferrer"');
	});

	it("keeps Docs and Themes disabled and links Icons to its page", () => {
		const html = render("es");
		const nav = html.match(/<nav[^>]*>(.*?)<\/nav>/)?.[1] ?? "";
		const items = nav.match(/<span[^>]*aria-disabled="true"[^>]*>/g) ?? [];

		expect(items).toHaveLength(2);
		expect(nav).toContain('href="/icons"');
		expect(nav).toContain("Icons");
	});

	it("renders the bare header with Icons active and a status dot", () => {
		const html = render("es", "icons");
		const header = html.match(/<header[^>]*>/)?.[0] ?? "";
		const nav = html.match(/<nav[^>]*>(.*?)<\/nav>/)?.[1] ?? "";

		expect(header).toContain("top-0");
		expect(header).toContain("p-[18px_32px]");
		expect(header).toContain("backdrop-blur-[14px]");
		expect(header).not.toContain("rounded-[18px]");
		expect(nav).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/icons"/);
		expect(nav).toContain('aria-hidden="true"');
		expect(nav).toContain("size-[6px]");
	});

	it("gives navigation items a visible solid focus outline", () => {
		const html = render("es");
		const navItem = html.match(/<span[^>]*aria-disabled="true"[^>]*>/)?.[0];

		expect(navItem).toContain("focus-visible:outline-solid");
	});

	it("keeps the coming-soon reveal still when motion is reduced", () => {
		const html = render("es");
		const comingSoon = html.match(/<span[^>]*id="[^"]+"[^>]*>/)?.[0];

		expect(comingSoon).toContain("motion-reduce:transition-none");
		expect(comingSoon).toContain("motion-reduce:translate-y-0");
	});
});
