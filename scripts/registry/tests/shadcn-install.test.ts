import { execFileSync } from "node:child_process";
import {
	cpSync,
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
import { type GeneratedIcon, generateArtifacts } from "../../icons/generate";
import { parseIconSource } from "../../icons/normalize";
import { buildRegistry, writeStaging } from "../items";

const repositoryRoot = resolve(import.meta.dirname, "../../../");

describe("shadcn installation", () => {
	it("preserves icon attribution, the core MIT notice, and the core license", async () => {
		const root = mkdtempSync(join(tmpdir(), "forge614-shadcn-install-"));
		try {
			const stagingDir = join(root, "source");
			const outputDir = join(root, "built");
			const iconsSrcDir = join(root, "icons-src");
			cpSync(join(repositoryRoot, "packages/icons/src"), iconsSrcDir, {
				recursive: true,
			});
			const gradientColor = parseIconSource(
				'<svg viewBox="0 0 24 24"><defs><linearGradient id="brand" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff0000"/><stop offset="1" stop-color="#0000ff"/></linearGradient></defs><path fill="url(#brand)" d="M1 1h22v22H1z"/></svg>',
				"Color",
			);
			expect(gradientColor.kind).toBe("ok");
			if (gradientColor.kind !== "ok") return;
			const gradientAttribution = {
				source: "Gradient fixture",
				author: "Forge",
				license: "CC0-1.0" as const,
				url: "https://example.com/gradient",
			};
			const gradientIcon: GeneratedIcon = {
				name: "GradientBrand",
				slug: "gradient-brand",
				variant: "Color",
				icon: gradientColor.icon,
				attribution: gradientAttribution,
				category: "brands",
			};
			for (const artifact of generateArtifacts([gradientIcon])) {
				if (!artifact.path.includes("gradient-brand-color.ts")) continue;
				const outputPath = join(
					iconsSrcDir,
					artifact.path.replace("packages/icons/src/", ""),
				);
				mkdirSync(join(outputPath, ".."), { recursive: true });
				writeFileSync(outputPath, artifact.content);
			}
			const gradientCatalogEntry: IconCatalogEntry = {
				slug: "gradient-brand",
				name: "GradientBrand",
				variants: ["Color"],
				category: "brands",
				attribution: gradientAttribution,
			};
			const built = await buildRegistry({
				catalog: [
					...ICON_CATALOG,
					gradientCatalogEntry,
				] as readonly IconCatalogEntry[],
				iconsSrcDir,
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
				"icon/gradient-brand-color",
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
				"icon/gradient-brand-color",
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
			const installedGradientIcon = readFileSync(
				join(projectDir, "components/icons/gradient-brand-color.ts"),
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
			expect(installedGradientIcon).toContain('"type": "linear"');
			expect(installedGradientIcon).toContain('"gradient": "brand"');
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
