import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { varlockNextConfigPlugin } from "@varlock/nextjs-integration/plugin";
import { registryRewrites } from "./src/lib/registry/rewrites";
import { readRegistryVersions } from "./src/lib/registry/storage";

const withVarlock = varlockNextConfigPlugin();

const appDirectory = dirname(fileURLToPath(import.meta.url));

function publishedVersionDirectories(): string[] {
	return readRegistryVersions(join(appDirectory, "registry"));
}

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	typedRoutes: true,
	reactCompiler: true,
	async rewrites() {
		return registryRewrites(publishedVersionDirectories());
	},
};

export default withVarlock(nextConfig);
