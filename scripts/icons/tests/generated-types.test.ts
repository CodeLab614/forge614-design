import { execFileSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
	type IconCatalogEntry,
	iconComponentName,
} from "../../../packages/icons/src/catalog.ts";
import { VARIANT_SLUGS } from "../contract.ts";
import {
	VALID_DUOTONE,
	VALID_FILL,
	VALID_OUTLINE,
} from "../probes/fixtures.ts";
import { applyRegistration, planRegistration } from "../register.ts";

const attribution = {
	source: "Solar",
	author: "Forge",
	license: "CC-BY-4.0" as const,
	url: "https://example.com/icon",
};

describe("tipos de los artefactos generados", () => {
	it("compila las cuatro variantes web y nativas desde un registro temporal", () => {
		const repositoryRoot = resolve(import.meta.dirname, "../../../");
		const iconsPackage = join(repositoryRoot, "packages/icons");
		const temporaryPackage = mkdtempSync(join(iconsPackage, ".typecheck-"));
		try {
			const requests = [
				{
					name: "TypecheckProbe",
					variant: "Fill",
					svg: VALID_FILL,
					category: "arrows",
				},
				{
					name: "TypecheckProbe",
					variant: "Outline",
					svg: VALID_OUTLINE,
					category: "arrows",
				},
				{
					name: "TypecheckProbe",
					variant: "DuoTone",
					svg: VALID_DUOTONE,
					category: "arrows",
				},
				{
					name: "TypecheckProbe",
					variant: "DuoToneOutline",
					svg: VALID_DUOTONE,
					category: "arrows",
				},
				{
					name: "ExpandedOutlineProbe",
					variant: "Outline",
					svg: VALID_FILL,
					category: "arrows",
				},
			] as const;
			for (const [index, request] of requests.entries()) {
				const planned = planRegistration(
					{
						...request,
						...request,
						...(index === 0 || index === 4 ? { attribution } : {}),
					},
					temporaryPackage,
				);
				expect(planned.kind).toBe("ok");
				if (planned.kind !== "ok") continue;
				expect(applyRegistration(planned.plan, temporaryPackage).kind).toBe(
					"ok",
				);
			}

			const generatedRoot = join(
				temporaryPackage,
				"packages/icons/src/generated",
			);
			const generatedCatalog = readFileSync(
				join(generatedRoot, "catalog.ts"),
				"utf8",
			);
			const catalogJson = generatedCatalog.match(
				/ICON_CATALOG: readonly IconCatalogEntry\[\] = ([\s\S]*);\n?$/,
			)?.[1];
			expect(catalogJson).toBeDefined();
			const catalog = JSON.parse(catalogJson ?? "[]") as IconCatalogEntry[];
			const generatedWebIndex = readFileSync(
				join(generatedRoot, "web/index.ts"),
				"utf8",
			);
			const generatedNativeIndex = readFileSync(
				join(generatedRoot, "native/index.ts"),
				"utf8",
			);
			for (const entry of catalog) {
				for (const variant of entry.variants) {
					const variantSlug = VARIANT_SLUGS[variant];
					const modulePath = `./${entry.slug}-${variantSlug}`;
					const componentName = iconComponentName(entry, variant);
					for (const [platform, barrel] of [
						["web", generatedWebIndex],
						["native", generatedNativeIndex],
					] as const) {
						const filename = `${entry.slug}-${variantSlug}.ts`;
						expect(existsSync(join(generatedRoot, platform, filename))).toBe(
							true,
						);
						expect(barrel).toContain(`export * from "${modulePath}";`);
						expect(
							readFileSync(join(generatedRoot, platform, filename), "utf8"),
						).toContain(`export const ${componentName} =`);
					}
				}
			}
			const sourceRoot = join(temporaryPackage, "src");
			cpSync(join(iconsPackage, "src"), sourceRoot, { recursive: true });
			cpSync(
				join(generatedRoot, "catalog.ts"),
				join(sourceRoot, "generated/catalog.ts"),
			);
			for (const platform of ["web", "native"] as const) {
				const destination = join(sourceRoot, "generated", platform);
				mkdirSync(destination, { recursive: true });
				cpSync(join(generatedRoot, platform), destination, {
					recursive: true,
				});
			}
			writeFileSync(
				join(temporaryPackage, "tsconfig.json"),
				JSON.stringify(
					{
						extends: "../tsconfig.json",
						include: ["src/**/*.ts", "src/**/*.tsx"],
						exclude: ["node_modules"],
					},
					null,
					2,
				),
			);
			const tsconfig = join(temporaryPackage, "tsconfig.json");
			execFileSync(
				join(repositoryRoot, "node_modules/.bin/tsc"),
				["--noEmit", "-p", tsconfig],
				{ cwd: repositoryRoot, stdio: "pipe" },
			);
		} finally {
			rmSync(temporaryPackage, { recursive: true, force: true });
		}
	});
});
