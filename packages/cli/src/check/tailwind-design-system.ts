import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { __unstable__loadDesignSystem } from "tailwindcss";

export type ThemeDesignSystem = {
	parseCandidate(candidate: string): readonly unknown[];
	candidatesToCss(candidates: string[]): (string | null)[];
	utilities: { has(name: string, kind: "static" | "functional"): boolean };
};

const require = createRequire(import.meta.url);
const tailwindCssPath = require.resolve("tailwindcss/index.css");
const tailwindBase = dirname(tailwindCssPath);

export async function createThemeDesignSystem(
	tokensPath: string,
	projectUtilities: string[] = [],
): Promise<ThemeDesignSystem> {
	const tokens = await readFile(tokensPath, "utf8");
	const css = `@import "tailwindcss";\n${tokens}\n${projectUtilities.join("\n")}`;
	return (await __unstable__loadDesignSystem(css, {
		base: tailwindBase,
		loadStylesheet: async (id, base) => {
			const path =
				id === "tailwindcss"
					? tailwindCssPath
					: resolve(base || tailwindBase, id);
			return {
				path,
				base: dirname(path),
				content: await readFile(path, "utf8"),
			};
		},
	})) as ThemeDesignSystem;
}
