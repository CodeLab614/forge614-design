import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readPublishedItems } from "./published";

const temporaryDirs: string[] = [];

async function makeTempDir(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "forge614-published-"));
	temporaryDirs.push(dir);
	return dir;
}

async function writeManifest(
	registryRoot: string,
	version: string,
	registryContent: string,
): Promise<void> {
	const hash = createHash("sha256").update(registryContent).digest("hex");
	await mkdir(join(registryRoot, "store"), { recursive: true });
	await mkdir(join(registryRoot, "versions"), { recursive: true });
	await writeFile(join(registryRoot, "store", `${hash}.json`), registryContent);
	await writeFile(
		join(registryRoot, "versions", `${version}.json`),
		JSON.stringify({ version, files: { "registry.json": hash } }),
	);
}

afterEach(async () => {
	await Promise.all(
		temporaryDirs
			.splice(0)
			.map((dir) => rm(dir, { recursive: true, force: true })),
	);
});

describe("readPublishedItems", () => {
	it("reads item names from the latest published registry", async () => {
		const registryRoot = await makeTempDir();
		for (const [version, items] of [
			["0.1.0", ["icon/users-fill"]],
			["0.2.0", ["icon/users-fill", "icon/home-fill"]],
		] as const) {
			await writeManifest(
				registryRoot,
				version,
				JSON.stringify({ items: items.map((name) => ({ name })) }),
			);
		}

		expect(await readPublishedItems(registryRoot)).toEqual({
			version: "0.2.0",
			items: ["icon/users-fill", "icon/home-fill"],
		});
	});

	it("returns an empty result when the registry root is missing", async () => {
		expect(
			await readPublishedItems(join(await makeTempDir(), "missing")),
		).toEqual({
			version: null,
			items: [],
		});
	});

	it("returns no published items and logs the corrupt registry file", async () => {
		const registryRoot = await makeTempDir();
		await writeManifest(registryRoot, "0.2.0", "{ invalid json");
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});

		try {
			expect(await readPublishedItems(registryRoot)).toEqual({
				version: "0.2.0",
				items: [],
			});
			expect(consoleError).toHaveBeenCalledWith(
				expect.stringContaining("versions/0.2.0.json"),
				expect.anything(),
			);
		} finally {
			consoleError.mockRestore();
		}
	});
});
