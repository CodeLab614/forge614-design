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

afterEach(async () => {
	await Promise.all(
		temporaryDirs
			.splice(0)
			.map((dir) => rm(dir, { recursive: true, force: true })),
	);
});

describe("readPublishedItems", () => {
	it("reads item names from the latest published registry", async () => {
		const publicRDir = await makeTempDir();
		for (const [version, items] of [
			["0.1.0", ["icon/users-fill"]],
			["0.2.0", ["icon/users-fill", "icon/home-fill"]],
		] as const) {
			const versionDir = join(publicRDir, version);
			await mkdir(versionDir);
			await writeFile(
				join(versionDir, "registry.json"),
				JSON.stringify({ items: items.map((name) => ({ name })) }),
			);
		}

		expect(await readPublishedItems(publicRDir)).toEqual({
			version: "0.2.0",
			items: ["icon/users-fill", "icon/home-fill"],
		});
	});

	it("returns an empty result when the public registry directory is missing", async () => {
		expect(
			await readPublishedItems(join(await makeTempDir(), "missing")),
		).toEqual({
			version: null,
			items: [],
		});
	});

	it("returns no published items and logs the corrupt registry file", async () => {
		const publicRDir = await makeTempDir();
		const versionDir = join(publicRDir, "0.2.0");
		await mkdir(versionDir);
		await writeFile(join(versionDir, "registry.json"), "{ invalid json");
		const consoleError = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});

		try {
			expect(await readPublishedItems(publicRDir)).toEqual({
				version: "0.2.0",
				items: [],
			});
			expect(consoleError).toHaveBeenCalledWith(
				expect.stringContaining("registry.json"),
				expect.anything(),
			);
		} finally {
			consoleError.mockRestore();
		}
	});
});
