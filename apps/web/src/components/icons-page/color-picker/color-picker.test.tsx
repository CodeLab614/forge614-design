import { Popover } from "@base-ui/react/popover";
import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ColorPickerPanel } from "./color-picker";
import { applyThemeColor } from "./helpers/color-picker-actions";

describe("ColorPicker", () => {
	it("renders both sliders in the picker panel", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<Popover.Root defaultOpen>
					<ColorPickerPanel label="primary" onChange={() => {}} />
				</Popover.Root>
			</I18nProvider>,
		);
		expect((html.match(/role="slider"/g) ?? []).length).toBe(2);
	});

	it("uses the theme by clearing the custom color", () => {
		const onChange = vi.fn();
		applyThemeColor(onChange);
		expect(onChange).toHaveBeenCalledExactlyOnceWith(undefined);
	});

	it("renders the theme action as a button without pressed state", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<Popover.Root defaultOpen>
					<div>
						<ColorPickerPanel label="primary" onChange={() => {}} />
					</div>
				</Popover.Root>
			</I18nProvider>,
		);
		const button = html.slice(html.indexOf("Use theme color") - 250);
		expect(button).toContain("Use theme color");
		expect(button.slice(0, button.indexOf("Use theme color"))).toContain(
			"<button",
		);
		expect(button.slice(0, button.indexOf("Use theme color"))).not.toContain(
			"aria-pressed",
		);
	});
});
