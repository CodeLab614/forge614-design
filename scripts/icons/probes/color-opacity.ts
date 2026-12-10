/** Conversiones y rechazos del SVG canónico, más mutantes que prueban las guardas. */
import {
	cpSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { type ProbeResult, probeRun } from "../../probes/run.ts";
import { parseIconSource } from "../normalize.ts";

const SHAPE = (paint: string): string => `<path d="M1 1h8v8H1Z" ${paint}/>`;
const svg = (...shapes: string[]): string =>
	`<svg viewBox="0 0 12 12">${shapes.join("")}</svg>`;

const BULK = svg(SHAPE('fill="#111111"'), SHAPE('fill="#111111" opacity=".4"'));
const SECONDARY = svg(
	SHAPE('fill="#000000"'),
	SHAPE('fill="#bbbbbb" opacity=".4"'),
);

export async function mutateIcon(
	file: string,
	replacements: readonly (readonly [string, string])[],
	input: string,
	variant: "Fill" | "DuoTone" | "Outline",
) {
	const root = mkdtempSync(join(tmpdir(), "icon-mutant-"));
	try {
		cpSync("scripts/icons", join(root, "scripts/icons"), { recursive: true });
		const target = join(root, "scripts/icons", file);
		const original = readFileSync(target, "utf8");
		let mutated = original;
		for (const [from, to] of replacements) {
			const pattern = from
				.trim()
				.split(/\s+/)
				.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
				.join("\\s*");
			const matcher = new RegExp(pattern);
			if (!matcher.test(mutated)) return undefined;
			mutated = mutated.replace(matcher, to);
		}
		writeFileSync(target, mutated, "utf8");
		const moduleUrl = pathToFileURL(
			join(root, "scripts/icons/normalize.ts"),
		).href;
		const load: (url: string) => Promise<typeof import("../normalize.ts")> = (
			url,
		) => import(url);
		return await load(`${moduleUrl}?mutant=${Date.now()}`).then((module) =>
			module.parseIconSource(input, variant),
		);
	} finally {
		// La importación de Bun es síncrona respecto al grafo; el resultado se resuelve antes de salir.
		rmSync(root, { recursive: true, force: true });
	}
}

export async function probeColorOpacityConversions(): Promise<ProbeResult> {
	const run = probeRun("colores y opacidad");
	const positives = [
		[svg(SHAPE('fill="rgb(1, 2, 3)"')), "Fill", "#010203"],
		[svg(SHAPE('fill="rgba(1, 2, 3, 1)"')), "Fill", "#010203"],
		[svg(SHAPE('fill="rebeccapurple"')), "Fill", "#663399"],
		[svg(SHAPE('fill="#AABBCC"')), "Fill", "#aabbcc"],
	] as const;
	for (const [source, variant, color] of positives) {
		const result = parseIconSource(source, variant);
		run.check(
			result.kind === "ok",
			`${variant} de color equivalente debe aceptarse`,
		);
		if (result.kind === "ok" && result.icon.variant === "Fill") {
			run.equal(result.icon.color, color, `color canónico ${color}`);
			run.check(result.conversions.length > 0, "la conversión debe informarse");
		}
	}

	const bulk = parseIconSource(BULK, "DuoTone");
	run.check(
		bulk.kind === "ok",
		"DuoTone de un color con opacidad por forma debe aceptarse",
	);
	if (bulk.kind === "ok" && bulk.icon.variant === "DuoTone") {
		run.deepEqual(
			bulk.icon.geometry.shapes.map((shape) => shape.paint.fill),
			["primary", "secondary"],
			"opacidad asigna el tono secundario",
		);
		run.check(
			bulk.conversions.some(
				(entry) => entry.includes("path[2]") && entry.includes("opacity"),
			),
			"se informa dónde se quitó la opacidad",
		);
	}
	const secondary = parseIconSource(SECONDARY, "DuoTone");
	run.check(
		secondary.kind === "ok",
		"dos colores con opacidad en el secundario se aceptan",
	);
	if (secondary.kind === "ok" && secondary.icon.variant === "DuoTone") {
		run.equal(
			secondary.icon.primaryColor,
			"#000000",
			"el color oscuro es principal aunque aparezca primero",
		);
		run.equal(
			secondary.icon.secondaryColor,
			"#bbbbbb",
			"el color claro permanece secundario",
		);
		run.equal(
			secondary.icon.geometry.shapes[1]?.paint.fill,
			"secondary",
			"el tono claro sigue siendo secundario aunque tenga opacidad",
		);
	}

	const negatives = [
		[
			svg(
				SHAPE('fill="#111111"'),
				SHAPE('fill="#111111" opacity=".3"'),
				SHAPE('fill="#111111" opacity=".4"'),
			),
			"DuoTone",
			"niveles",
		],
		[
			svg(SHAPE('fill="#111111"'), SHAPE('fill="#111111" opacity="0"')),
			"DuoTone",
			"0",
		],
		[svg(SHAPE('fill="#111111" opacity=".4"')), "Fill", "DuoTone"],
		[svg(SHAPE('fill="rgba(0,0,0,.4)"')), "Fill", "DuoTone"],
		[svg(SHAPE('fill="#111111" opacity=".4"')), "DuoTone", "un solo color"],
		[
			svg(
				SHAPE('fill="#111111"'),
				SHAPE('fill="#222222"'),
				SHAPE('fill="#333333"'),
			),
			"DuoTone",
			"exactamente dos",
		],
		[
			svg(
				SHAPE('fill="#111111"'),
				SHAPE('fill="#222222" opacity=".4"'),
				SHAPE('fill="#333333"'),
			),
			"DuoTone",
			"exactamente dos",
		],
		[svg(SHAPE('fill="url(#gradient)"')), "Fill", "url("],
	] as const;
	for (const [source, variant, message] of negatives) {
		const result = parseIconSource(source, variant);
		run.check(result.kind === "error", `debe rechazarse el caso ${message}`);
		if (result.kind === "error")
			run.check(
				result.problems.join(" ").includes(message),
				`el rechazo debe explicar ${message}`,
			);
	}

	const colorMutant = await mutateIcon(
		"colors.ts",
		[["if (match === null) return undefined;", "return undefined;"]],
		positives[0][0],
		"Fill",
	);
	run.check(
		colorMutant !== undefined,
		"mutante de RGB: debe encontrar su fragmento de origen",
	);
	run.check(
		colorMutant?.kind === "error",
		"muere el mutante que desactiva la conversión RGB",
	);
	const roleMutant = await mutateIcon(
		"normalize-variant.ts",
		[
			[
				`fill: inferredSecondary
                ? opacityOf(shape) < 1`,
				`fill: inferredSecondary
                ? false`,
			],
		],
		BULK,
		"DuoTone",
	);
	run.check(
		roleMutant !== undefined,
		"mutante de opacidad: debe encontrar su fragmento de origen",
	);
	run.check(
		roleMutant?.kind === "error" ||
			(roleMutant?.kind === "ok" &&
				roleMutant.icon.variant !== "Color" &&
				roleMutant.icon.geometry.shapes.some(
					(shape) => shape.paint.fill !== "secondary",
				)),
		"la sonda detecta el mutante que deja de asignar opacidad al secundario",
	);
	const zeroMutant = await mutateIcon(
		"normalize-variant.ts",
		[
			[
				"if (translucent.some((shape) => opacityOf(shape) === 0)) {",
				"if (false) {",
			],
		],
		negatives[1][0],
		"DuoTone",
	);
	run.check(
		zeroMutant !== undefined,
		"mutante de opacidad cero: debe encontrar su fragmento de origen",
	);
	run.check(
		zeroMutant?.kind === "ok",
		"muere el mutante que acepta opacidad cero",
	);
	return run.result();
}
