import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	materializeRegistry,
	readRegistryFile,
	readRegistryVersions,
} from "./storage";

const temporaryDirs: string[] = [];

async function makeRoot(): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), "forge614-registry-storage-"));
	temporaryDirs.push(root);
	return root;
}

async function writeStoredFile(
	registryRoot: string,
	version: string,
	path: string,
	content: string,
): Promise<string> {
	const hash = createHash("sha256").update(content).digest("hex");
	await mkdir(join(registryRoot, "store"), { recursive: true });
	await mkdir(join(registryRoot, "versions"), { recursive: true });
	await writeFile(join(registryRoot, "store", `${hash}.json`), content);
	await writeFile(
		join(registryRoot, "versions", `${version}.json`),
		JSON.stringify({ version, files: { [path]: hash } }),
	);
	return hash;
}

afterEach(async () => {
	await Promise.all(
		temporaryDirs
			.splice(0)
			.map((dir) => rm(dir, { recursive: true, force: true })),
	);
});

describe("registry content store", () => {
	it("reads version manifests and verifies stored bytes", async () => {
		const root = await makeRoot();
		await writeStoredFile(root, "0.2.0", "registry.json", '{"items":[]}\n');

		expect(await readRegistryVersions(root)).toEqual(["0.2.0"]);
		expect(await readRegistryFile(root, "0.2.0", "registry.json")).toEqual(
			Buffer.from('{"items":[]}\n'),
		);
	});

	it("materializes exact bytes and removes stale public output", async () => {
		const root = await makeRoot();
		const registryRoot = join(root, "registry");
		const publicRDir = join(root, "public", "r");
		const content = '{"items":[]}\n';
		await writeStoredFile(registryRoot, "0.1.0", "registry.json", content);
		await writeStoredFile(registryRoot, "0.2.0", "registry.json", content);
		await mkdir(join(publicRDir, "stale"), { recursive: true });
		await writeFile(join(publicRDir, "stale", "old.json"), "old");

		await materializeRegistry(registryRoot, publicRDir);
		const output = join(publicRDir, "0.2.0", "registry.json");
		expect(await readFile(output, "utf8")).toBe(content);
		expect(
			JSON.parse(
				await readFile(join(publicRDir, "0.2.0", "version.json"), "utf8"),
			),
		).toEqual({ version: "0.2.0" });
		expect(
			JSON.parse(
				await readFile(join(publicRDir, "0.1.0", "version.json"), "utf8"),
			),
		).toEqual({ version: "0.1.0" });
		expect(
			await readRegistryFile(registryRoot, "0.2.0", "registry.json"),
		).toEqual(Buffer.from(content));
		expect(await materializeRegistry(registryRoot, publicRDir)).toBeUndefined();
	});

	it("fails when a manifest hash is missing or stored content is altered", async () => {
		const root = await makeRoot();
		const registryRoot = join(root, "registry");
		const missingHash = "0".repeat(64);
		await mkdir(join(registryRoot, "versions"), { recursive: true });
		await writeFile(
			join(registryRoot, "versions", "0.1.0.json"),
			JSON.stringify({
				version: "0.1.0",
				files: { "registry.json": missingHash },
			}),
		);
		await expect(
			readRegistryFile(registryRoot, "0.1.0", "registry.json"),
		).rejects.toThrow(missingHash);

		const hash = await writeStoredFile(
			registryRoot,
			"0.2.0",
			"registry.json",
			"correct",
		);
		await writeFile(join(registryRoot, "store", `${hash}.json`), "altered");
		await expect(
			readRegistryFile(registryRoot, "0.2.0", "registry.json"),
		).rejects.toThrow(hash);
	});
});
