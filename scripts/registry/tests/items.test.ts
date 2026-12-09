import {
	cpSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import type { IconCatalogEntry } from "../../../packages/icons/src/catalog";
import { ICON_CATALOG } from "../../../packages/icons/src/generated/catalog";
import {
	buildRegistry,
	iconItemDescription,
	MIT_NOTICE,
	moveLeadingComments,
	rewriteIconImports,
	VARIANT_SLUGS,
	writeStaging,
} from "../items";

const iconsSrcDir = new URL("../../../packages/icons/src", import.meta.url)
	.pathname;

describe("registry item generation", () => {
	const getItem = async (name: string) => {
		const { registry } = await buildRegistry({
			catalog: ICON_CATALOG as readonly IconCatalogEntry[],
			iconsSrcDir,
		});
		return registry.items.find((item) => item.name === name);
	};

	const getJSDoc = (source: string, name: string, fileName: string) => {
		const sourceFile = ts.createSourceFile(
			fileName,
			source,
			ts.ScriptTarget.Latest,
			true,
			fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
		);
		const declaration = sourceFile.statements.find((statement) => {
			if (
				ts.isTypeAliasDeclaration(statement) ||
				ts.isVariableStatement(statement)
			) {
				return statement.getText(sourceFile).includes(name);
			}
			return false;
		});
		return declaration
			? ts
					.getJSDocCommentsAndTags(declaration)
					.map((doc) => doc.getText(sourceFile))
			: [];
	};

	it("creates the core and both platform items for each catalog variant", async () => {
		const { registry } = await buildRegistry({
			catalog: ICON_CATALOG as readonly IconCatalogEntry[],
			iconsSrcDir,
		});
		const variantCount = ICON_CATALOG.reduce(
			(total, entry) => total + entry.variants.length,
			0,
		);

		expect(registry.items).toHaveLength(3 + 2 * variantCount);
	});

	it("builds registry item names from an explicit catalog slug", async () => {
		const root = mkdtempSync(join(tmpdir(), "forge614-registry-slug-"));
		try {
			const tempIconsSrcDir = join(root, "icons-src");
			cpSync(iconsSrcDir, tempIconsSrcDir, { recursive: true });
			for (const platform of ["web", "native"] as const)
				writeFileSync(
					join(tempIconsSrcDir, "generated", platform, "github-mono.ts"),
					readFileSync(
						join(iconsSrcDir, "generated", platform, "users-fill.ts"),
						"utf8",
					),
				);
			const catalog: readonly IconCatalogEntry[] = [
				{
					slug: "github",
					name: "GitHub",
					category: "brands",
					variants: ["Mono"],
					attribution: {
						source: "Test",
						author: "Test",
						license: "MIT",
						url: "https://example.com",
					},
				},
			];
			const { registry } = await buildRegistry({
				catalog,
				iconsSrcDir: tempIconsSrcDir,
			});
			expect(
				registry.items.some(({ name }) => name === "icon/github-mono"),
			).toBe(true);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rewrites web imports and keeps the attribution in the icon source", async () => {
		const item = await getItem("icon/users-fill");
		const file = item?.files[0];
		const content = file?.content ?? "";

		expect(item?.registryDependencies).toEqual(["@forge614-design/icon-base"]);
		expect(file?.target).toBe("@components/icons/users-fill.ts");
		expect(content).toContain('from "./core/web/factory"');
		expect(content).toContain('from "./core/geometry"');
		expect(content).not.toContain("../../");
		expect(content).toContain("Iconsax");
	});

	it("uses the native factory for native icons", async () => {
		const item = await getItem("icon-native/users-fill");

		expect(item?.registryDependencies).toEqual([
			"@forge614-design/icon-native-base",
		]);
		expect(item?.files[0]?.content).toContain('from "./core/native/factory"');
	});

	it("keeps platform-specific base dependencies", async () => {
		const { registry } = await buildRegistry({
			catalog: ICON_CATALOG as readonly IconCatalogEntry[],
			iconsSrcDir,
		});
		const nativeBase = registry.items.find(
			(item) => item.name === "icon-native-base",
		);
		const webBase = registry.items.find((item) => item.name === "icon-base");

		expect(nativeBase?.dependencies).toEqual(["react-native-svg"]);
		expect(nativeBase?.registryDependencies).toEqual([
			"@forge614-design/icon-core",
		]);
		expect(webBase?.dependencies).toBeUndefined();
	});

	it("keeps declaration JSDoc and moves leading comments without assigning them to later declarations", async () => {
		const { files, registry } = await buildRegistry({
			catalog: ICON_CATALOG as readonly IconCatalogEntry[],
			iconsSrcDir,
		});
		for (const item of registry.items.filter((entry) =>
			["icon-core", "icon-base", "icon-native-base"].includes(entry.name),
		)) {
			for (const file of item.files) {
				if (file.path === "core/LICENSE") continue;
				const content = files.get(file.path) ?? "";
				if (file.path === "core/contract.ts") {
					expect(
						content.indexOf("*/\nexport const ICON_VARIANTS"),
					).toBeGreaterThan(-1);
					expect(content.indexOf(MIT_NOTICE)).toBeGreaterThan(
						content.indexOf("export const ICON_VARIANTS"),
					);
				} else {
					expect(content).toContain(MIT_NOTICE);
					expect(content.startsWith(MIT_NOTICE)).toBe(false);
				}
			}
		}
		expect(files.get("core/contract.ts")).toContain(
			"/*\n * El contrato público",
		);
		expect(files.get("core/geometry.ts")).toContain(
			"/*\n * El modelo de geometría",
		);
		expect(files.get("core/web/factory.tsx")).toContain(
			"/*\n * Las fábricas de componentes",
		);

		const sourceContract = readFileSync(
			join(iconsSrcDir, "contract.ts"),
			"utf8",
		);
		const sourceGeometry = readFileSync(
			join(iconsSrcDir, "geometry.ts"),
			"utf8",
		);
		const sourceFactory = readFileSync(
			join(iconsSrcDir, "web/factory.tsx"),
			"utf8",
		);
		expect(
			getJSDoc(
				files.get("core/contract.ts") ?? "",
				"IconVariant",
				"contract.ts",
			),
		).toEqual(getJSDoc(sourceContract, "IconVariant", "contract.ts"));
		expect(
			getJSDoc(files.get("core/geometry.ts") ?? "", "ColorSlot", "geometry.ts"),
		).toEqual(getJSDoc(sourceGeometry, "ColorSlot", "geometry.ts"));
		expect(
			getJSDoc(
				files.get("core/web/factory.tsx") ?? "",
				"IconComponent",
				"factory.tsx",
			),
		).toEqual(getJSDoc(sourceFactory, "IconComponent", "factory.tsx"));
	});

	it("moves leading comments after the final initial import", () => {
		const source = `/** license */\n// attribution\nimport x from "x";\nimport y from "y";\nexport { x, y };\n`;
		expect(moveLeadingComments(source, "icon.ts")).toBe(
			`import x from "x";\nimport y from "y";\n\n/* license */\n// attribution\n\nexport { x, y };\n`,
		);
	});

	it("keeps a declaration JSDoc attached when the file starts without imports", () => {
		const source =
			"// license\n/** Declaration docs. */\nexport const declared = true;\n";
		const moved = moveLeadingComments(source, "plain.ts");
		expect(
			moved.startsWith(
				"/** Declaration docs. */\nexport const declared = true;",
			),
		).toBe(true);
		expect(moved).toContain("\n\n// license");
	});

	it("leaves files without leading comments unchanged", () => {
		const source = `import x from "x";\nexport { x };\n`;
		expect(moveLeadingComments(source, "plain.ts")).toBe(source);
	});

	it("describes the source, original name, author, license, and attribution URL", () => {
		const users = ICON_CATALOG.find((entry) => entry.slug === "users");
		expect(users).toBeDefined();
		if (!users) return;

		const description = iconItemDescription(users, "Fill");
		expect(description).toContain("Iconsax");
		expect(description).toContain("Profile2User");
		expect(description).toContain("MIT");
		expect(description).toContain(
			"https://github.com/rendinjast/iconsax-react",
		);
	});

	it("rejects unknown relative imports with the source file name", () => {
		expect(() =>
			rewriteIconImports('import { x } from "../../other";', "web", "x.ts"),
		).toThrow("x.ts");
	});

	it("accepts and rewrites the known web imports", () => {
		expect(
			rewriteIconImports(
				'import { x } from "../../web/factory";\nimport type { y } from "../../geometry";',
				"web",
				"x.ts",
			),
		).toBe(
			'import { x } from "./core/web/factory";\nimport type { y } from "./core/geometry";',
		);
	});

	it("does not publish internal indexes or catalog/typecheck files", async () => {
		const { files } = await buildRegistry({
			catalog: ICON_CATALOG as readonly IconCatalogEntry[],
			iconsSrcDir,
		});
		const paths = [...files.keys()].join("\n");

		expect(paths).not.toMatch(/(?:^|\/)index\.ts(?:\n|$)/);
		expect(paths).not.toContain("catalog.ts");
		expect(paths).not.toContain("outline-contract.typecheck.ts");
	});

	it("keeps the registry variant slugs aligned with the icon page", () => {
		const commandsSource = readFileSync(
			resolve(
				import.meta.dirname,
				"../../../apps/web/src/components/icons-page/icon-sheet/helpers/commands.ts",
			),
			"utf8",
		);
		const match = commandsSource.match(
			/const VARIANT_SLUGS[^=]*=\s*\{([\s\S]*?)\};/,
		);
		expect(match).not.toBeNull();
		const commandSlugs = Object.fromEntries(
			[...(match?.[1] ?? "").matchAll(/(\w+):\s*"([^"]+)"/g)].map(
				([, variant, slug]) => [variant, slug],
			),
		);
		expect(commandSlugs).toEqual(VARIANT_SLUGS);
	});

	it("writes the registry and generated files to a staging directory", async () => {
		const built = await buildRegistry({
			catalog: ICON_CATALOG as readonly IconCatalogEntry[],
			iconsSrcDir,
		});
		const tempDir = mkdtempSync(join(tmpdir(), "forge614-registry-staging-"));
		try {
			const registryPath = await writeStaging(tempDir, built);
			expect(registryPath).toBe(join(tempDir, "registry.json"));
			expect(JSON.parse(readFileSync(registryPath, "utf8"))).toEqual(
				built.registry,
			);
			for (const [path, content] of built.files) {
				expect(readFileSync(join(tempDir, path), "utf8")).toBe(content);
			}
		} finally {
			rmSync(tempDir, { recursive: true, force: true });
		}
	});
});
