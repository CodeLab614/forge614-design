import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

const tokenValues = {
	"--ink": ["#0d0d0e", "#ececec"],
	"--surface": ["#131316", "#f6f6f6"],
	"--panel": ["#18191c", "#f6f6f6"],
	"--raised": ["#1d1e22", "#ffffff"],
	"--soft": ["#26272c", "#e6e6e9"],
	"--fg": ["#f2f2f3", "#232325"],
	"--quiet": ["#8b8c92", "#6b6b71"],
	"--dim": ["#5b5c62", "#9a9aa0"],
	"--indigo": ["hsl(246 70% 74%)", "hsl(243 75.4% 58.6%)"],
	"--glow": ["hsla(246, 70%, 74%, 0.16)", "hsla(243, 75%, 59%, 0.1)"],
	"--on-fg": ["#0d0d0e", "#ffffff"],
	"--dot": ["rgba(255, 255, 255, 0.05)", "rgba(0, 0, 0, 0.07)"],
};

function declarationBlock(selector: string) {
	const match = css.match(new RegExp(`${selector}\\s*\\{([\\s\\S]*?)\\}`));
	expect(match, `Expected a ${selector} declaration block`).toBeTruthy();
	return match?.[1] ?? "";
}

describe("web visual tokens", () => {
	const dark = declarationBlock("\\.dark");
	const light = declarationBlock(":root");

	it.each(Object.entries(tokenValues))(
		"defines %s with the specified dark and light values",
		(token, values) => {
			expect(dark).toContain(`${token}: ${values[0]};`);
			expect(light).toContain(`${token}: ${values[1]};`);
		},
	);

	it("defines copy, removes borders, and maps Geist to Tailwind sans", () => {
		expect(dark).toContain(
			"--copy: color-mix(in srgb, var(--quiet), var(--fg) 30%);",
		);
		expect(light).toContain(
			"--copy: color-mix(in srgb, var(--quiet), var(--fg) 30%);",
		);
		expect(dark).toContain("--border: transparent;");
		expect(light).toContain("--border: transparent;");
		expect(css).toContain("--font-sans: var(--font-geist-sans);");
	});

	it("removes Sonner's styled toast shadow outside every CSS layer", () => {
		const rule =
			/\[data-sonner-toaster\] \[data-sonner-toast\]\[data-styled="true"\]\s*\{\s*box-shadow:\s*none;\s*\}/;
		const match = rule.exec(css);

		expect(match).toBeTruthy();
		expect(
			[...css.slice(0, match?.index ?? 0)].reduce(
				(depth, character) =>
					depth + (character === "{" ? 1 : character === "}" ? -1 : 0),
				0,
			),
		).toBe(0);
	});

	it("restores a visible focus outline on Sonner toasts", () => {
		expect(css).toMatch(
			/\[data-sonner-toaster\] \[data-sonner-toast\]:focus-visible\s*\{\s*outline:\s*2px solid var\(--indigo\);\s*outline-offset:\s*2px;\s*\}/,
		);
	});

	it("transitions theme colors only when reduced motion is not requested", () => {
		expect(css).toMatch(
			/@layer base\s*\{[\s\S]*@media \(prefers-reduced-motion: no-preference\)\s*\{\s*body\s*\{[^}]*transition:\s*background-color 0\.25s,\s*color 0\.25s;/,
		);
	});
});
