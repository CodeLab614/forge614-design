import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { IconCatalogEntry } from "../../../packages/icons/src/catalog";
import { ICON_CATALOG } from "../../../packages/icons/src/generated/catalog";
import { type GeneratedIcon, generateArtifacts } from "../../icons/generate";
import { parseIconSource } from "../../icons/normalize";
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
			const tempDir = mkdtempSync(
				join(
					repositoryRoot,
					"packages/icons",
					`.typecheck-registry-${platform}-`,
				),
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

	it("typechecks a brand Color registry item in web and native trees", async () => {
		const tempDir = mkdtempSync(
			join(repositoryRoot, "packages/icons/.typecheck-brand-registry-"),
		);
		try {
			const iconsSrcDir = join(tempDir, "src");
			cpSync(join(repositoryRoot, "packages/icons/src"), iconsSrcDir, {
				recursive: true,
			});
			const attribution = {
				source: "Mono source",
				author: "Forge",
				license: "MIT" as const,
				url: "https://example.com/mono",
			};
			const colorAttribution = {
				source: "Color source",
				author: "Forge",
				license: "CC0-1.0" as const,
				url: "https://example.com/color",
			};
			const mono = parseIconSource(
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#111" d="M1 1h22v22H1z"/></svg>',
				"Mono",
			);
			const color = parseIconSource(
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="brand" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><path fill="url(#brand)" opacity=".5" d="M1 1h22v22H1z"/></svg>',
				"Color",
			);
			expect(mono.kind).toBe("ok");
			expect(color.kind).toBe("ok");
			if (mono.kind !== "ok" || color.kind !== "ok") return;
			const icons: GeneratedIcon[] = [
				{
					name: "BrandProbe",
					slug: "brand-probe",
					variant: "Mono",
					icon: mono.icon,
					attribution,
					category: "brands",
				},
				{
					name: "BrandProbe",
					slug: "brand-probe",
					variant: "Color",
					icon: color.icon,
					attribution: colorAttribution,
					category: "brands",
				},
			];
			for (const artifact of generateArtifacts(icons)) {
				const outputPath = join(
					iconsSrcDir,
					artifact.path.replace("packages/icons/src/", ""),
				);
				mkdirSync(join(outputPath, ".."), { recursive: true });
				writeFileSync(outputPath, artifact.content);
			}
			const catalogEntry: IconCatalogEntry = {
				slug: "brand-probe",
				name: "BrandProbe",
				variants: ["Mono", "Color"],
				category: "brands",
				attribution,
				variantAttributions: { Color: colorAttribution },
			};
			const { registry, files } = await buildRegistry({
				catalog: [catalogEntry],
				iconsSrcDir,
			});
			const colorItem = registry.items.find(
				(item) => item.name === "icon/brand-probe-color",
			);
			expect(colorItem?.description).toContain("Color source");
			expect(colorItem?.registryDependencies).toEqual([
				"@forge614-design/icon-base",
			]);
			for (const platform of ["web", "native"] as const) {
				const installRoot = join(tempDir, `installed-${platform}`);
				const prefix = platform === "web" ? "icon/" : "icon-native/";
				for (const item of registry.items.filter(
					(entry) =>
						[
							"icon-core",
							platform === "web" ? "icon-base" : "icon-native-base",
						].includes(entry.name) || entry.name.startsWith(prefix),
				)) {
					for (const file of item.files) {
						const target = file.target.replace(/^@components\//, "components/");
						const outputPath = join(installRoot, target);
						mkdirSync(join(outputPath, ".."), { recursive: true });
						writeFileSync(outputPath, files.get(file.path) ?? file.content);
					}
				}
				writeFileSync(
					join(installRoot, "tsconfig.json"),
					JSON.stringify({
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
					}),
				);
				execFileSync(
					join(repositoryRoot, "node_modules/.bin/tsc"),
					["--noEmit", "-p", join(installRoot, "tsconfig.json")],
					{ cwd: repositoryRoot, stdio: "pipe" },
				);
			}
		} finally {
			rmSync(tempDir, { recursive: true, force: true });
		}
	});
});
