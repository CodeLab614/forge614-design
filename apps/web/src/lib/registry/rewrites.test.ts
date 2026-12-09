import { compile, match } from "next/dist/compiled/path-to-regexp";
import { describe, expect, it } from "vitest";
import { registryRewrites } from "./rewrites";

describe("registryRewrites", () => {
	it("does not add a rewrite before the first published version", () => {
		expect(registryRewrites([])).toEqual([]);
	});

	it("rewrites unversioned registry paths to the latest published version", () => {
		const [rewrite] = registryRewrites(["0.1.0", "0.2.0", "notes"]);

		expect(rewrite.destination).toContain("/r/0.2.0/");
		const matchSource = match(rewrite.source);
		const compileDestination = compile(rewrite.destination);
		const paths = [
			"/r/icon/users-fill.json",
			"/r/icon-native/users-duo-tone-outline.json",
			"/r/registry.json",
		];

		for (const path of paths) {
			const result = matchSource(path);
			expect(result).not.toBe(false);
			if (result !== false) {
				expect(compileDestination(result.params)).toBe(
					path.replace("/r/", "/r/0.2.0/"),
				);
			}
		}
		expect(matchSource("/r/0.1.0/icon/users-fill.json")).toBe(false);
		expect(matchSource("/r/10.20.30/x.json")).toBe(false);
	});
});
