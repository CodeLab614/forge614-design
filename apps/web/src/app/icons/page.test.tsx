import { getTranslator } from "@forge614-design/i18n";
import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "../../components/theme-provider";
import { generateMetadata, default as IconsPage } from "./page";

vi.mock("@forge614-design/icons/catalog", () => ({ ICON_CATALOG: [] }));
vi.mock("../../i18n/locale", () => ({
	getServerTranslator: async () => getTranslator("en"),
}));

describe("/icons page", () => {
	it("shows the empty state with the active bare header and no dock", async () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<ThemeProvider>{await IconsPage()}</ThemeProvider>
			</I18nProvider>,
		);

		expect(html).toContain("No icons yet");
		expect(html).toContain('aria-current="page"');
		expect(html).toContain("top-0");
		expect(html).not.toContain('role="toolbar"');
	});

	it("sets the translated page title", async () => {
		await expect(generateMetadata()).resolves.toEqual({
			title: "Icons · forge614-design",
		});
	});
});
