import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { latestVersion } from "./versions";

interface RegistryIndex {
	items?: readonly { name?: unknown }[];
}

export interface PublishedItems {
	version: string | null;
	items: readonly string[];
}

export async function readPublishedItems(
	publicRDir: string,
): Promise<PublishedItems> {
	let entries: string[];
	try {
		entries = (await readdir(publicRDir, { withFileTypes: true }))
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name);
	} catch (error) {
		if (
			typeof error === "object" &&
			error !== null &&
			"code" in error &&
			error.code === "ENOENT"
		) {
			return { version: null, items: [] };
		}
		throw error;
	}

	const version = latestVersion(entries);
	if (version === null) return { version: null, items: [] };

	const registryPath = join(publicRDir, version, "registry.json");
	let registry: RegistryIndex;
	try {
		registry = JSON.parse(
			await readFile(registryPath, "utf8"),
		) as RegistryIndex;
	} catch (error) {
		console.error(
			`Failed to read published registry file: ${registryPath}`,
			error,
		);
		return { version, items: [] };
	}
	const items = Array.isArray(registry.items)
		? registry.items.flatMap((item) =>
				typeof item.name === "string" ? [item.name] : [],
			)
		: [];

	return { version, items };
}
