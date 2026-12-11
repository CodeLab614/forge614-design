import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const repositoryRoot = resolve(import.meta.dirname, "../../../");
const registryRoot = join(repositoryRoot, "apps/web/registry");

// Frozen SHA-256 of each published manifest. The migration from the full
// copies was verified byte for byte when these manifests were created; a
// published version is immutable, so any change to its manifest is a bug.
const PUBLISHED_MANIFESTS: Record<string, string> = {
	"0.1.0": "9def21aafab8dce72c885f00df48fabef58790080de4f404dc652db107817999",
	"0.2.0": "0df34eb9b0e0393757788fab5c3572aa744163d972844f8b7223fa80f6df3556",
};

const sha256 = (bytes: Buffer) =>
	createHash("sha256").update(bytes).digest("hex");

describe("published registry versions", () => {
	it.each(Object.entries(PUBLISHED_MANIFESTS))(
		"keeps the manifest and every stored file of %s unchanged",
		(version, manifestHash) => {
			const manifestBytes = readFileSync(
				join(registryRoot, "versions", `${version}.json`),
			);
			expect(sha256(manifestBytes)).toBe(manifestHash);

			const manifest = JSON.parse(manifestBytes.toString("utf8")) as {
				version: string;
				files: Record<string, string>;
			};
			expect(manifest.version).toBe(version);
			expect(Object.keys(manifest.files).length).toBeGreaterThan(0);

			for (const hash of Object.values(manifest.files)) {
				const stored = readFileSync(
					join(registryRoot, "store", `${hash}.json`),
				);
				expect(sha256(stored)).toBe(hash);
			}
		},
		120_000,
	);
});
