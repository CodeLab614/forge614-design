import { createHash } from "node:crypto";
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MIT_NOTICE } from "../items";
import { validateRegistry } from "../validate";

const validRegistry = {
	$schema: "https://ui.shadcn.com/schema/registry.json",
	name: "forge614-design",
	homepage: "https://github.com/CodeLab614/forge614-design",
	items: [
		{
			name: "icon-core",
			type: "registry:lib",
			title: "Icon Core",
			description: "Shared code.",
			files: [
				{
					path: "core/contract.ts",
					type: "registry:lib",
					target: "@components/icons/core/contract.ts",
					content: `export const Core = true;\n\n${MIT_NOTICE}\n`,
				},
				{
					path: "core/LICENSE",
					type: "registry:file",
					target: "@components/icons/core/LICENSE",
					content: "MIT License\nCopyright (c) 2026 CodeLab614\n",
				},
			],
		},
		{
			name: "icon/users-fill",
			type: "registry:component",
			title: "Users Fill",
			description:
				"Source: Iconsax. License: MIT. Attribution: https://example.com.",
			registryDependencies: ["@forge614-design/icon-core"],
			files: [
				{
					path: "users-fill.ts",
					type: "registry:component",
					target: "@components/icons/users-fill.ts",
					content:
						"export const Users = true;\n\n// Users — Iconsax · MIT · https://example.com\n",
				},
			],
		},
	],
};
const repositoryRoot = resolve(import.meta.dirname, "../../../");

function createRoot(): string {
	return mkdtempSync(join(tmpdir(), "forge614-registry-validate-"));
}

function writeVersion(
	root: string,
	version: string,
	items: readonly {
		name: string;
		[key: string]: unknown;
	}[] = validRegistry.items,
	pieceItems: readonly {
		name: string;
		[key: string]: unknown;
	}[] = items,
) {
	const versionDir = join(root);
	const storeDir = join(root, "store");
	const versionsDir = join(root, "versions");
	mkdirSync(storeDir, { recursive: true });
	mkdirSync(versionsDir, { recursive: true });
	const registry = { ...validRegistry, items };
	const files: Record<string, string> = {};
	const writeStored = (path: string, content: string) => {
		const hash = createHash("sha256").update(content).digest("hex");
		writeFileSync(join(storeDir, `${hash}.json`), content);
		files[path] = hash;
	};
	writeStored("registry.json", JSON.stringify(registry));
	for (const item of pieceItems) {
		writeStored(`${item.name}.json`, JSON.stringify(item));
	}
	writeFileSync(
		join(versionsDir, `${version}.json`),
		JSON.stringify({
			version,
			files: Object.fromEntries(Object.entries(files).sort()),
		}),
	);
	return versionDir;
}

