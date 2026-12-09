import { execFileSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { IconCatalogEntry } from "../../../packages/icons/src/catalog";
import { ICON_CATALOG } from "../../../packages/icons/src/generated/catalog";
import { buildRegistry, writeStaging } from "../items";

const repositoryRoot = resolve(import.meta.dirname, "../../../");

describe("shadcn installation", () => {
	it("preserves icon attribution, the core MIT notice, and the core license", async () => {
		const root = mkdtempSync(join(tmpdir(), "forge614-shadcn-install-"));
		try {
			const stagingDir = join(root, "source");
			const outputDir = join(root, "built");
			const built = await buildRegistry({
				catalog: ICON_CATALOG as readonly IconCatalogEntry[],
				iconsSrcDir: join(repositoryRoot, "packages/icons/src"),
			});
			const registryJsonPath = await writeStaging(stagingDir, built);
			execFileSync(
				join(repositoryRoot, "node_modules/.bin/shadcn"),
				["build", registryJsonPath, "--output", outputDir, "--cwd", stagingDir],
				{ cwd: repositoryRoot, stdio: "pipe", timeout: 60_000 },
			);

			for (const name of [
				"icon-core",
				"icon-base",
				"icon/users-fill",
				"icon/check-circle-fill",
			]) {
				const itemPath = join(outputDir, `${name}.json`);
				const item = JSON.parse(readFileSync(itemPath, "utf8")) as {
					registryDependencies?: string[];
				};
				delete item.registryDependencies;
				writeFileSync(itemPath, JSON.stringify(item));
			}

			const projectDir = join(root, "project");
			mkdirSync(join(projectDir, "app"), { recursive: true });
			writeFileSync(
				join(projectDir, "package.json"),
				JSON.stringify({ name: "install-test", private: true }),
			);
			writeFileSync(
				join(projectDir, "tsconfig.json"),
				JSON.stringify({ compilerOptions: { paths: { "@/*": ["./*"] } } }),
			);
			writeFileSync(
				join(projectDir, "app/globals.css"),
				'@import "tailwindcss";\n',
			);
			writeFileSync(
				join(projectDir, "components.json"),
				JSON.stringify({
					$schema: "https://ui.shadcn.com/schema.json",
					style: "new-york",
					rsc: true,
					tsx: true,
					tailwind: {
						config: "",
						css: "app/globals.css",
						baseColor: "neutral",
						cssVariables: true,
					},
					aliases: { components: "@/components", utils: "@/lib/utils" },
				}),
			);

			for (const name of [
				"icon-core",
				"icon-base",
				"icon/users-fill",
				"icon/check-circle-fill",
			]) {
				execFileSync(
					join(repositoryRoot, "node_modules/.bin/shadcn"),
					[
						"add",
						"--yes",
						join(outputDir, `${name}.json`),
						"--cwd",
						projectDir,
					],
					{ cwd: projectDir, stdio: "pipe", timeout: 60_000 },
				);
			}

			const installedIcon = readFileSync(
				join(projectDir, "components/icons/users-fill.ts"),
				"utf8",
			);
			const installedContract = readFileSync(
				join(projectDir, "components/icons/core/contract.ts"),
				"utf8",
			);
			const installedLicense = readFileSync(
				join(projectDir, "components/icons/core/LICENSE"),
				"utf8",
			);
			const installedSolarIcon = readFileSync(
				join(projectDir, "components/icons/check-circle-fill.ts"),
				"utf8",
			);
			const solarEntry = ICON_CATALOG.find(
				(entry) => entry.slug === "check-circle",
			);
			expect(solarEntry).toBeDefined();
			if (!solarEntry) return;
			const solarAttribution = `// CheckCircle — adaptado de ${solarEntry.attribution.source} (${solarEntry.attribution.author}) · ${solarEntry.attribution.license} · ${solarEntry.attribution.url}`;
			const solarRegistryItem = JSON.parse(
				readFileSync(join(outputDir, "icon/check-circle-fill.json"), "utf8"),
			) as { description: string };
			expect(installedIcon).toContain("Iconsax «Profile2User»");
			expect(installedIcon).toContain('from "./core/web/factory"');
			expect(installedSolarIcon).toContain(solarAttribution);
			expect(solarRegistryItem.description).toContain(
				`License: ${solarEntry.attribution.license}.`,
			);
			expect(solarRegistryItem.description).toContain(
				solarEntry.attribution.url,
			);
			expect(installedContract).toContain(
				"Copyright (c) 2026 CodeLab614 · MIT · https://github.com/CodeLab614/forge614-design",
			);
			expect(installedLicense).toContain("MIT License");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	}, 180_000);
});
