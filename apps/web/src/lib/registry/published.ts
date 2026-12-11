import { join } from "node:path";
import { readRegistryFile, readRegistryVersions } from "./storage";
import { latestVersion } from "./versions";

interface RegistryIndex {
	items?: readonly { name?: unknown }[];
}

export interface PublishedItems {
	version: string | null;
	items: readonly string[];
}

export async function readPublishedItems(
	registryRoot: string,
): Promise<PublishedItems> {
	const version = latestVersion(readRegistryVersions(registryRoot));
	if (version === null) return { version: null, items: [] };

	let registry: RegistryIndex;
	try {
		registry = JSON.parse(
			(await readRegistryFile(registryRoot, version, "registry.json")).toString(
				"utf8",
			),
		) as RegistryIndex;
	} catch (error) {
		console.error(
			`Failed to read published registry file: ${join(registryRoot, "versions", `${version}.json`)}`,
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
