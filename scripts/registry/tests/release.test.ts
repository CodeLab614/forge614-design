import { spawnSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { materializeRegistry } from "../../../apps/web/src/lib/registry/storage";
import { releaseRegistry } from "../release";
import { validateRegistry } from "../validate";

const repositoryRoot = resolve(import.meta.dirname, "../../../");

function createRoot(): string {
	const root = mkdtempSync(join(tmpdir(), "forge614-registry-release-"));
	const iconsSource = join(root, "packages/icons/src");
	const themesSource = join(root, "packages/themes");
	mkdirSync(iconsSource, { recursive: true });
	mkdirSync(themesSource, { recursive: true });
	cpSync(join(repositoryRoot, "packages/icons/src"), iconsSource, {
		recursive: true,
	});
	cpSync(join(repositoryRoot, "packages/themes"), themesSource, {
		recursive: true,
		filter: (source) => !source.split(sep).includes("node_modules"),
	});

	return root;
}

async function materialize(root: string): Promise<string> {
	const registryRoot = join(root, "apps/web/registry");
	const publicRDir = join(root, "apps/web/public/r");
	await materializeRegistry(registryRoot, publicRDir);
	return publicRDir;
}

describe("registry:release", () => {
	it.each(["v0.1.0", "0.1", "0.1.0-beta"])(
		"rechaza la versión inválida %s antes de crear public/r",
		async (version) => {
			const root = createRoot();
			try {
				await expect(
					releaseRegistry({ version, repoRoot: root, build: async () => {} }),
				).rejects.toThrow(version);
				expect(existsSync(join(root, "apps/web/public/r"))).toBe(false);
			} finally {
				rmSync(root, { recursive: true, force: true });
			}
		},
	);

	it("exige --version en la CLI y no escribe en el repositorio", () => {
		const root = createRoot();
		try {
			const result = spawnSync(
				"bun",
				["run", join(repositoryRoot, "scripts/registry/release.ts")],
				{ cwd: root, encoding: "utf8" },
			);
			expect(result.status).toBe(1);
			expect(`${result.stdout}${result.stderr}`).toContain("--version");
			expect(existsSync(join(root, "apps/web/public/r"))).toBe(false);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza una versión existente sin alterar su contenido", async () => {
		const root = createRoot();
		const manifestPath = join(root, "apps/web/registry/versions/0.1.0.json");
		try {
			mkdirSync(join(root, "apps/web/registry/versions"), { recursive: true });
			writeFileSync(manifestPath, "published\n");
			await expect(
				releaseRegistry({
					version: "0.1.0",
					repoRoot: root,
					build: async () => {},
				}),
			).rejects.toThrow("0.1.0");
			expect(readFileSync(manifestPath, "utf8")).toBe("published\n");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("limpia el staging y la salida parcial si shadcn build falla", async () => {
		const root = createRoot();
		try {
			await expect(
				releaseRegistry({
					version: "0.1.0",
					repoRoot: root,
					build: async (_registryPath, outDir) => {
						mkdirSync(outDir, { recursive: true });
						writeFileSync(join(outDir, "partial.json"), "partial");
						throw new Error("build failed");
					},
				}),
			).rejects.toThrow("build failed");
			expect(existsSync(join(root, "apps/web/public/r/0.1.0"))).toBe(false);
			expect(existsSync(join(root, ".registry-staging"))).toBe(false);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("formatea el índice y las piezas antes de publicar", async () => {
		const root = createRoot();
		try {
			await releaseRegistry({
				version: "0.1.0",
				repoRoot: root,
				build: async (_registryPath, outDir) => {
					mkdirSync(outDir, { recursive: true });
					writeFileSync(
						join(outDir, "registry.json"),
						JSON.stringify(
							{ items: [{ name: "example", files: [] }] },
							null,
							2,
						),
					);
					writeFileSync(
						join(outDir, "example.json"),
						'{\n  "name": "example"\n}\n',
					);
				},
				format: async (buildDir) => {
					const biomePath = join(repositoryRoot, "node_modules/.bin/biome");
					const formatResult = spawnSync(
						biomePath,
						["format", "--write", buildDir],
						{ cwd: repositoryRoot, encoding: "utf8" },
					);
					if (formatResult.status !== 0)
						throw new Error(`${formatResult.stdout}${formatResult.stderr}`);
				},
			});

			const outputDir = join(await materialize(root), "0.1.0");
			const registryText = readFileSync(
				join(outputDir, "registry.json"),
				"utf8",
			);
			const itemText = readFileSync(join(outputDir, "example.json"), "utf8");
			expect(registryText).toContain('\n\t"items"');
			expect(itemText).toContain('\n\t"name"');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("reuses existing hashes and writes one manifest per version", async () => {
		const root = createRoot();
		try {
			for (const version of ["0.1.0", "0.2.0"]) {
				await releaseRegistry({
					version,
					repoRoot: root,
					build: async (_registryPath, outDir) => {
						mkdirSync(outDir, { recursive: true });
						writeFileSync(join(outDir, "registry.json"), '{"items":[]}\n');
						writeFileSync(join(outDir, "example.json"), '{"name":"same"}\n');
					},
					format: async () => {},
				});
			}
			const registryRoot = join(root, "apps/web/registry");
			const first = JSON.parse(
				readFileSync(join(registryRoot, "versions/0.1.0.json"), "utf8"),
			) as { files: Record<string, string> };
			const second = JSON.parse(
				readFileSync(join(registryRoot, "versions/0.2.0.json"), "utf8"),
			) as { files: Record<string, string> };
			expect(second.files).toEqual(first.files);
			expect(readdirSync(join(registryRoot, "store"))).toHaveLength(2);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("formatea archivos dentro del staging ignorado con Biome real", async () => {
		const stagingRoot = join(repositoryRoot, ".registry-staging");
		let root = "";
		try {
			mkdirSync(stagingRoot, { recursive: true });
			root = mkdtempSync(join(stagingRoot, "biome-format-test-"));
			const iconsSource = join(root, "packages/icons/src");
			const themesSource = join(root, "packages/themes");
			mkdirSync(iconsSource, { recursive: true });
			mkdirSync(themesSource, { recursive: true });
			cpSync(join(repositoryRoot, "packages/icons/src"), iconsSource, {
				recursive: true,
			});
			cpSync(join(repositoryRoot, "packages/themes"), themesSource, {
				recursive: true,
				filter: (source) => !source.split(sep).includes("node_modules"),
			});
			symlinkSync(
				join(repositoryRoot, "node_modules"),
				join(root, "node_modules"),
			);
			await releaseRegistry({
				version: "0.1.0",
				repoRoot: root,
				build: async (_registryPath, outDir) => {
					mkdirSync(outDir, { recursive: true });
					writeFileSync(join(outDir, "registry.json"), '{\n  "items": []\n}\n');
				},
			});

			const outputDir = join(await materialize(root), "0.1.0");
			expect(readFileSync(join(outputDir, "registry.json"), "utf8")).toBe(
				'{\n\t"items": []\n}\n',
			);
		} finally {
			if (root) rmSync(root, { recursive: true, force: true });
			if (existsSync(stagingRoot) && readdirSync(stagingRoot).length === 0)
				rmSync(stagingRoot, { recursive: true, force: true });
		}
	});

	it("no publica la versión si falla el formateo", async () => {
		const root = createRoot();
		try {
			await expect(
				releaseRegistry({
					version: "0.1.0",
					repoRoot: root,
					build: async (_registryPath, outDir) => {
						mkdirSync(outDir, { recursive: true });
						writeFileSync(join(outDir, "registry.json"), '{"items":[]}');
					},
					format: async () => {
						throw new Error("format failed");
					},
				}),
			).rejects.toThrow("format failed");
			expect(existsSync(join(root, "apps/web/public/r/0.1.0"))).toBe(false);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("termina el formateo antes de mover buildDir", async () => {
		const root = createRoot();
		let versionExistsDuringFormat = true;
		try {
			const result = await releaseRegistry({
				version: "0.1.0",
				repoRoot: root,
				build: async (_registryPath, outDir) => {
					mkdirSync(outDir, { recursive: true });
					writeFileSync(join(outDir, "registry.json"), '{"items":[]}');
				},
				format: async () => {
					versionExistsDuringFormat = existsSync(
						join(root, "apps/web/public/r/0.1.0"),
					);
				},
			});
			expect(versionExistsDuringFormat).toBe(false);
			expect(existsSync(result.manifestPath)).toBe(true);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("builds a complete registry with shadcn", async () => {
		const root = createRoot();
		try {
			const result = await releaseRegistry({
				version: "0.1.0",
				repoRoot: root,
				format: async (buildDir) => {
					const formatResult = spawnSync(
						join(repositoryRoot, "node_modules/.bin/biome"),
						["format", "--write", buildDir],
						{ cwd: repositoryRoot, encoding: "utf8" },
					);
					if (formatResult.status !== 0)
						throw new Error(`${formatResult.stdout}${formatResult.stderr}`);
				},
			});
			expect(result.itemCount).toBeGreaterThan(3);
			const outputDir = join(await materialize(root), "0.1.0");
			const registry = JSON.parse(
				readFileSync(join(outputDir, "registry.json"), "utf8"),
			) as {
				items: { name: string; files: { content?: string }[] }[];
			};
			expect(registry.items.length).toBeGreaterThan(3);
			expect(registry.items.some((item) => item.name === "theme/lienzo")).toBe(
				true,
			);
			expect(
				registry.items.some((item) => item.name.includes("lienzo-alt")),
			).toBe(false);
			expect(
				registry.items.every((item) =>
					item.files.every((file) => file.content === undefined),
				),
			).toBe(true);
			expect(existsSync(join(outputDir, "icon-core.json"))).toBe(true);
			expect(existsSync(join(outputDir, "icon/users-fill.json"))).toBe(true);
			const icon = JSON.parse(
				readFileSync(join(outputDir, "icon/users-fill.json"), "utf8"),
			) as { files: { content?: string }[] };
			expect(icon.files.every((file) => typeof file.content === "string")).toBe(
				true,
			);
			expect(await validateRegistry(join(root, "apps/web/registry"))).toEqual(
				[],
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	}, 120_000);
});
