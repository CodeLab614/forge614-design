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
import { join } from "node:path";
import { probeRun } from "../../probes/run.ts";
import {
	applyRegistration,
	planRegistration,
	verifyRegistry,
} from "../register.ts";
import { discoverIcons } from "../registry.ts";
import { VALID_FILL } from "./fixtures.ts";

const attribution = {
	source: "Solar",
	author: "Forge",
	license: "CC-BY-4.0" as const,
	url: "https://example.com/icon",
};
export async function probeNegativeRegistry() {
	const run = probeRun("icons:registry-negative");
	const root = mkdtempSync(join(tmpdir(), "forge614-icons-negative-"));
	try {
		const missingAttributionDirectory = join(
			root,
			"packages/icons/icons/missing-attribution",
		);
		const invalidAttributionDirectory = join(
			root,
			"packages/icons/icons/invalid-attribution",
		);
		mkdirSync(missingAttributionDirectory, { recursive: true });
		mkdirSync(invalidAttributionDirectory, { recursive: true });
		writeFileSync(join(invalidAttributionDirectory, "attribution.json"), "{}");
		const emptyDirectories = discoverIcons(root).problems;
		run.check(
			emptyDirectories.some(
				(problem) =>
					problem.scope.endsWith("missing-attribution/attribution.json") &&
					problem.message.includes("falta la atribución"),
			) &&
				emptyDirectories.some(
					(problem) =>
						problem.scope.endsWith("invalid-attribution/attribution.json") &&
						problem.message.includes("campo source"),
				) &&
				!emptyDirectories.some((problem) =>
					problem.message.includes("directorio del icono está vacío"),
				),
			"describe claramente atribuciones ausentes o inválidas en directorios sin SVG",
		);
		rmSync(missingAttributionDirectory, { recursive: true, force: true });
		rmSync(invalidAttributionDirectory, { recursive: true, force: true });
		const noAttribution = planRegistration(
			{ name: "Probe", variant: "Fill", svg: VALID_FILL, category: "arrows" },
			root,
		);
		run.check(
			noAttribution.kind === "error",
			"rechaza la primera variante sin atribución",
		);
		if (noAttribution.kind === "error")
			run.check(
				noAttribution.problems.some((problem) =>
					problem.message.includes("atribución"),
				),
				"explica que falta atribución",
			);
		const first = planRegistration(
			{
				name: "Probe",
				variant: "Fill",
				svg: VALID_FILL,
				attribution,
				category: "arrows",
			},
			root,
		);
		if (first.kind !== "ok") {
			run.check(false, "fixture inicial válido");
			return run.result();
		}
		const applied = applyRegistration(first.plan, root);
		run.check(applied.kind === "ok", "prepara fixture de registro");
		const repositoryRoot = process.cwd();
		const invalidFlagRoot = mkdtempSync(join(tmpdir(), "forge614-icons-cli-"));
		try {
			const cli = spawnSync(
				"bun",
				[
					"run",
					join(repositoryRoot, "scripts/icons/cli.ts"),
					"--name",
					"CliProbe",
					"--variant",
					"fill",
					"--category",
					"arrows",
					"--source",
					"Solar",
					"--author",
					"Forge\nInjected",
					"--license",
					"CC-BY-4.0",
					"--url",
					"https://example.com/icon",
				],
				{ cwd: invalidFlagRoot, encoding: "utf8", input: VALID_FILL },
			);
			run.check(
				cli.status !== 0 &&
					`${cli.stdout}${cli.stderr}`.includes("Atribución inválida") &&
					!existsSync(join(invalidFlagRoot, "packages/icons/icons/cli-probe")),
				"rechaza una atribución de flags con salto sin escribir",
			);
		} finally {
			rmSync(invalidFlagRoot, { recursive: true, force: true });
		}
		const duplicate = planRegistration(
			{
				name: "Probe",
				variant: "Fill",
				svg: VALID_FILL,
				attribution,
				category: "arrows",
			},
			root,
		);
		run.check(
			duplicate.kind === "error" &&
				duplicate.problems.some((problem) =>
					problem.message.includes(
						"Para cambiarlo, borra su SVG y vuelve a registrarlo: no hay `--force`",
					),
				),
			"el duplicado indica cómo cambiar el icono sin --force",
		);
		const before = readdirSync(
			join(root, "packages/icons/src/generated/web"),
		).sort();
		const mismatch = planRegistration(
			{
				name: "Probe",
				variant: "Outline",
				svg: VALID_FILL,
				category: "arrows",
				attribution: { ...attribution, author: "Elsewhere" },
			},
			root,
		);
		run.check(
			mismatch.kind === "error" &&
				mismatch.problems.some((problem) =>
					problem.message.includes(
						"la atribución no coincide con la registrada",
					),
				),
			"rechaza atribución contradictoria",
		);
		run.check(
			JSON.stringify(
				readdirSync(join(root, "packages/icons/src/generated/web")).sort(),
			) === JSON.stringify(before),
			"no escribe tras rechazar atribución contradictoria",
		);
		const attributionPath = join(
			root,
			"packages/icons/icons/probe/attribution.json",
		);
		const originalAttribution = readFileSync(attributionPath, "utf8");
		writeFileSync(
			attributionPath,
			JSON.stringify({ ...attribution, license: "GPL-3.0" }),
		);
		const invalid = discoverIcons(root);
		run.check(
			invalid.problems.some((problem) => problem.message.includes("license")),
			"el registro informa atribuciones inválidas",
		);
		writeFileSync(attributionPath, originalAttribution);
		writeFileSync(attributionPath, JSON.stringify(attribution));
		run.check(
			verifyRegistry(root).some(
				(problem) =>
					problem.scope.endsWith("attribution.json") &&
					problem.message.includes("forma canónica"),
			),
			"detecta una atribución válida pero no canónica",
		);
		writeFileSync(attributionPath, originalAttribution);
		const orphanPath = join(root, "packages/icons/src/generated/web/orphan.ts");
		writeFileSync(orphanPath, "export {};\n");
		run.check(
			verifyRegistry(root).some((problem) =>
				problem.scope.endsWith("orphan.ts"),
			),
			"detecta archivos generados sobrantes",
		);
		rmSync(orphanPath);
		const orphanTsxPath = join(
			root,
			"packages/icons/src/generated/web/orphan.tsx",
		);
		writeFileSync(orphanTsxPath, "export {};\n");
		run.check(
			verifyRegistry(root).some((problem) =>
				problem.scope.endsWith("orphan.tsx"),
			),
			"detecta archivos generados sobrantes con otra extensión",
		);
		rmSync(orphanTsxPath);
		const orphanDirectory = join(
			root,
			"packages/icons/src/generated/web/orphan-directory",
		);
		mkdirSync(orphanDirectory);
		run.check(
			verifyRegistry(root).some((problem) =>
				problem.scope.endsWith("orphan-directory"),
			),
			"detecta directorios generados sobrantes",
		);
		rmSync(orphanDirectory, { recursive: true });
		run.check(
			verifyRegistry(root).length === 0,
			"vuelve a quedar coherente al quitar el archivo sobrante",
		);
		const fillPath = join(root, "packages/icons/icons/probe/fill.svg");
		rmSync(fillPath);
		run.check(
			verifyRegistry(root).some((problem) =>
				problem.scope.endsWith("probe-fill.ts"),
			),
			"detecta artefactos de variante sobrantes tras borrar su fuente",
		);
		const reRegistration = planRegistration(
			{ name: "Probe", variant: "Fill", svg: VALID_FILL },
			root,
		);
		run.check(
			reRegistration.kind === "ok" &&
				reRegistration.plan.writes.every(
					(write) => !write.path.endsWith("attribution.json"),
				),
			"vuelve a registrar la variante y reutiliza la atribución existente",
		);
		if (reRegistration.kind === "ok")
			run.check(
				applyRegistration(reRegistration.plan, root).kind === "ok",
				"aplica el nuevo registro con la atribución reutilizada",
			);
		const generatedPath = join(
			root,
			"packages/icons/src/generated/web/probe-fill.ts",
		);
		const generated = readFileSync(generatedPath, "utf8");
		writeFileSync(generatedPath, `${generated}// edición manual\n`);
		const generatedProblem = verifyRegistry(root);
		run.check(
			generatedProblem.some((problem) =>
				problem.scope.endsWith("probe-fill.ts"),
			),
			"detecta edición manual de un archivo generado y lo nombra",
		);
		writeFileSync(generatedPath, generated);
		const sourcePath = join(root, "packages/icons/icons/probe/fill.svg");
		const source = readFileSync(sourcePath, "utf8");
		writeFileSync(sourcePath, source.replace("M4 4h16v16H4Z", "M3 3h18v18H3Z"));
		const sourceProblem = verifyRegistry(root);
		run.check(
			sourceProblem.some((problem) => problem.scope.endsWith("probe-fill.ts")),
			"detecta cambios en el SVG fuente",
		);
		writeFileSync(sourcePath, source);
		const blockedPath = join(
			root,
			"packages/icons/src/generated/web/atomic-fill.ts",
		);
		mkdirSync(blockedPath);
		const atomicPlan = planRegistration(
			{
				name: "Atomic",
				variant: "Fill",
				svg: VALID_FILL,
				attribution,
				category: "arrows",
			},
			root,
		);
		run.check(
			atomicPlan.kind === "ok",
			"prepara una escritura atómica de prueba",
		);
		if (atomicPlan.kind === "ok") {
			const failed = applyRegistration(atomicPlan.plan, root);
			run.check(
				failed.kind === "error",
				"revierte una escritura que falla a mitad",
			);
			run.check(
				!existsSync(join(root, "packages/icons/icons/atomic")),
				"no deja fuentes o directorios nuevos tras la reversión",
			);
		}
		rmSync(blockedPath, { recursive: true, force: true });
		return run.result();
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}
