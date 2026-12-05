import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { probeRun } from "../../probes/run.ts";
import {
	applyRegistration,
	planRegistration,
	verifyRegistry,
} from "../register.ts";
import { VALID_DUOTONE, VALID_FILL } from "./fixtures.ts";

const attribution = {
	source: "Solar",
	author: "Forge",
	license: "CC-BY-4.0" as const,
	url: "https://example.com/icon",
	original: "Users by Solar",
};

export async function probeRegistry() {
	const run = probeRun("icons:registry");
	const root = mkdtempSync(join(tmpdir(), "forge614-icons-registry-"));
	try {
		const first = planRegistration(
			{ name: "Users", variant: "Fill", svg: VALID_FILL, attribution },
			root,
		);
		run.check(
			first.kind === "ok",
			"la primera variante con atribución debería planificarse",
		);
		if (first.kind !== "ok") return run.result();
		const paths = first.plan.writes.map((write) => write.path);
		run.check(
			paths.includes("packages/icons/src/generated/web/users-fill.ts"),
			"planifica componente web por variante",
		);
		run.check(
			paths.includes("packages/icons/src/generated/native/users-fill.ts"),
			"planifica componente nativo por variante",
		);
		run.check(
			paths.includes("packages/icons/src/generated/web/index.ts") &&
				paths.includes("packages/icons/src/generated/native/index.ts"),
			"planifica ambos barrels",
		);
		run.check(
			paths.includes("packages/icons/src/generated/catalog.ts"),
			"planifica el catálogo compartido",
		);
		run.check(
			applyRegistration(first.plan, root).kind === "ok",
			"aplica el registro atómicamente",
		);
		const web = readFileSync(
			join(root, "packages/icons/src/generated/web/users-fill.ts"),
			"utf8",
		);
		run.check(
			web
				.split("\n")[1]
				?.includes("adaptado de Solar «Users by Solar» (Forge)") === true,
			"incluye atribución en la segunda línea",
		);
		const duotone = planRegistration(
			{ name: "Users", variant: "DuoTone", svg: VALID_DUOTONE },
			root,
		);
		run.check(
			duotone.kind === "ok",
			"la segunda variante reutiliza la atribución registrada",
		);
		if (duotone.kind === "ok") {
			run.check(
				applyRegistration(duotone.plan, root).kind === "ok",
				"aplica la segunda variante",
			);
			run.check(
				readFileSync(
					join(root, "packages/icons/src/generated/web/users-fill.ts"),
					"utf8",
				) === web,
				"no altera el archivo Fill al añadir Outline",
			);
		}
		const catalogPath = join(root, "packages/icons/src/generated/catalog.ts");
		const catalog = readFileSync(catalogPath, "utf8");
		run.check(
			catalog ===
				'// GENERADO POR `bun run icon:register`. No lo edites a mano.\nimport type { IconCatalogEntry } from "../catalog";\nexport const ICON_CATALOG: readonly IconCatalogEntry[] = [\n  {\n    "slug": "users",\n    "name": "Users",\n    "variants": [\n      "Fill",\n      "DuoTone"\n    ],\n    "attribution": {\n      "source": "Solar",\n      "author": "Forge",\n      "license": "CC-BY-4.0",\n      "url": "https://example.com/icon",\n      "original": "Users by Solar"\n    }\n  }\n];\n',
			"genera JSON canónico con las variantes y la atribución",
		);
		const secondIcon = planRegistration(
			{
				name: "Arrow",
				variant: "Fill",
				svg: VALID_FILL,
				attribution: {
					source: "Solar",
					author: "Forge",
					license: "CC-BY-4.0",
					url: "https://example.com/arrow",
				},
			},
			root,
		);
		run.check(secondIcon.kind === "ok", "planifica icono sin original");
		if (secondIcon.kind === "ok") {
			run.check(
				applyRegistration(secondIcon.plan, root).kind === "ok",
				"registra icono sin original",
			);
			const entries = JSON.parse(
				readFileSync(catalogPath, "utf8")
					.split(" = ")[1]
					?.replace(/;\n$/, "") ?? "[]",
			) as Array<{ slug: string; attribution: Record<string, string> }>;
			run.check(
				entries[0]?.slug === "arrow" &&
					!Object.hasOwn(entries[0].attribution, "original"),
				"omite original de la atribución cuando no se proporcionó",
			);
		}
		const fullCatalog = readFileSync(catalogPath, "utf8");
		writeFileSync(catalogPath, `${fullCatalog}// edición manual\n`);
		run.check(
			verifyRegistry(root).some((problem) =>
				problem.scope.endsWith("generated/catalog.ts"),
			),
			"detecta edición manual del catálogo",
		);
		writeFileSync(catalogPath, fullCatalog);
		run.check(
			verifyRegistry(root).length === 0,
			"no confunde el catálogo raíz con archivos sobrantes de plataforma",
		);
		return run.result();
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}
