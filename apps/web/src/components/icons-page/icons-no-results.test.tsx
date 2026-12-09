import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IconsNoResults } from "./icons-no-results";

describe("IconsNoResults", () => {
	it("shows the category-specific empty state when a category has no matching variant", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<IconsNoResults query="" variant="Outline" category="brands" />
			</I18nProvider>,
		);

		expect(html).toContain("No Brands icons with the Outline variant.");
	});

	it("shows the search empty state when a category and query have no matches", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<IconsNoResults query="missing" variant="Fill" category="brands" />
			</I18nProvider>,
		);

		expect(html).toContain("No icons match “missing”.");
		expect(html).not.toContain("No Brands icons");
	});
});
