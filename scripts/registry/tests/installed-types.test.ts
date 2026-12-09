import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { IconCatalogEntry } from "../../../packages/icons/src/catalog";
import { ICON_CATALOG } from "../../../packages/icons/src/generated/catalog";
import { buildRegistry } from "../items";

const repositoryRoot = resolve(import.meta.dirname, "../../../");
const iconsSrcDir = join(repositoryRoot, "packages/icons/src");

describe("installed registry item types", () => {
	it("typechecks web and native install trees", async () => {
		const { registry, files } = await buildRegistry({
			catalog: ICON_CATALOG as readonly IconCatalogEntry[],
			iconsSrcDir,
		});

		for (const platform of ["web", "native"] as const) {
			const tempDir = join(
				repositoryRoot,
				"packages/icons",
				`.typecheck-registry-${platform}`,
			);
			try {
				const selectedItems = registry.items.filter((item) =>
					platform === "web"
						? ["icon-core", "icon-base"].includes(item.name) ||
							item.name.startsWith("icon/")
						: ["icon-core", "icon-native-base"].includes(item.name) ||
							item.name.startsWith("icon-native/"),
				);
				for (const item of selectedItems) {
					for (const file of item.files) {
						const target = file.target?.replace(
							/^@components\//,
							"components/",
						);
						expect(target).toBeDefined();
						const outputPath = join(tempDir, target ?? file.path);
						mkdirSync(join(outputPath, ".."), { recursive: true });
						writeFileSync(
							outputPath,
							files.get(file.path) ?? file.content ?? "",
						);
					}
				}
				writeFileSync(
					join(tempDir, "tsconfig.json"),
					JSON.stringify(
						{
							compilerOptions: {
								strict: true,
								noEmit: true,
								jsx: "react-jsx",
								module: "Preserve",
								moduleResolution: "Bundler",
								target: "ES2022",
								skipLibCheck: true,
							},
							include: ["components/**/*.ts", "components/**/*.tsx"],
						},
						null,
						2,
					),
				);
				execFileSync(
					join(repositoryRoot, "node_modules/.bin/tsc"),
					["--noEmit", "-p", join(tempDir, "tsconfig.json")],
					{ cwd: repositoryRoot, stdio: "pipe" },
				);
			} finally {
				rmSync(tempDir, { recursive: true, force: true });
			}
		}
	});
});
