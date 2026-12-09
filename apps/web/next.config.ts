import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { varlockNextConfigPlugin } from "@varlock/nextjs-integration/plugin";
import { registryRewrites } from "./src/lib/registry/rewrites";

const withVarlock = varlockNextConfigPlugin();

const appDirectory = dirname(fileURLToPath(import.meta.url));

function publishedVersionDirectories(): string[] {
	try {
		return readdirSync(join(appDirectory, "public/r"), {
			withFileTypes: true,
		})
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name);
	} catch (error) {
		if (
			typeof error === "object" &&
			error !== null &&
			"code" in error &&
			error.code === "ENOENT"
		) {
			return [];
		}
		throw error;
	}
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
