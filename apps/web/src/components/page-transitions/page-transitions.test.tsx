import { I18nProvider } from "@forge614-design/i18n/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeHero } from "../home/home-hero";
import {
	applyPageTransitionAttributes,
	clearPageTransitionAttributes,
	finishPageTransitionWhenReady,
	getPageTransitionDirection,
	PageTransitionProvider,
	TRANSITION_NAMES,
} from "./index";

function createRoot(): HTMLElement {
	const dataset: Record<string, string | undefined> = {};
	return {
		dataset,
		hasAttribute: (name: string) =>
			dataset[
				name
					.replace(/^data-/, "")
					.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
			] !== undefined,
	} as unknown as HTMLElement;
}

describe("page transition attributes", () => {
	it("classifies root navigation as back and icons navigation as forward", () => {
		expect(getPageTransitionDirection("/")).toBe("back");
		expect(getPageTransitionDirection("/icons")).toBe("forward");
	});

	it.each(["forward", "back"] as const)(
		"sets and clears the document direction for %s navigation",
		(direction) => {
			const root = createRoot();
			applyPageTransitionAttributes(root, direction);
			expect(root.dataset.pageTransitionDirection).toBe(direction);
			clearPageTransitionAttributes(root);
			expect(root.dataset.pageTransitionDirection).toBeUndefined();
		},
	);

	it.each(["resolve", "reject"] as const)(
		"clears the direction when the active transition %s",
		async (outcome) => {
			const root = createRoot();
			applyPageTransitionAttributes(root, "back");
			let resolveFinished: (() => void) | undefined;
			let rejectFinished: ((reason?: unknown) => void) | undefined;
			const transitionFinished = new Promise<void>((resolve, reject) => {
				resolveFinished = resolve;
				rejectFinished = reject;
			});
			finishPageTransitionWhenReady(root, transitionFinished);
			if (outcome === "resolve") resolveFinished?.();
			else rejectFinished?.(new Error("transition cancelled"));
			await Promise.resolve();
			expect(root.dataset.pageTransitionDirection).toBeUndefined();
		},
	);

	it("keeps only the header and dock transition names", () => {
		expect(TRANSITION_NAMES).toEqual({
			header: "forge614-site-header",
			dock: "forge614-icons-dock",
		});
	});

	it("shares one ViewTransition around the header", async () => {
		const { readFile } = await import("node:fs/promises");
		const source = await readFile(
			new URL("./index.tsx", import.meta.url),
			"utf8",
		);
		expect(source).toMatch(
			/<ViewTransition name={TRANSITION_NAMES\.header} share="morph">\s*{header}\s*<\/ViewTransition>/,
		);
	});

	it("uses the same dock name for the home button and dock", () => {
		const html = renderToStaticMarkup(
			<PageTransitionProvider>
				<I18nProvider locale="en">
					<HomeHero />
				</I18nProvider>
			</PageTransitionProvider>,
		);
		expect(
			html.match(
				new RegExp(`data-transition-name="${TRANSITION_NAMES.dock}"`, "g"),
			),
		).toHaveLength(1);
	});
});

describe("page transition styles", () => {
	it("animates root by direction and keeps reduced motion disabled", async () => {
		const { readFile } = await import("node:fs/promises");
		const css = await readFile(
			new URL("./page-transitions.css", import.meta.url),
			"utf8",
		);
		expect(css).toMatch(
			/::view-transition-group\(forge614-site-header\)\s*\{\s*animation:\s*none;/,
		);
		expect(css).toMatch(
			/::view-transition-old\(forge614-site-header\)\s*\{\s*display:\s*none;\s*animation:\s*none;/,
		);
		expect(css).toMatch(
			/::view-transition-new\(forge614-site-header\)\s*\{\s*animation:\s*none;/,
		);
		expect(css).not.toMatch(
			/forge614-site-(?:header-background|logo|docs|themes|icons-link|github|theme-switcher|language-switcher)/,
		);
		expect(css).toContain('html[data-page-transition-direction="forward"]');
		expect(css).toContain('html[data-page-transition-direction="back"]');
		expect(css).toMatch(/prefers-reduced-motion:\s*reduce/);
		expect(css).toMatch(/animation-duration:\s*0s\s*!important/);
		expect(css).toMatch(/animation-delay:\s*0s\s*!important/);
	});
});
