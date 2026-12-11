import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ThemeProvider, useTheme } from "./theme-provider";

function ThemeSnapshot() {
	const { theme, resolvedTheme, systemTheme } = useTheme();
	return <output>{`${theme}:${resolvedTheme}:${systemTheme}`}</output>;
}

describe("ThemeProvider", () => {
	it("provides a stable server snapshot for theme and system values", () => {
		const html = renderToStaticMarkup(
			<ThemeProvider>
				<ThemeSnapshot />
			</ThemeProvider>,
		);

		expect(html).toContain("system:light:light");
	});
});
