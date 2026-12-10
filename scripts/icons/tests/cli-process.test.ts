import { spawnSync } from "node:child_process";
import {
	existsSync,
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
import { VALID_FILL } from "../probes/fixtures.ts";
import { discoverIcons } from "../registry.ts";

const repositoryRoot = resolve(import.meta.dirname, "../../../");
const cliScript = join(repositoryRoot, "scripts/icons/cli.ts");
const attribution = {
	source: "Solar",
	author: "Forge",
	license: "CC-BY-4.0",
	url: "https://example.com/icon",
};

function createRoot(): string {
	const root = mkdtempSync(join(tmpdir(), "forge614-icons-cli-"));
	mkdirSync(join(root, "packages/icons/icons"), { recursive: true });
	for (const platform of ["web", "native"] as const) {
		const generated = join(root, `packages/icons/src/generated/${platform}`);
		mkdirSync(generated, { recursive: true });
		writeFileSync(
			join(generated, "index.ts"),
			"// GENERADO POR `bun run icon:register`. No lo edites a mano.\nexport {};\n",
		);
	}
	return root;
}

function register(root: string, args: readonly string[], svg = VALID_FILL) {
	return spawnSync("bun", ["run", cliScript, ...args], {
		cwd: root,
		encoding: "utf8",
		input: svg,
	});
}

function output(result: ReturnType<typeof register>): string {
	return `${result.stdout}${result.stderr}`;
}

describe("icon:register como proceso con SVG por tubería", () => {
	it("registra PostgreSQL con --slug y conserva su nombre en el catálogo", () => {
		const root = createRoot();
		try {
			const result = register(root, [
				"--name",
				"PostgreSQL",
				"--slug",
				"postgresql",
				"--variant",
				"mono",
				"--category",
				"brands",
				"--source",
				attribution.source,
				"--author",
				attribution.author,
				"--license",
				attribution.license,
				"--url",
				attribution.url,
			]);

			expect(result.status, output(result)).toBe(0);
			expect(
				readFileSync(
					join(root, "packages/icons/src/generated/web/postgresql-mono.ts"),
					"utf8",
				),
			).toContain("PostgreSQLMono");
			expect(
				readFileSync(
					join(root, "packages/icons/src/generated/catalog.ts"),
					"utf8",
				),
			).toContain('"name": "PostgreSQL"');
			expect(discoverIcons(root).problems).toEqual([]);
			expect(discoverIcons(root).icons[0]?.name).toBe("PostgreSQL");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("exige --slug para nombres con mayúsculas seguidas", () => {
		const root = createRoot();
		try {
			const result = register(root, [
				"--name",
				"PostgreSQL",
				"--variant",
				"mono",
			]);

			expect(result.status).toBe(1);
			expect(output(result)).toContain("--slug");
			expect(readdirSync(join(root, "packages/icons/icons"))).toEqual([]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("deriva arrow-down para ArrowDown sin --slug", () => {
		const root = createRoot();
		try {
			const result = register(root, [
				"--name",
				"ArrowDown",
				"--variant",
				"fill",
				"--category",
				"arrows",
				"--source",
				attribution.source,
				"--author",
				attribution.author,
				"--license",
				attribution.license,
				"--url",
				attribution.url,
			]);

			expect(result.status, output(result)).toBe(0);
			expect(
				existsSync(join(root, "packages/icons/icons/arrow-down/fill.svg")),
			).toBe(true);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("acepta --slug explícito sin cambiar el nombre del componente", () => {
		const root = createRoot();
		try {
			const result = register(root, [
				"--name",
				"GitHub",
				"--slug",
				"github",
				"--variant",
				"mono",
				"--category",
				"brands",
				"--source",
				attribution.source,
				"--author",
				attribution.author,
				"--license",
				attribution.license,
				"--url",
				attribution.url,
			]);
			expect(result.status, output(result)).toBe(0);
			expect(
				readFileSync(
					join(root, "packages/icons/src/generated/web/github-mono.ts"),
					"utf8",
				),
			).toContain("GitHubMono");
			expect(readdirSync(join(root, "packages/icons/icons"))).toEqual([
				"github",
			]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("reutiliza la atribución al volver a registrar la única variante borrada", () => {
		const root = createRoot();
		try {
			const flags = [
				"--name",
				"Users",
				"--variant",
				"fill",
				"--category",
				"arrows",
				"--source",
				attribution.source,
				"--author",
				attribution.author,
				"--license",
				attribution.license,
				"--url",
				attribution.url,
			];
			const first = register(root, flags);
			expect(first.status, output(first)).toBe(0);
			expect(output(first)).toContain("registry:release");
			const iconDirectory = join(root, "packages/icons/icons/users");
			rmSync(join(iconDirectory, "fill.svg"));

			const second = register(root, ["--name", "Users", "--variant", "fill"]);

			expect(second.status, output(second)).toBe(0);
			expect(existsSync(join(iconDirectory, "fill.svg"))).toBe(true);
			const generated = readFileSync(
				join(root, "packages/icons/src/generated/web/users-fill.ts"),
				"utf8",
			);
			expect(generated.split("\n")[1]).toContain(
				"Solar (Forge) · CC-BY-4.0 · https://example.com/icon",
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("falla sin preguntar si la primera variante no incluye --category", () => {
		const root = createRoot();
		try {
			const result = register(root, [
				"--name",
				"Users",
				"--variant",
				"fill",
				"--source",
				attribution.source,
				"--author",
				attribution.author,
				"--license",
				attribution.license,
				"--url",
				attribution.url,
			]);
			expect(result.status).toBe(1);
			expect(output(result)).toContain("--category");
			expect(readdirSync(join(root, "packages/icons/icons"))).toEqual([]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("falla sin preguntar cuando falta --name", () => {
		const root = createRoot();
		try {
			const result = register(root, ["--variant", "fill"]);
			expect(result.status).not.toBe(0);
			expect(output(result)).toContain("--name");
			expect(readdirSync(join(root, "packages/icons/icons"))).toEqual([]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("falla sin preguntar si la primera variante no incluye las flags de atribución", () => {
		const root = createRoot();
		try {
			const result = register(root, [
				"--name",
				"Users",
				"--variant",
				"fill",
				"--category",
				"arrows",
			]);
			expect(result.status).not.toBe(0);
			expect(output(result)).toContain("--source");
			expect(output(result)).toContain("--author");
			expect(readdirSync(join(root, "packages/icons/icons"))).toEqual([]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("falla con --category inválida y enumera las categorías admitidas", () => {
		const root = createRoot();
		try {
			const result = register(root, [
				"--name",
				"Users",
				"--variant",
				"fill",
				"--category",
				"planets",
			]);
			expect(result.status).toBe(1);
			expect(output(result)).toContain("Categorías válidas:");
			expect(output(result)).toContain("arrows");
			expect(output(result)).toContain("brands");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("conserva la categoría al registrar otra variante sin --category", () => {
		const root = createRoot();
		try {
			const first = register(root, [
				"--name",
				"Users",
				"--variant",
				"fill",
				"--category",
				"actions",
				"--source",
				attribution.source,
				"--author",
				attribution.author,
				"--license",
				attribution.license,
				"--url",
				attribution.url,
			]);
			expect(first.status, output(first)).toBe(0);
			const second = register(root, [
				"--name",
				"Users",
				"--variant",
				"outline",
			]);
			expect(second.status, output(second)).toBe(0);
			expect(
				readFileSync(
					join(root, "packages/icons/icons/users/meta.json"),
					"utf8",
				),
			).toContain('"category": "actions"');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza por CLI una variante con categoría distinta de la registrada", () => {
		const root = createRoot();
		try {
			const first = register(root, [
				"--name",
				"Copy",
				"--variant",
				"fill",
				"--category",
				"actions",
				"--source",
				attribution.source,
				"--author",
				attribution.author,
				"--license",
				attribution.license,
				"--url",
				attribution.url,
			]);
			expect(first.status, output(first)).toBe(0);
			const second = register(root, [
				"--name",
				"Copy",
				"--variant",
				"outline",
				"--category",
				"brands",
			]);
			expect(second.status).toBe(1);
			expect(output(second)).toContain('copy es "actions" y se pidió "brands"');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("explica las variantes permitidas cuando la categoría y --variant no coinciden", () => {
		const root = createRoot();
		try {
			for (const [name, variant, category, expected] of [
				["WrongBrand", "color", "actions", "mono, color"],
				[
					"WrongIcon",
					"fill",
					"brands",
					"fill, outline, duo-tone, duo-tone-outline",
				],
			] as const) {
				const result = register(root, [
					"--name",
					name,
					"--variant",
					variant,
					"--category",
					category,
					"--source",
					attribution.source,
					"--author",
					attribution.author,
					"--license",
					attribution.license,
					"--url",
					attribution.url,
				]);
				expect(result.status).toBe(1);
				expect(output(result)).toContain(expected);
			}
			expect(readdirSync(join(root, "packages/icons/icons"))).toEqual([]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
