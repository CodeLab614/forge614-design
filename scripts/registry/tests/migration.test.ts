import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const repositoryRoot = resolve(import.meta.dirname, "../../../");
const registryRoot = join(repositoryRoot, "apps/web/registry");

describe("published registry migration", () => {
	it.each(["0.1.0", "0.2.0"])(
		"preserves every path and SHA-256 from 6c47701 for %s",
		(version) => {
			const gitPaths = execFileSync(
				"git",
				[
					"ls-tree",
					"-r",
					"--name-only",
					"6c47701",
					"--",
					`apps/web/public/r/${version}`,
				],
				{ cwd: repositoryRoot, encoding: "utf8" },
			)
				.trim()
				.split("\n")
				.filter(Boolean)
				.map((path) => path.slice(`apps/web/public/r/${version}/`.length))
				.sort();
			const manifest = JSON.parse(
				readFileSync(join(registryRoot, "versions", `${version}.json`), "utf8"),
			) as { version: string; files: Record<string, string> };
			const manifestPaths = Object.keys(manifest.files).sort();

			expect(manifest.version).toBe(version);
			expect(manifestPaths).toEqual(gitPaths);
			for (const path of gitPaths) {
				const expected = execFileSync(
					"git",
					["show", `6c47701:apps/web/public/r/${version}/${path}`],
					{
						cwd: repositoryRoot,
						encoding: "buffer",
						maxBuffer: 50 * 1024 * 1024,
					},
				);
				const expectedHash = createHash("sha256")
					.update(expected)
					.digest("hex");
				const hash = manifest.files[path];
				const actual = readFileSync(
					join(registryRoot, "store", `${hash}.json`),
				);
				expect(hash).toBe(expectedHash);
				expect(actual).toEqual(expected);
			}
		},
		120_000,
	);
});
