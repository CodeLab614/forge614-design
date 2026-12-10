import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "../theme-provider";
import { ThemeSwitcher } from "./theme-switcher";

vi.mock("gsap", () => ({
	gsap: { set: vi.fn(), context: vi.fn() },
	default: {},
}));

describe("ThemeSwitcher", () => {
	it("does not select an option during server rendering", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="es">
				<ThemeProvider>
					<ThemeSwitcher />
				</ThemeProvider>
			</I18nProvider>,
		);
		expect(html).toContain("max-[399px]:w-[172px]");
		const options = html.match(/<button[^>]*data-segmented-item[^>]*>/g) ?? [];

		expect(options).toHaveLength(3);
		expect(
			options.every((option) => !option.includes('aria-pressed="true"')),
		).toBe(true);
	});
});
