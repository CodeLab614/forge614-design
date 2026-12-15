import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { registryRewrites } from "../../../../apps/web/src/lib/registry/rewrites";
import { materializeRegistry } from "../../../../apps/web/src/lib/registry/storage";
import { createRegistryClient } from "./client";

const temporaryDirs: string[] = [];
let materializedRoot = "";

function rewriteByWebRules(path: string): string {
	const versions = readdirSync(materializedRoot, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name);
	for (const rewrite of registryRewrites(versions)) {
		const placeholder = /:path\(([^)]+)\)/.exec(rewrite.source);
		if (!placeholder || placeholder.index === undefined) continue;
		const before = rewrite.source.slice(0, placeholder.index);
		const after = rewrite.source.slice(
			placeholder.index + placeholder[0].length,
		);
		const escapeRegex = (value: string) =>
			value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const match = new RegExp(
			`^${escapeRegex(before)}(${placeholder[1]})${escapeRegex(after)}$`,
		).exec(path);
		if (match?.[1])
			return rewrite.destination.replace(/:path\([^)]*\)/, match[1]);
	}
	return path;
}

const server = createServer(async (request, response) => {
	if (request.url === "/offline/version.json") {
		response.statusCode = 503;
		response.end("offline");
		return;
	}
	if (request.url === "/r/invalid-version/version.json") {
		response.end("{");
		return;
	}
	const requestPath = request.url ?? "";
	const rewrittenPath = rewriteByWebRules(requestPath);
	if (rewrittenPath.endsWith("/failure.json")) {
		response.statusCode = 503;
		response.end("unavailable");
		return;
	}
	if (rewrittenPath.endsWith("/broken.json")) {
		response.end("{");
		return;
	}
	try {
		const contents = await readFile(
			join(materializedRoot, rewrittenPath.replace(/^\/r\//, "")),
		);
		response.setHeader("content-type", "application/json");
		response.end(contents);
	} catch {
		response.statusCode = 404;
		response.end("not found");
	}
});

let registryUrl = "";
const serverReady = new Promise<void>((resolve) => {
	server.listen(0, "127.0.0.1", () => {
		const address = server.address();
		if (address && typeof address !== "string")
			registryUrl = `http://127.0.0.1:${address.port}/r`;
		resolve();
	});
});

const materializationReady = (async () => {
	const root = await mkdtemp(
		join(tmpdir(), "forge614-registry-client-server-"),
	);
	temporaryDirs.push(root);
	const store = join(root, "registry");
	materializedRoot = join(root, "public/r");
	const entries = {
		"icon/history-fill.json": {
			name: "icon/history-fill",
			type: "registry:component",
			files: [],
		},
		"icon/clock-fill.json": {
			name: "icon/clock-fill",
			type: "registry:component",
			files: [],
		},
	};
	await mkdir(join(store, "store"), { recursive: true });
	await mkdir(join(store, "versions"), { recursive: true });
	for (const version of ["0.1.0", "0.2.0"]) {
		const files: Record<string, string> = {};
		for (const [path, item] of Object.entries(entries)) {
			const content = Buffer.from(JSON.stringify(item));
			const hash = createHash("sha256").update(content).digest("hex");
			files[path] = hash;
			await writeFile(join(store, "store", `${hash}.json`), content);
		}
		await writeFile(
			join(store, "versions", `${version}.json`),
			JSON.stringify({ version, files }),
		);
	}
	await materializeRegistry(store, materializedRoot);
})();

afterAll(async () => {
	await new Promise<void>((resolve, reject) =>
		server.close((error) => (error ? reject(error) : resolve())),
	);
	await Promise.all(
		temporaryDirs.map((directory) =>
			rm(directory, { recursive: true, force: true }),
		),
	);
});

describe("registry client", () => {
	it("loads and validates registry elements over HTTP", async () => {
		await Promise.all([serverReady, materializationReady]);
		const client = createRegistryClient(registryUrl);
		expect((await client.getItem("icon/history-fill")).name).toBe(
			"icon/history-fill",
		);
		expect(await client.registryVersion()).toBe("0.2.0");
	});

	it("reports missing elements and invalid JSON clearly", async () => {
		await serverReady;
		const client = createRegistryClient(registryUrl);
		await expect(client.getItem("icon/missing")).rejects.toThrow(/not found/i);
		await expect(client.getItem("broken")).rejects.toThrow(/invalid json/i);
		await expect(client.getItem("failure")).rejects.toThrow(
			/registry is unreachable/i,
		);
	});

	it("reports an unreachable registry clearly", async () => {
		await serverReady;
		const client = createRegistryClient(registryUrl.replace("/r", "/offline"));
		await expect(client.registryVersion()).rejects.toThrow(
			/registry is unreachable/i,
		);
	});

	it("requires a version.json announcement when the registry is unpinned", async () => {
		await serverReady;
		const client = createRegistryClient(`${registryUrl}/missing`);
		await expect(client.registryVersion()).rejects.toThrow(
			/does not announce its version.*--registry.*\/r\/<version>/i,
		);
	});

	it("reads the announced version from a local materialized registry", async () => {
		const root = await mkdtemp(join(tmpdir(), "forge614-registry-client-"));
		temporaryDirs.push(root);
		await writeFile(
			join(root, "version.json"),
			JSON.stringify({ version: "0.2.0" }),
		);
		const iconDir = join(root, "0.2.0", "icon");
		await mkdir(iconDir, { recursive: true });
		await writeFile(
			join(iconDir, "history-fill.json"),
			JSON.stringify({
				name: "icon/history-fill",
				type: "registry:component",
				files: [],
			}),
		);

		const client = createRegistryClient(root);
		expect(await client.registryVersion()).toBe("0.2.0");
		expect((await client.getItem("icon/history-fill")).name).toBe(
			"icon/history-fill",
		);
	});

	it("reports invalid local version.json once", async () => {
		const root = await mkdtemp(join(tmpdir(), "forge614-invalid-version-"));
		temporaryDirs.push(root);
		await writeFile(join(root, "version.json"), "{");
		await expect(createRegistryClient(root).registryVersion()).rejects.toThrow(
			/^Invalid version\.json at /,
		);
	});

	it("reports invalid HTTP version.json once", async () => {
		await serverReady;
		await expect(
			createRegistryClient(`${registryUrl}/invalid-version`).registryVersion(),
		).rejects.toThrow(/^Invalid version\.json at .*Expected property name/);
	});

	it("applies a bounded fetch signal and names the timed out URL", async () => {
		const timeoutSpy = vi
			.spyOn(AbortSignal, "timeout")
			.mockReturnValue(AbortSignal.abort(new Error("timed out")));
		const fetchMock = vi.fn(
			async (_input: string | URL | Request, _init?: RequestInit) => {
				throw new Error("timed out");
			},
		);
		vi.stubGlobal("fetch", fetchMock);
		try {
			const source = "http://127.0.0.1:3333/r";
			await expect(
				createRegistryClient(source).registryVersion(),
			).rejects.toThrow(`${source}/version.json`);
			const pinned = createRegistryClient(`${source}/0.2.0`);
			await expect(pinned.getItem("icon/history-fill")).rejects.toThrow(
				`${source}/0.2.0/icon/history-fill.json`,
			);
			expect(timeoutSpy).toHaveBeenCalledTimes(2);
			expect(timeoutSpy).toHaveBeenCalledWith(10_000);
			expect(fetchMock).toHaveBeenCalledTimes(2);
			for (const [, init] of fetchMock.mock.calls)
				expect(init?.signal).toBeInstanceOf(AbortSignal);
		} finally {
			vi.unstubAllGlobals();
			timeoutSpy.mockRestore();
		}
	});

	it("suggests a version directory for a materialized public/r folder", async () => {
		const root = await mkdtemp(join(tmpdir(), "forge614-public-r-"));
		temporaryDirs.push(root);
		await mkdir(join(root, "0.1.0"), { recursive: true });
		await writeFile(join(root, "0.1.0/version.json"), '{"version":"0.1.0"}');
		await expect(createRegistryClient(root).registryVersion()).rejects.toThrow(
			/--registry.*\/r\/<version>/i,
		);
	});
});
