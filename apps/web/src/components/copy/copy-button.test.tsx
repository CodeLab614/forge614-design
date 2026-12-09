import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CopyButton } from "./copy-button";

describe("CopyButton", () => {
	it("renders a labeled copy action with shared translated feedback", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="es">
				<CopyButton text="snippet" label="Copiar snippet" className="button" />
			</I18nProvider>,
		);

		expect(html).toContain('aria-label="Copiar snippet"');
		expect(html).toContain('class="button"');
		expect(html).toContain(">Copiar</button>");
		expect(html).toContain('aria-live="polite"');
	});

	it("shows a specific idle label while keeping shared copied feedback", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="es">
				<CopyButton
					text="<Users />"
					label="Copiar JSX"
					idleText="icons.copyJsx"
					className="button"
				/>
			</I18nProvider>,
		);
		expect(html).toContain(">Copiar JSX</button>");
		expect(html).toContain('aria-label="Copiar JSX"');
	});

	it("disables copying while the source is unavailable", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<CopyButton
					text=""
					getText={() => ""}
					label="Copy SVG"
					idleText="icons.copySvg"
					className="button"
					disabled
				/>
			</I18nProvider>,
		);

		expect(html).toContain('aria-label="Copy SVG" disabled=""');
		expect(html).not.toContain("Copied");
	});
});
