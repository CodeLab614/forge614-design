/** Roles de color DuoTone por luminancia, sin cambiar el orden de apilado. */

import { type ProbeResult, probeRun } from "../../probes/run.ts";
import { parseIconSource } from "../normalize.ts";
import { mutateIcon } from "./color-opacity.ts";

const DARK_FIRST =
	'<svg viewBox="0 0 12 12"><path d="M1 1h8v8H1Z" fill="#000000"/><path d="M2 2h6v6H2Z" fill="#aaaaaa"/></svg>';

export async function probeDuoToneOrder(): Promise<ProbeResult> {
	const run = probeRun("roles DuoTone por luminancia");
	const result = parseIconSource(DARK_FIRST, "DuoTone");
	run.check(
		result.kind === "ok",
		"DuoTone con el color oscuro primero se acepta",
	);
	if (result.kind === "ok" && result.icon.variant === "DuoTone") {
		run.equal(
			result.icon.primaryColor,
			"#000000",
			"el color oscuro es primaryColor",
		);
		run.equal(
			result.icon.secondaryColor,
			"#aaaaaa",
			"el color claro es secondaryColor",
		);
		run.deepEqual(
			result.icon.geometry.shapes.map((shape) => shape.paint.fill),
			["primary", "secondary"],
			"los roles cambian sin reordenar las formas fuente",
		);
	}

	const outline = parseIconSource(DARK_FIRST, "DuoToneOutline");
	run.check(
		outline.kind === "ok",
		"DuoToneOutline con el color oscuro primero se acepta",
	);
	if (outline.kind === "ok" && outline.icon.variant === "DuoToneOutline") {
		run.equal(
			outline.icon.primaryColor,
			"#000000",
			"DuoToneOutline también prioriza el oscuro",
		);
		run.equal(
			outline.icon.secondaryColor,
			"#aaaaaa",
			"DuoToneOutline deja el claro secundario",
		);
	}

	const mutant = await mutateIcon(
		"normalize-variant.ts",
		[
			[
				"colorLuminance(left) - colorLuminance(right)",
				"colorLuminance(right) - colorLuminance(left)",
			],
		],
		DARK_FIRST,
		"DuoTone",
	);
	run.check(
		mutant !== undefined,
		"mutante de orden DuoTone: debe encontrar su fragmento de origen",
	);
	run.check(
		mutant?.kind === "ok" &&
			mutant.icon.variant === "DuoTone" &&
			mutant.icon.primaryColor === "#aaaaaa",
		"la sonda detecta el mutante que invierte el orden por luminancia",
	);
	return run.result();
}
