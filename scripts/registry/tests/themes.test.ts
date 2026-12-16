import { createHash } from "node:crypto";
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
import { loadTheme } from "../../../packages/cli/src/theme/load";
import { ICON_CATALOG } from "../../../packages/icons/src/generated/catalog";
import { buildRegistry, MIT_NOTICE, moveLeadingComments } from "../items";
import { buildThemeItems, renderThemeCn, withMitNotice } from "../themes";
import { validateRegistry } from "../validate";

const repositoryRoot = resolve(import.meta.dirname, "../../../");
const iconsSrcDir = join(repositoryRoot, "packages/icons/src");
const themesDir = join(repositoryRoot, "packages/themes");

describe("registry theme items", () => {
	it("builds theme/lienzo with a dependency on every component", async () => {
		const built = await buildRegistry({
			catalog: ICON_CATALOG,
			iconsSrcDir,
			themesDir,
		});
		const root = built.registry.items.find(
			(item) => item.name === "theme/lienzo",
		);
		const components = built.registry.items
			.filter((item) => item.name.startsWith("component/lienzo/"))
			.map((item) => `@forge614-design/${item.name}`);

		expect(root?.type).toBe("registry:style");
		expect(root?.registryDependencies).toContain(
			"@forge614-design/theme/lienzo/manifest",
		);
		for (const component of components)
			expect(root?.registryDependencies).toContain(component);
	});

	it("manifest item targets ~/.agents/forge614-design/", async () => {
		const built = await buildRegistry({
			catalog: ICON_CATALOG,
			iconsSrcDir,
			themesDir,
		});
		const manifest = built.registry.items.find(
			(item) => item.name === "theme/lienzo/manifest",
		);

		expect(manifest?.type).toBe("registry:file");
		expect(manifest?.files.map((file) => file.path)).toContain(
			"themes/lienzo/manifest/catalog.json",
		);
		expect(manifest?.files.map((file) => file.target)).toEqual(
			expect.arrayContaining([
				"~/.agents/forge614-design/theme.json",
				"~/.agents/forge614-design/DESIGN.md",
				"~/.agents/forge614-design/rules.md",
				"~/.agents/forge614-design/catalog.json",
				"@/styles/lienzo/tokens.css",
			]),
		);
		const catalog = manifest?.files.find((file) =>
			file.path.endsWith("catalog.json"),
		);
		const components = JSON.parse(catalog?.content ?? "[]") as {
			slug: string;
			name: string;
			intent: string;
			replaces: string[];
			props: Record<string, unknown>;
			variants?: Record<string, string[]>;
			example: string;
		}[];
		const sourceManifest = await loadTheme(join(themesDir, "lienzo"));
		expect(components).toHaveLength(sourceManifest.components.length);
		expect(components.map(({ slug }) => slug)).toEqual(
			sourceManifest.components.map(({ slug }) => slug),
		);
		expect(components[0]).toMatchObject({
			slug: expect.any(String),
			name: expect.any(String),
			intent: expect.any(String),
			replaces: expect.any(Array),
			props: expect.any(Object),
			example: expect.any(String),
		});
		expect(
			manifest?.files.find((file) => file.path.endsWith("rules.md"))?.content,
		).toBe(
			'Before changing the interface, read `.agents/forge614-design/DESIGN.md` and `.agents/forge614-design/catalog.json`. Use a matching catalog component and verify the code with `forge614-design check`. If no component covers the request, tell the user and ask before using a substitute, including native controls such as `type="date"` or `<select>`. Do not use ad hoc styles. When combining classes with theme tokens, import `cn` from `@/components/lienzo/cn`.\n',
		);
		for (const component of sourceManifest.components) {
			const item = built.registry.items.find(
				(entry) => entry.name === `component/lienzo/${component.slug}`,
			);
			expect(item?.dependencies).toBeDefined();
		}
	});

	it("component dependencies list only the packages its files import", async () => {
		const built = await buildRegistry({
			catalog: ICON_CATALOG,
			iconsSrcDir,
			themesDir,
		});
		const dependencies = Object.fromEntries(
			built.registry.items
				.filter((item) => item.name.startsWith("component/lienzo/"))
				.map((item) => [item.name, item.dependencies]),
		);

		expect(dependencies).toEqual({
			"component/lienzo/button": ["class-variance-authority@0.7.1"],
			"component/lienzo/input": [],
			"component/lienzo/card": [],
			"component/lienzo/segmented": ["@base-ui/react@1.9.0", "gsap@3.15.1"],
			"component/lienzo/dialog": ["@base-ui/react@1.9.0"],
			"component/lienzo/cn": ["cn@0.5.2"],
		});
		expect(
			built.registry.items.flatMap((item) => item.dependencies ?? []),
		).not.toEqual(
			expect.arrayContaining([expect.stringMatching(/^react(-dom)?@/)]),
		);
	});

	it("does not require host packages imported by theme files", async () => {
		const tempThemesDir = mkdtempSync(join(tmpdir(), "forge614-theme-host-"));
		try {
			const tempThemeDir = join(tempThemesDir, "lienzo");
			cpSync(join(themesDir, "lienzo"), tempThemeDir, { recursive: true });
			const manifestPath = join(tempThemeDir, "theme.json");
			const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
			delete manifest.dependencies.react;
			writeFileSync(manifestPath, JSON.stringify(manifest));
			const buttonPath = join(tempThemeDir, "components/button.tsx");
			writeFileSync(
				buttonPath,
				`import "react/jsx-runtime";\nimport "react-dom/client";\n${readFileSync(buttonPath, "utf8")}`,
			);

			const { items } = await buildThemeItems(tempThemesDir);
			expect(items.flatMap((item) => item.dependencies ?? [])).not.toEqual(
				expect.arrayContaining([expect.stringMatching(/^react(-dom)?@/)]),
			);
		} finally {
			rmSync(tempThemesDir, { recursive: true, force: true });
		}
	});

	it("rejects imported npm packages missing from the theme manifest", async () => {
		const tempThemesDir = mkdtempSync(join(tmpdir(), "forge614-theme-import-"));
		try {
			const tempThemeDir = join(tempThemesDir, "lienzo");
			cpSync(join(themesDir, "lienzo"), tempThemeDir, {
				recursive: true,
				filter: (source) => !source.split("/").includes("node_modules"),
			});
			const buttonPath = join(tempThemeDir, "components/button.tsx");
			writeFileSync(
				buttonPath,
				`import "unlisted-package";\n${readFileSync(buttonPath, "utf8")}`,
			);
			await expect(buildThemeItems(tempThemesDir)).rejects.toThrow(
				'Theme "lienzo" imports npm package "unlisted-package" in "components/button.tsx", but it is not declared in theme dependencies.',
			);
		} finally {
			rmSync(tempThemesDir, { recursive: true, force: true });
		}
	});

	it("validate rejects a theme item missing one of its components", async () => {
		const built = await buildRegistry({
			catalog: ICON_CATALOG,
			iconsSrcDir,
			themesDir,
		});
		const items = built.registry.items.map((item) => ({
			...item,
			files: item.files.map(({ content: _content, ...file }) => file),
		}));
		const pieceItems = built.registry.items.map((item) => ({ ...item }));
		const themeItem = pieceItems.find((item) => item.name === "theme/lienzo");
		if (!themeItem?.registryDependencies) throw new Error("Theme item missing");
		themeItem.registryDependencies = themeItem.registryDependencies.filter(
			(dependency) => dependency !== "@forge614-design/component/lienzo/button",
		);
		const tempRoot = mkdtempSync(join(tmpdir(), "forge614-theme-validate-"));
		try {
			const registry = {
				...built.registry,
				items: items.map((item) => ({ ...item, files: item.files })),
			};
			const storeDir = join(tempRoot, "store");
			const versionsDir = join(tempRoot, "versions");
			mkdirSync(storeDir, { recursive: true });
			mkdirSync(versionsDir, { recursive: true });
			const storedFiles: Record<string, string> = {};
			const store = (path: string, value: string) => {
				const hash = createHash("sha256").update(value).digest("hex");
				writeFileSync(join(storeDir, `${hash}.json`), value);
				storedFiles[path] = hash;
			};
			store("registry.json", JSON.stringify(registry));
			for (const item of pieceItems)
				store(`${item.name}.json`, JSON.stringify(item));
			writeFileSync(
				join(versionsDir, "0.3.0.json"),
				JSON.stringify({ version: "0.3.0", files: storedFiles }),
			);
			expect(await validateRegistry(tempRoot)).toContain(
				"0.3.0/theme/lienzo: falta dependencia requerida @forge614-design/component/lienzo/button.",
			);
		} finally {
			rmSync(tempRoot, { recursive: true, force: true });
		}
	});

	it("icon items are unchanged", async () => {
		const plain = await buildRegistry({ catalog: ICON_CATALOG, iconsSrcDir });
		const themed = await buildRegistry({
			catalog: ICON_CATALOG,
			iconsSrcDir,
			themesDir,
		});
		expect(
			themed.registry.items.filter((item) => item.name.startsWith("icon")),
		).toEqual(
			plain.registry.items.filter((item) => item.name.startsWith("icon")),
		);
	});

	it("lienzo-alt is never part of a release build", async () => {
		const built = await buildRegistry({
			catalog: ICON_CATALOG,
			iconsSrcDir,
			themesDir,
		});
		expect(
			built.registry.items.some((item) => item.name.includes("lienzo-alt")),
		).toBe(false);
	});

	it("theme files keep their content after moveLeadingComments", async () => {
		const built = await buildRegistry({
			catalog: ICON_CATALOG,
			iconsSrcDir,
			themesDir,
		});
		const button = built.registry.items.find(
			(item) => item.name === "component/lienzo/button",
		);
		const file = button?.files.find((entry) =>
			entry.path.endsWith("button.tsx"),
		);
		const original = readFileSync(
			join(themesDir, "lienzo/components/button.tsx"),
			"utf8",
		);
		expect(file?.content?.replace(`\n\n${MIT_NOTICE}\n`, "\n\n")).toBe(
			moveLeadingComments(original, "components/button.tsx"),
		);
		expect(file?.content).toContain('from "./cn"');
		expect(file?.content).toContain(MIT_NOTICE);
		expect(file?.content?.startsWith("import ")).toBe(true);
	});

	it("every component item depends on the theme cn helper", async () => {
		const built = await buildRegistry({
			catalog: ICON_CATALOG,
			iconsSrcDir,
			themesDir,
		});
		const cnName = "@forge614-design/component/lienzo/cn";
		const usingCn = built.registry.items.filter(
			(item) =>
				item.name.startsWith("component/lienzo/") &&
				item.files.some((file) => file.content.includes('from "./cn"')),
		);
		expect(
			built.registry.items.find((item) => item.name === "component/lienzo/cn")
				?.type,
		).toBe("registry:lib");
		expect(usingCn.length).toBeGreaterThan(0);
		for (const item of usingCn)
			expect(item.registryDependencies).toContain(cnName);
	});

	it("generates each theme cn from its manifest and publishes the MIT notice", async () => {
		for (const [name, directory] of [
			["lienzo", join(themesDir, "lienzo")],
			[
				"lienzo-alt",
				join(repositoryRoot, "packages/cli/fixtures/themes/lienzo-alt"),
			],
		] as const) {
			const manifest = await loadTheme(directory);
			const source = readFileSync(join(directory, "components/cn.ts"), "utf8");
			expect(source).toBe(renderThemeCn(manifest));
			if (name === "lienzo") {
				const { items } = await buildThemeItems(themesDir);
				const cnItem = items.find(
					(item) => item.name === "component/lienzo/cn",
				);
				const published = cnItem?.files[0]?.content;
				expect(published).toBe(
					withMitNotice(renderThemeCn(manifest), "components/cn.ts"),
				);
				expect(published).toContain(MIT_NOTICE);
			}
		}
	});
});
