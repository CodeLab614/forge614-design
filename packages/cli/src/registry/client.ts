import { readFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";
import { semverPattern } from "../semver";

const REGISTRY_FETCH_TIMEOUT_MS = 10_000;

const RegistryFileSchema = z.object({
	path: z.string().min(1),
	target: z.string().min(1),
	type: z.enum([
		"registry:component",
		"registry:file",
		"registry:lib",
		"registry:ui",
	]),
	content: z.string(),
});

const RegistryItemSchema = z.object({
	name: z.string().min(1),
	type: z.enum([
		"registry:component",
		"registry:file",
		"registry:lib",
		"registry:style",
		"registry:ui",
	]),
	title: z.string().optional(),
	description: z.string().optional(),
	registryDependencies: z.array(z.string()).optional(),
	dependencies: z.array(z.string()).optional(),
	peerDependencies: z.array(z.string()).optional(),
	extends: z.string().optional(),
	files: z.array(RegistryFileSchema),
});
export type RegistryItemJson = z.infer<typeof RegistryItemSchema>;

const RegistryVersionSchema = z.object({
	version: z.string().regex(semverPattern),
});

type RegistryClient = {
	getItem(name: string): Promise<RegistryItemJson>;
	registryVersion(): Promise<string>;
	registryUrl: string;
};

export function createRegistryClient(source: string): RegistryClient {
	const parsedUrl = isUrl(source) ? new URL(source) : null;
	const httpUrl =
		parsedUrl?.protocol === "http:" || parsedUrl?.protocol === "https:"
			? parsedUrl
			: null;
	const filesystemRoot =
		parsedUrl?.protocol === "file:"
			? resolve(fileURLToPath(parsedUrl))
			: httpUrl
				? null
				: resolve(source);
	const rootUrl = httpUrl
		? source.replace(/\/+$/, "")
		: pathToFileURL(`${filesystemRoot}/`).href;
	const pinnedVersion = httpUrl
		? versionFromPath(httpUrl.pathname)
		: versionFromPath(filesystemRoot as string);
	const versionPromise = httpUrl
		? pinnedVersion
			? Promise.resolve(pinnedVersion)
			: httpRegistryVersion(httpUrl)
		: pinnedVersion
			? Promise.resolve(pinnedVersion)
			: localRegistryVersion(filesystemRoot as string);

	return {
		registryUrl: rootUrl,
		async getItem(name) {
			const normalizedName = name.replace(/^@forge614-design\//, "");
			if (
				!/^[a-z0-9][a-z0-9/-]*$/.test(normalizedName) ||
				normalizedName.includes("..")
			)
				throw new Error(`Invalid registry item name: ${name}.`);
			const version = await versionPromise;
			const itemPath = `${normalizedName}.json`;
			let contents = "";
			if (httpUrl) {
				const base = httpUrl.href.replace(/\/+$/, "");
				const requestUrl = `${base}/${itemPath}`;
				let response: Response;
				try {
					response = await fetch(requestUrl, {
						signal: AbortSignal.timeout(REGISTRY_FETCH_TIMEOUT_MS),
					});
				} catch (error) {
					throw new Error(
						`Registry is unreachable at "${requestUrl}": ${errorMessage(error)}`,
					);
				}
				if (!response.ok) {
					if (response.status === 404)
						throw new Error(`Registry item "${name}" was not found.`);
					if (response.status >= 500)
						throw new Error(
							`Registry is unreachable at "${base}" (HTTP ${response.status}).`,
						);
					throw new Error(
						`Registry request failed (${response.status}) for "${name}".`,
					);
				}
				contents = await response.text();
			} else {
				const itemRoot = pinnedVersion
					? (filesystemRoot as string)
					: join(filesystemRoot as string, version);
				try {
					contents = await readFile(join(itemRoot, itemPath), "utf8");
				} catch (error) {
					if (!isMissing(error)) throw error;
					throw new Error(
						`Registry item "${name}" was not found at ${rootUrl}.`,
					);
				}
			}
			let json: unknown;
			try {
				json = JSON.parse(contents);
			} catch (error) {
				throw new Error(
					`Invalid JSON for registry item "${name}": ${errorMessage(error)}`,
				);
			}
			const item = RegistryItemSchema.safeParse(json);
			if (!item.success)
				throw new Error(
					`Invalid registry item "${name}": ${item.error.message}`,
				);
			if (item.data.name !== normalizedName)
				throw new Error(
					`Registry item "${name}" returned mismatched name "${item.data.name}".`,
				);
			return item.data;
		},
		registryVersion: () => versionPromise,
	};
}

async function localRegistryVersion(root: string): Promise<string> {
	try {
		return parseRegistryVersion(
			await readFile(join(root, "version.json"), "utf8"),
			root,
		);
	} catch (error) {
		if (
			error instanceof Error &&
			(error.message.includes("does not announce") ||
				error.message.startsWith("Invalid version.json"))
		)
			throw error;
		if (isMissing(error)) throw versionNotAnnounced(root);
		throw new Error(
			`The local registry has an invalid version.json at "${root}": ${errorMessage(error)}`,
		);
	}
}

async function httpRegistryVersion(url: URL): Promise<string> {
	const requestUrl = `${url.href.replace(/\/+$/, "")}/version.json`;
	try {
		const response = await fetch(requestUrl, {
			signal: AbortSignal.timeout(REGISTRY_FETCH_TIMEOUT_MS),
		});
		if (response.status === 404) throw versionNotAnnounced(url.href);
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		return parseRegistryVersion(await response.text(), url.href);
	} catch (error) {
		if (error instanceof Error && error.message.includes("does not announce"))
			throw error;
		if (
			error instanceof Error &&
			error.message.includes("Invalid version.json")
		)
			throw error;
		throw new Error(
			`Registry is unreachable at "${requestUrl}": ${errorMessage(error)}`,
		);
	}
}

function parseRegistryVersion(contents: string, source: string): string {
	let value: unknown;
	try {
		value = JSON.parse(contents);
	} catch (error) {
		throw new Error(
			`Invalid version.json at "${source}": ${errorMessage(error)}`,
		);
	}
	const parsed = RegistryVersionSchema.safeParse(value);
	if (!parsed.success)
		throw new Error(
			`Invalid version.json at "${source}": ${parsed.error.message}`,
		);
	return parsed.data.version;
}

function versionNotAnnounced(source: string): Error {
	return new Error(
		`The registry at "${source}" does not announce its version. Pin it with --registry …/r/<version>.`,
	);
}

function versionFromPath(path: string): string | null {
	const candidate = basename(path);
	return semverPattern.test(candidate) ? candidate : null;
}

function isUrl(value: string): boolean {
	return /^(https?|file):\/\//i.test(value);
}

function isMissing(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		error.code === "ENOENT"
	);
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
