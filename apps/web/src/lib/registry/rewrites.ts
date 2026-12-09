import { latestVersion } from "./versions";

export interface RegistryRewrite {
	source: string;
	destination: string;
}

export function registryRewrites(
	versionDirs: readonly string[],
): RegistryRewrite[] {
	const version = latestVersion(versionDirs);
	if (version === null) return [];

	return [
		{
			source: "/r/:path([^0-9].*)",
			destination: `/r/${version}/:path(.*)`,
		},
	];
}
