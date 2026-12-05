import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { probeRun } from "../../probes/run.ts";
import { applyRegistration, planRegistration } from "../register.ts";
import { VALID_FILL, VALID_OUTLINE } from "./fixtures.ts";

const attribution = {
	source: "Solar",
	author: "Forge",
	license: "CC-BY-4.0" as const,
	url: "https://example.com/icon",
};

export async function probeRegistry() {
	const run = probeRun("icons:registry");
	const root = mkdtempSync(join(tmpdir(), "forge614-icons-registry-"));
	try {
		const first = planRegistration(
			{ name: "Probe", variant: "Fill", svg: VALID_FILL, attribution },
			root,
		);
		run.check(
			first.kind === "ok",
			"la primera variante con atribución debería planificarse",
		);
		if (first.kind !== "ok") return run.result();
		const paths = first.plan.writes.map((write) => write.path);
		run.check(
			paths.includes("packages/icons/src/generated/web/probe-fill.ts"),
			"planifica componente web por variante",
		);
		run.check(
			paths.includes("packages/icons/src/generated/native/probe-fill.ts"),
			"planifica componente nativo por variante",
		);
		run.check(
			paths.includes("packages/icons/src/generated/web/index.ts") &&
				paths.includes("packages/icons/src/generated/native/index.ts"),
			"planifica ambos barrels",
		);
		run.check(
			applyRegistration(first.plan, root).kind === "ok",
			"aplica el registro atómicamente",
		);
		const web = readFileSync(
			join(root, "packages/icons/src/generated/web/probe-fill.ts"),
			"utf8",
		);
		run.check(
			web.split("\n")[1]?.includes("Solar (Forge)") === true,
			"incluye atribución en la segunda línea",
		);
		const outline = planRegistration(
			{ name: "Probe", variant: "Outline", svg: VALID_OUTLINE },
			root,
		);
		run.check(
			outline.kind === "ok",
			"la segunda variante reutiliza la atribución registrada",
		);
		if (outline.kind === "ok") {
			run.check(
				applyRegistration(outline.plan, root).kind === "ok",
				"aplica la segunda variante",
			);
			run.check(
				readFileSync(
					join(root, "packages/icons/src/generated/web/probe-fill.ts"),
					"utf8",
				) === web,
				"no altera el archivo Fill al añadir Outline",
			);
		}
		return run.result();
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}
