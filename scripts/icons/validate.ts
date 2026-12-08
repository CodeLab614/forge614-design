/**
 * Validador de solo lectura del paquete de iconos, con sondas y registro verificable.
 * `--root` solo cambia el registro validado; las sondas de fixtures y superficie usan la raíz
 * del repositorio, por lo que este comando se ejecuta desde esa raíz.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ProbeResult, Problem } from "../probes/run.ts";
import { probeRun } from "../probes/run.ts";
import { attributionComment } from "./attribution.ts";
import { GENERATED_BANNER } from "./contract.ts";
import {
	probeAccessibility,
	probeDefaultsAndOverrides,
} from "./probes/behavior.ts";
import { probeColorOpacityConversions } from "./probes/color-opacity.ts";
import { probeDuoToneOrder } from "./probes/duotone-order.ts";
import { probeExpandedOutline } from "./probes/expanded-outline.ts";
import { probeNegativeRegistry } from "./probes/negative.ts";
import { probeOutlineTypes } from "./probes/outline-types.ts";
import {
	probeDuoToneColorCount,
	probeDuoToneOutline,
	probeNaming,
	probeNormalization,
	probeVariants,
	probeViewBoxContract,
} from "./probes/pipeline.ts";
import { probeRegistry } from "./probes/registry.ts";
import {
	probeNativeRender,
	probeSameSurface,
	probeWebRender,
} from "./probes/render.ts";
import {
	probeEvasions,
	probeRejections,
	probeXmlParser,
} from "./probes/security.ts";
import { normalizeRegistry, verifyRegistry } from "./register.ts";
import { discoverIcons } from "./registry.ts";
import { inspectedFileCount, probeSurface } from "./surface.ts";

function requestedRoot(args: readonly string[]): string {
	const index = args.indexOf("--root");
	const value = index >= 0 ? args[index + 1] : undefined;
	if (index >= 0 && (!value || value.startsWith("--")))
		throw new Error("Falta el valor de --root.");
	const root = value;
	return root ?? process.cwd();
}

function probeRepository(root: string): ProbeResult {
	const registry = normalizeRegistry(root);
	return {
		problems: [...registry.problems, ...verifyRegistry(root)],
		checks: registry.icons.length * 2,
	};
}

function probeAttribution(root: string): ProbeResult {
	const run = probeRun("atribución");
	const discovered = discoverIcons(root);
	for (const problem of discovered.problems.filter(
		({ scope }) =>
			scope.endsWith("/attribution.json") || scope.endsWith("/meta.json"),
	)) {
		run.check(false, `${problem.scope}: ${problem.message}`);
	}
	for (const icon of discovered.icons) {
		const expected = attributionComment(icon.name, icon.attribution);
		for (const platform of ["web", "native"] as const) {
			const generated = join(
				root,
				"packages/icons/src/generated",
				platform,
				`${icon.slug}-${icon.sourcePath.split("/").at(-1)?.slice(0, -4)}.ts`,
			);
			let content: string;
			try {
				content = readFileSync(generated, "utf8");
			} catch {
				run.check(
					false,
					`${generated}: no existe archivo generado para verificar atribución`,
				);
				continue;
			}
			const lines = content.split("\n");
			run.equal(
				lines[0],
				GENERATED_BANNER.trimEnd(),
				`${generated}: banner en línea 1`,
			);
			run.equal(
				lines[1],
				expected,
				`${generated}: atribución canónica en línea 2`,
			);
		}
	}
	return run.result();
}

const root = requestedRoot(process.argv.slice(2));
const PROBES: readonly (() => ProbeResult | Promise<ProbeResult>)[] = [
	() => probeRepository(root),
	() => probeAttribution(root),
	probeVariants,
	probeDuoToneColorCount,
	probeDuoToneOutline,
	probeViewBoxContract,
	probeNormalization,
	probeNaming,
	probeRejections,
	probeEvasions,
	probeXmlParser,
	probeDefaultsAndOverrides,
	probeAccessibility,
	probeRegistry,
	probeNegativeRegistry,
	probeWebRender,
	probeNativeRender,
	probeSurface,
	probeSameSurface,
	probeColorOpacityConversions,
	probeDuoToneOrder,
	probeExpandedOutline,
	probeOutlineTypes,
];

async function main(): Promise<void> {
	const problems: Problem[] = [];
	let checks = 0;
	for (const probe of PROBES) {
		const result = await probe();
		problems.push(...result.problems);
		checks += result.checks;
	}
	if (problems.length > 0) {
		let currentScope = "";
		for (const problem of problems) {
			if (problem.scope !== currentScope) {
				currentScope = problem.scope;
				console.error(`  FAIL ${currentScope}`);
			}
			console.error(`       · ${problem.message}`);
		}
		console.error(
			`\nicons:validate — ${problems.length} problema(s) encontrado(s).`,
		);
		process.exit(1);
	}
	const registered = discoverIcons(root).icons.length;
	console.log(
		`icons:validate — ${checks} comprobación(es) en ${PROBES.length} bloque(s) de sondas, ` +
			`${registered} icono(s) registrado(s) y ${inspectedFileCount()} fichero(s) de ` +
			"@forge614-design/icons con sus fronteras de plataforma intactas.",
	);
}

await main();
