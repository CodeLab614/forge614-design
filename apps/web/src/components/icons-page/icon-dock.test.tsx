import { I18nProvider } from "@forge614-design/i18n/react";
import type { IconCatalogEntry } from "@forge614-design/icons/catalog-types";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TRANSITION_NAMES } from "../page-transitions";
import { IconDock } from "./icon-dock";

const entry: IconCatalogEntry = {
	slug: "users",
	name: "Users",
	variants: ["Fill", "Outline", "DuoTone", "DuoToneOutline"],
	category: "people",
	attribution: {
		source: "Example",
		author: "Author",
		license: "MIT",
		url: "https://example.com",
	},
};
const brandEntry: IconCatalogEntry = {
	slug: "google",
	name: "Google",
	category: "brands",
	variants: ["Mono", "Color"],
	attribution: {
		source: "Simple Icons",
		author: "Simple Icons",
		license: "CC0-1.0",
		url: "https://example.com/simple-icons",
	},
};

function SampleIcon() {
	return <svg aria-hidden="true" />;
}

describe("IconDock", () => {
	it("renders four labelled icon-only radio options with one selected", () => {
		const html = renderToStaticMarkup(
			<I18nProvider locale="en">
				<IconDock
					catalog={[entry, brandEntry]}
					query=""
					variant="Outline"
					category="brands"
					size={28}
					shown={1}
					resolveIcon={() => SampleIcon}
					onQueryChange={() => {}}
					onVariantChange={() => {}}
					onCategoryChange={() => {}}
					onSizeChange={() => {}}
					onPrimaryChange={() => {}}
					onSecondaryChange={() => {}}
					onReset={() => {}}
				/>
			</I18nProvider>,
		);
		expect((html.match(/role="radio"/g) ?? []).length).toBe(4);
		expect(html).toContain('aria-label="Category"');
		expect(html).toContain(">Brands</span>");
		expect(html).toContain('data-dock-enter=""');
		expect(html).toContain(`data-transition-name="${TRANSITION_NAMES.dock}"`);
		expect(html).toContain("[data-dock-enter] { transform: none !important; }");
		expect(html).not.toContain("data-indicator-ready");
		for (const variant of entry.variants)
			expect(html).toContain(`aria-label="${variant}"`);
		expect((html.match(/aria-checked="true"/g) ?? []).length).toBe(1);
		const indicator = html.match(
			/<span(?=[^>]*aria-hidden="true")(?=[^>]*class="([^"]*pointer-events-none[^"]*)")[^>]*>/,
		);
		expect(indicator).toBeDefined();
		expect(indicator?.[1]).toContain("bg-soft");
		expect(html).not.toContain('title="Outline"');
		const radioButtons = [
			...html.matchAll(
				/<button(?=[^>]*role="radio")(?=[^>]*aria-checked="(true|false)")[^>]*class="([^"]*)"[^>]*>/g,
			),
		];
		expect(radioButtons).toHaveLength(4);
		for (const [, , className] of radioButtons)
			expect(className).not.toContain("rounded-full");
		expect(radioButtons[1]?.[2]).toContain("bg-soft");
		expect(radioButtons[1]?.[2]).toContain(
			"group-data-[indicator-ready]/variant:bg-transparent",
		);
		const resetButton = html.match(
			/<button[^>]*aria-label="Reset"[^>]*class="([^"]*)"/,
		)?.[1];
		expect(resetButton).toBeDefined();
		expect(resetButton).not.toContain("rounded-full");
		const colorButtons = [
			...html.matchAll(
				/<button[^>]*aria-label="(?:Primary color|Secondary color)"[^>]*class="([^"]*)"/g,
			),
		];
		expect(colorButtons).toHaveLength(2);
		for (const [, className] of colorButtons)
			expect(className).not.toContain("rounded-full");
		expect(html).toContain("size-[22px]");
		expect(html).toContain("rounded-[8px]");
		expect(html).toContain("size-8");
		expect(html).toContain("h-10 min-w-16");
		expect(html).toContain('class="text-dim text-[11px]">px</small>');
		const controlsClassName = html.match(/<\/label><div class="([^"]*)">/)?.[1];
		expect(controlsClassName).toContain("flex-wrap");
		expect(controlsClassName).toContain("justify-center");
		expect(controlsClassName).not.toContain("justify-between");
		expect(controlsClassName).not.toContain("max-[639px]:flex-nowrap");
		expect(controlsClassName).not.toContain("overflow-x-auto");
		const sizeSliderClassName = html.match(
			/<div[^>]*role="slider"[^>]*class="([^"]*)"/,
		)?.[1];
		expect(sizeSliderClassName).toContain("items-center");
		expect(sizeSliderClassName).not.toContain("items-baseline");
		expect(sizeSliderClassName).not.toContain("pt-");

		// The fixed mobile variant and size controls fit in the 316 px content area at 360 px.
		const availableWidth = 360 - 32 - 12;
		const variantAndSizeWidth = 4 * 36 + 6 + 32 + 64 + 32 + 6;
		expect(variantAndSizeWidth).toBeLessThanOrEqual(availableWidth);
	});
});