describe("registry:validate", () => {
	it("acepta el registry publicado 0.1.0 sin cambios", async () => {
		const registryRoot = join(repositoryRoot, "apps/web/registry");
		expect(await validateRegistry(registryRoot)).toEqual([]);
	});

	it("acepta un índice ligero cuando las piezas conservan su contenido", async () => {
		const root = createRoot();
		try {
			const lightItems = validRegistry.items.map((item) => ({
				...item,
				files: item.files.map(({ content: _content, ...file }) => file),
			}));
			writeVersion(root, "0.2.0", lightItems, validRegistry.items);
			expect(await validateRegistry(root)).toEqual([]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza un índice ligero que lista una pieza sin su archivo", async () => {
		const root = createRoot();
		try {
			const lightItems = validRegistry.items.map((item) => ({
				...item,
				files: item.files.map(({ content: _content, ...file }) => file),
			}));
			writeVersion(root, "0.2.0", lightItems, []);
			const errors = await validateRegistry(root);
			expect(errors.join("\n")).toContain("falta el JSON de la pieza");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza piezas sin content aunque el índice sea ligero", async () => {
		const root = createRoot();
		try {
			const lightItems = validRegistry.items.map((item) => ({
				...item,
				files: item.files.map(({ content: _content, ...file }) => file),
			}));
			const incompletePieces = validRegistry.items.map((item) => ({
				...item,
				files: item.files.map(({ content: _content, ...file }) => file),
			}));
			writeVersion(root, "0.2.0", lightItems, incompletePieces);
			expect((await validateRegistry(root)).join("\n")).toContain(
				"contenido completo",
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza rutas de archivo distintas entre el índice y la pieza", async () => {
		const root = createRoot();
		try {
			const lightItems = validRegistry.items.map((item) => ({
				...item,
				files: item.files.map(({ content: _content, ...file }) => file),
			}));
			const differentPieces = validRegistry.items.map((item) =>
				item.name === "icon/users-fill"
					? {
							...item,
							files: item.files.map((file) => ({
								...file,
								path: "different.ts",
							})),
						}
					: item,
			);
			writeVersion(root, "0.2.0", lightItems, differentPieces);
			expect((await validateRegistry(root)).join("\n")).toContain("files.path");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("acepta un almacén que aún no existe", async () => {
		const root = createRoot();
		try {
			expect(await validateRegistry(join(root, "missing"))).toEqual([]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("nombra las carpetas cuya versión no es semver", async () => {
		const root = createRoot();
		try {
			writeVersion(root, "v0.1.0");
			expect((await validateRegistry(root)).join("\n")).toContain("v0.1.0");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("exige registry.json dentro de cada versión", async () => {
		const root = createRoot();
		try {
			mkdirSync(join(root, "versions"), { recursive: true });
			writeFileSync(
				join(root, "versions/0.1.0.json"),
				JSON.stringify({ version: "0.1.0", files: {} }),
			);
			expect((await validateRegistry(root)).join("\n")).toContain(
				"registry.json",
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza dependencias de registry que no están en la versión", async () => {
		const root = createRoot();
		try {
			const items = validRegistry.items.map((item) =>
				item.name === "icon/users-fill"
					? { ...item, registryDependencies: ["@forge614-design/not-found"] }
					: item,
			);
			writeVersion(root, "0.1.0", items);
			expect((await validateRegistry(root)).join("\n")).toContain("not-found");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("resuelve dependencias con el conjunto completo de piezas de la versión", async () => {
		const root = createRoot();
		try {
			const icon = {
				...validRegistry.items[1],
				name: "icon/users-fill",
				registryDependencies: ["@forge614-design/icon-base"],
			};
			const iconBase = {
				name: "icon-base",
				type: "registry:lib",
				title: "Icon Base",
				description: "Shared code.",
				files: [
					{
						path: "core/base.ts",
						type: "registry:lib",
						target: "@components/icons/core/base.ts",
						content: `export const Base = true;\n\n${MIT_NOTICE}\n`,
					},
				],
			};
			writeVersion(root, "0.1.0", [icon, iconBase]);
			expect(await validateRegistry(root)).toEqual([]);

			const invalidRoot = createRoot();
			try {
				writeVersion(invalidRoot, "0.1.0", [
					{ ...icon, registryDependencies: ["@forge614-design/not-found"] },
					iconBase,
				]);
				const errors = await validateRegistry(invalidRoot);
				expect(errors).toHaveLength(1);
				expect(errors.join("\n")).toContain("not-found");
			} finally {
				rmSync(invalidRoot, { recursive: true, force: true });
			}
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("exige que la descripción del icono conserve la licencia de atribución", async () => {
		const root = createRoot();
		try {
			const items = validRegistry.items.map((item) =>
				item.name === "icon/users-fill"
					? {
							...item,
							description: "Source: Iconsax. Attribution: https://example.com.",
						}
					: item,
			);
			writeVersion(root, "0.1.0", items);
			expect((await validateRegistry(root)).join("\n")).toContain("licencia");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("requiere el aviso MIT después de la primera instrucción en archivos base", async () => {
		const root = createRoot();
		try {
			const items = validRegistry.items.map((item) =>
				item.name === "icon-core"
					? {
							...item,
							files: item.files.map((file) => ({
								...file,
								content: "export {};",
							})),
						}
					: item,
			);
			writeVersion(root, "0.1.0", items);
			expect((await validateRegistry(root)).join("\n")).toContain("MIT");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("analiza los archivos TSX del registry como JSX al validar sus comentarios", async () => {
		const root = createRoot();
		try {
			const tsxBase = {
				name: "icon-base",
				type: "registry:lib",
				title: "Icon Base",
				description: "Shared code.",
				files: [
					{
						path: "core/web/factory.tsx",
						type: "registry:lib",
						target: "@components/icons/core/web/factory.tsx",
						content: `import type { ReactElement } from "react";\n\n${MIT_NOTICE}\nexport const Icon = (): ReactElement => <svg />;`,
					},
				],
			};
			writeVersion(root, "0.1.0", [...validRegistry.items, tsxBase]);
			expect(await validateRegistry(root)).toEqual([]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza el aviso MIT si shadcn lo eliminaría antes de la primera instrucción", async () => {
		const root = createRoot();
		try {
			const items = validRegistry.items.map((item) =>
				item.name === "icon-core"
					? {
							...item,
							files: item.files.map((file) => ({
								...file,
								content: `${MIT_NOTICE}\nexport {};`,
							})),
						}
					: item,
			);
			writeVersion(root, "0.1.0", items);
			expect((await validateRegistry(root)).join("\n")).toContain("después");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("requires the core license file", async () => {
		const root = createRoot();
		try {
			const items = validRegistry.items.map((item) =>
				item.name === "icon-core"
					? {
							...item,
							files: item.files.filter((file) => file.path !== "core/LICENSE"),
						}
					: item,
			);
			writeVersion(root, "0.1.0", items);
			expect((await validateRegistry(root)).join("\n")).toContain(
				"core/LICENSE",
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza piezas que no cumplen los campos básicos del esquema", async () => {
		const root = createRoot();
		try {
			writeVersion(root, "0.1.0", [{ name: "icon/broken", files: [] }]);
			expect((await validateRegistry(root)).join("\n")).toContain("esquema");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("detecta archivos de pieza que faltan en la carpeta", async () => {
		const root = createRoot();
		try {
			writeVersion(root, "0.1.0");
			const manifestPath = join(root, "versions/0.1.0.json");
			const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
				version: string;
				files: Record<string, string>;
			};
			delete manifest.files["icon/users-fill.json"];
			writeFileSync(manifestPath, JSON.stringify(manifest));
			expect((await validateRegistry(root)).join("\n")).toContain(
				"falta el JSON de la pieza",
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("detecta contenido alterado y huellas huérfanas en el almacén", async () => {
		const root = createRoot();
		try {
			writeVersion(root, "0.1.0");
			const storeDir = join(root, "store");
			const referencedHash = readdirSync(storeDir)[0]?.replace(/\.json$/, "");
			if (!referencedHash) throw new Error("No se creó el fixture de almacén.");
			writeFileSync(join(storeDir, `${referencedHash}.json`), "altered");
			const orphanContent = "orphan";
			const orphanHash = createHash("sha256")
				.update(orphanContent)
				.digest("hex");
			writeFileSync(join(storeDir, `${orphanHash}.json`), orphanContent);

			const errors = (await validateRegistry(root)).join("\n");
			expect(errors).toContain("no coincide");
			expect(errors).toContain("huérfana");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
