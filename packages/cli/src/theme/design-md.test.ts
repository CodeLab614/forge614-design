import { describe, expect, it } from "vitest";
import { renderDesignMd } from "./design-md";
import { loadTheme } from "./load";
import { ThemeManifestSchema } from "./manifest";

describe("renderDesignMd", () => {
	it("renderDesignMd front matter lists every color token", async () => {
		const manifest = await loadTheme(
			new URL("../../../themes/lienzo/", import.meta.url).pathname,
		);
		const document = renderDesignMd(manifest);
		expect(document).toMatchSnapshot();
		for (const token of Object.keys(manifest.tokens.color)) {
			expect(document).toContain(`"${token}":`);
		}
	});

	it("quotes every YAML key, including ambiguous token keys", async () => {
		const manifest = await loadTheme(
			new URL("../../../themes/lienzo/", import.meta.url).pathname,
		);
		const ambiguous = ThemeManifestSchema.parse({
			...manifest,
			tokens: {
				...manifest.tokens,
				color: {
					...manifest.tokens.color,
					"on-fg": { light: "#fff", dark: "#000" },
					true: { light: "a", dark: "a" },
					"1": { light: "b", dark: "b" },
				},
			},
		});
		const document = renderDesignMd(ambiguous);
		expect(document).toContain('"on-fg":');
		expect(document).toContain('"true":');
		expect(document).toContain('"1":');
	});
});
