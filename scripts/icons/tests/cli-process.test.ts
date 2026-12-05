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
	it("reutiliza la atribución al volver a registrar la única variante borrada", () => {
		const root = createRoot();
		try {
			const flags = [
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
			];
			const first = register(root, flags);
			expect(first.status, output(first)).toBe(0);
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
			const result = register(root, ["--name", "Users", "--variant", "fill"]);
			expect(result.status).not.toBe(0);
			expect(output(result)).toContain("--source");
			expect(output(result)).toContain("--author");
			expect(readdirSync(join(root, "packages/icons/icons"))).toEqual([]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
