import { describe, expect, it } from "vitest";

describe("/ page", () => {
	it("places the shared header before the home shell", async () => {
		const { readFile } = await import("node:fs/promises");
		const source = await readFile(
			new URL("./page.tsx", import.meta.url),
			"utf8",
		);
		const headerIndex = source.indexOf("<SiteHeader />");
		const shellOpenIndex = source.indexOf("<HomeShell>");
		const shellCloseIndex = source.indexOf("</HomeShell>");

		expect(headerIndex).toBeGreaterThanOrEqual(0);
		expect(shellOpenIndex).toBeGreaterThan(headerIndex);
		expect(shellCloseIndex).toBeGreaterThan(shellOpenIndex);
	});
});
