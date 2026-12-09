import { describe, expect, it } from "vitest";
import { parseXml } from "../../../../../../../scripts/icons/xml";
import { formatSvg, sheetSvgColors } from "./format-svg";

const svg =
	'<svg aria-hidden="true" aria-label="Users" role="img" focusable="false" viewBox="0 0 24 24"><path fill="currentColor"/><path fill="var(--icon-secondary, color-mix(in srgb, currentColor 38%, transparent))"/></svg>';

describe("formatSvg", () => {
	it("adds dimensions and fallback colors, removing accessibility attributes", () => {
		expect(formatSvg(svg, { size: 28 })).toBe(
			'<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24"><path fill="#000000"/><path fill="#aaaaaa"/></svg>',
		);
	});

	it("uses the chosen colors", () => {
		expect(
			formatSvg(svg, { size: 48, primary: "#123456", secondary: "#abcdef" }),
		).toBe(
			'<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24"><path fill="#123456"/><path fill="#abcdef"/></svg>',
		);
	});

	it("does not apply dock colors when copying a Color brand SVG", () => {
		const colors = sheetSvgColors("Color", "#ff0000", "#00ff00");
		expect(colors).toEqual({ primary: undefined, secondary: undefined });
		expect(
			formatSvg(
				'<svg viewBox="0 0 24 24"><path fill="#4285f4"/><path fill="#34a853"/></svg>',
				{ size: 32, ...colors },
			),
		).toBe(
			'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24"><path fill="#4285f4"/><path fill="#34a853"/></svg>',
		);
	});

	it("removes inline root styles so the SVG does not depend on page tokens", () => {
		expect(
			formatSvg(
				'<svg style="color:var(--icon-primary,var(--fg))" viewBox="0 0 24 24"></svg>',
				{ size: 24 },
			),
		).toBe(
			'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"></svg>',
		);
	});

	it.each([false, true])(
		"copies only clean icon markup while anatomy is %s",
		(anatomyEnabled) => {
			const copiedSvg = formatSvg(
				`<svg data-copyable-icon="" data-base-icon="" data-anatomy-hidden="${anatomyEnabled}" style="opacity:${anatomyEnabled ? 0 : 1}" viewBox="0 0 24 24"><path data-internal="" fill="currentColor"/></svg>`,
				{ size: 96 },
			);

			expect(copiedSvg).toContain('<path fill="#000000"/>');
			expect(copiedSvg).not.toContain("data-");
			expect(copiedSvg).not.toContain("opacity");
		},
	);

	it("preserves width and height attributes on child geometry", () => {
		expect(
			formatSvg(
				'<svg viewBox="0 0 24 24"><rect width="12" height="8"/></svg>',
				{ size: 32 },
			),
		).toBe(
			'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24"><rect width="12" height="8"/></svg>',
		);
	});

	it("preserves defs and coherent gradient references when copying Color", () => {
		const copied = formatSvg(
			'<svg viewBox="0 0 24 24"><defs><linearGradient id=":r0:-g"><stop offset="0" stop-color="#f00"/></linearGradient></defs><path fill="url(#:r0:-g)"/></svg>',
			{ size: 24, ...sheetSvgColors("Color", "#000", "#fff") },
		);
		expect(parseXml(copied).kind).toBe("ok");
		expect(copied).toContain('<defs><linearGradient id=":r0:-g">');
		expect(copied).toContain('fill="url(#:r0:-g)"');
		expect(copied).toContain('stop-color="#f00"');
	});
});
