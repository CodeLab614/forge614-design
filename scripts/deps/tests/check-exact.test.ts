import { describe, expect, it } from "vitest";

import {
	bunfigPinsExact,
	findLooseVersions,
	isExactSpec,
	readManifests,
} from "../check-exact.ts";

describe("isExactSpec", () => {
	it("acepta versiones exactas, workspace, catálogo y alias npm exactos", () => {
		for (const spec of [
			"1.2.3",
			"19.3.0-rc.1",
			"1.0.0+build.5",
			"workspace:*",
			"catalog:",
			"catalog:react19",
			"npm:@varlock/nextjs-integration@2.0.1",
			"npm:left-pad@1.3.0",
		]) {
			expect(isExactSpec(spec), spec).toBe(true);
		}
	});

	it("rechaza rangos, etiquetas y alias con rango", () => {
		for (const spec of [
			"^1.2.3",
			"~1.2.3",
			">=1.0.0",
			"1.x",
			"*",
			"latest",
			"workspace:^",
			"npm:left-pad@^1.3.0",
			"github:owner/repo",
		]) {
			expect(isExactSpec(spec), spec).toBe(false);
		}
	});
});

describe("findLooseVersions", () => {
	it("revisa secciones, overrides y catálogos, pero no peerDependencies", () => {
		const problems = findLooseVersions([
			{
				path: "package.json",
				json: {
					dependencies: { a: "1.0.0", b: "^2.0.0" },
					overrides: { c: "~3.0.0" },
					peerDependencies: { react: "^19.0.0" },
					workspaces: {
						catalog: { d: "latest" },
						catalogs: { next: { e: "^1.0.0" } },
					},
				},
			},
		]);
		expect(problems).toEqual([
			'package.json: dependencies › b "^2.0.0"',
			'package.json: overrides › c "~3.0.0"',
			'package.json: workspaces.catalog › d "latest"',
			'package.json: workspaces.catalogs.next › e "^1.0.0"',
		]);
	});
});

describe("bunfigPinsExact", () => {
	it("exige exact = true dentro de [install]", () => {
		expect(
			bunfigPinsExact("env = false\n\n[install]\n# fija\nexact = true\n"),
		).toBe(true);
		expect(bunfigPinsExact("exact = true\n[install]\n")).toBe(false);
		expect(bunfigPinsExact("[install]\nexact = false\n")).toBe(false);
	});
});

describe("las dependencias del repositorio", () => {
	it("están todas fijadas a versión exacta", () => {
		const manifests = readManifests(process.cwd());
		expect(manifests.map((manifest) => manifest.path)).toContain(
			"apps/web/package.json",
		);
		expect(manifests.map((manifest) => manifest.path)).toContain(
			"packages/themes/lienzo/package.json",
		);
		expect(findLooseVersions(manifests)).toEqual([]);
	});
});
