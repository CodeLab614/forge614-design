import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { generateArtifacts } from "../generate.ts";
import { VALID_FILL } from "../probes/fixtures.ts";
import { applyRegistration, planRegistration } from "../register.ts";

const attribution = {
	source: "Solar",
	author: "Forge",
	license: "CC-BY-4.0" as const,
	url: "https://example.com/icon",
};

const repositoryRoot = resolve(import.meta.dirname, "../../../");
const validateScript = join(repositoryRoot, "scripts/icons/validate.ts");

function createRoot(): string {
	const root = mkdtempSync(join(tmpdir(), "forge614-icons-validate-"));
	mkdirSync(join(root, "packages/icons/icons"), { recursive: true });
	for (const artifact of generateArtifacts([])) {
		const path = join(root, artifact.path);
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, artifact.content);
	}
	return root;
}

function validate(root: string) {
	const result = spawnSync("bun", ["run", validateScript, "--root", root], {
		cwd: repositoryRoot,
		encoding: "utf8",
	});
	return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

function registerFill(root: string): void {
	const planned = planRegistration(
		{
			name: "ProbeIcon",
			variant: "Fill",
			svg: VALID_FILL,
			attribution,
			category: "arrows",
		},
		root,
	);
	expect(planned.kind).toBe("ok");
	if (planned.kind !== "ok") return;
	expect(applyRegistration(planned.plan, root).kind).toBe("ok");
}

describe("icons:validate como proceso", () => {
	it("acepta un registro vacío", () => {
		const root = createRoot();
		try {
			const result = validate(root);
			expect(result.status).toBe(0);
			expect(result.output).toContain("0 icono(s) registrado(s)");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("acepta un icono con slug explícito distinto del nombre", () => {
		const root = createRoot();
		try {
			const planned = planRegistration(
				{
					name: "GitHub",
					slug: "github",
					variant: "Mono",
					svg: VALID_FILL,
					attribution,
					category: "brands",
				},
				root,
			);
			expect(planned.kind).toBe("ok");
			if (planned.kind !== "ok") return;
			expect(applyRegistration(planned.plan, root).kind).toBe("ok");
			const result = validate(root);
			expect(result.status, result.output).toBe(0);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza --root sin valor", () => {
		const result = spawnSync("bun", ["run", validateScript, "--root"], {
			cwd: repositoryRoot,
			encoding: "utf8",
		});
		expect(result.status).toBe(1);
		expect(`${result.stdout}${result.stderr}`).toContain(
			"Falta el valor de --root.",
		);
	});

	it("rechaza atribución inválida y nombra el icono", () => {
		const root = createRoot();
		try {
			registerFill(root);
			writeFileSync(
				join(root, "packages/icons/icons/probe-icon/attribution.json"),
				"{ invalid json",
			);
			const result = validate(root);
			expect(result.status).toBe(1);
			expect(result.output).toContain(
				"packages/icons/icons/probe-icon/attribution.json",
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza un icono sin meta.json", () => {
		const root = createRoot();
		try {
			registerFill(root);
			rmSync(join(root, "packages/icons/icons/probe-icon/meta.json"), {
				force: true,
			});
			const result = validate(root);
			expect(result.status).toBe(1);
			expect(result.output).toContain(
				"packages/icons/icons/probe-icon/meta.json",
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza una categoría que no pertenece a ICON_CATEGORIES", () => {
		const root = createRoot();
		try {
			registerFill(root);
			writeFileSync(
				join(root, "packages/icons/icons/probe-icon/meta.json"),
				'{"category":"planets"}',
			);
			const result = validate(root);
			expect(result.status).toBe(1);
			expect(result.output).toContain("probe-icon/meta.json");
			expect(result.output).toContain("arrows");
			expect(result.output).toContain("brands");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	it("rechaza un artefacto generado editado y nombra su ruta", () => {
		const root = createRoot();
		try {
			registerFill(root);
			const artifact = join(
				root,
				"packages/icons/src/generated/web/probe-icon-fill.ts",
			);
			writeFileSync(artifact, "// editado a mano\n");
			const result = validate(root);
			expect(result.status).toBe(1);
			expect(result.output).toContain(
				"packages/icons/src/generated/web/probe-icon-fill.ts",
			);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
