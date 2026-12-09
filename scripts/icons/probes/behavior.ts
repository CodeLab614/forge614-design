import { type ProbeResult, probeRun } from "../../probes/run.ts";
import {
	resolveDuoToneIcon,
	resolveFillIcon,
	resolveOutlineIcon,
} from "../foundation.ts";
import { parseIconSource } from "../normalize.ts";
import {
	DUOTONE_PRIMARY,
	DUOTONE_SECONDARY,
	VALID_DUOTONE,
	VALID_FILL,
	VALID_OUTLINE,
} from "./fixtures.ts";

function fillsOf(
	shapes: readonly { readonly paint: { readonly fill: string } }[],
): readonly string[] {
	return shapes.map((shape) => shape.paint.fill);
}

export function probeDefaultsAndOverrides(): ProbeResult {
	const run = probeRun("props");
	const fill = parseIconSource(VALID_FILL, "Fill");
	const outline = parseIconSource(VALID_OUTLINE, "Outline");
	const duo = parseIconSource(VALID_DUOTONE, "DuoTone");
	if (
		fill.kind !== "ok" ||
		fill.icon.variant !== "Fill" ||
		outline.kind !== "ok" ||
		outline.icon.variant !== "Outline" ||
		duo.kind !== "ok" ||
		duo.icon.variant !== "DuoTone"
	) {
		run.check(false, "las fuentes de prueba deberían normalizarse");
		return run.result();
	}
	run.deepEqual(
		fillsOf(resolveFillIcon(fill.icon, {}).shapes),
		["#112233"],
		"Fill conserva el color fuente en el núcleo compartido",
	);
	run.equal(resolveFillIcon(fill.icon, {}).size, 24, "size por defecto");
	run.deepEqual(
		fillsOf(resolveFillIcon(fill.icon, { color: "#2563eb", size: 48 }).shapes),
		["#2563eb"],
		"color de Fill sustituido",
	);
	for (const size of [0, -8, Number.NaN])
		run.equal(
			resolveFillIcon(fill.icon, { size }).size,
			24,
			`size=${size} cae al valor por defecto`,
		);
	if ("strokeWidth" in outline.icon) {
		const resolved = resolveOutlineIcon(outline.icon, {});
		run.equal(
			resolved.shapes[0]?.paint.stroke,
			"#445566",
			"Outline conserva el color de trazo",
		);
		run.equal(
			resolved.shapes[0]?.paint.strokeWidth,
			2,
			"Outline conserva el grosor fuente",
		);
		const overridden = resolveOutlineIcon(outline.icon, {
			color: "#111827",
			strokeWidth: 1.5,
		});
		run.equal(
			overridden.shapes[0]?.paint.stroke,
			"#111827",
			"color de trazo sustituido",
		);
		run.equal(
			overridden.shapes[0]?.paint.strokeWidth,
			1.5,
			"grosor de trazo sustituido",
		);
	}
	run.deepEqual(
		fillsOf(resolveDuoToneIcon(duo.icon, {}).shapes),
		[DUOTONE_SECONDARY, DUOTONE_PRIMARY],
		"DuoTone conserva los dos colores fuente",
	);
	run.deepEqual(
		fillsOf(
			resolveDuoToneIcon(duo.icon, {
				color: "#2563eb",
				secondaryColor: "#111827",
			}).shapes,
		),
		["#111827", "#2563eb"],
		"DuoTone sustituye ambos colores",
	);
	run.deepEqual(
		fillsOf(resolveDuoToneIcon(duo.icon, { color: "#2563eb" }).shapes),
		[DUOTONE_SECONDARY, "#2563eb"],
		"sustituir color deja intacto el secundario",
	);
	run.deepEqual(
		fillsOf(resolveDuoToneIcon(duo.icon, { secondaryColor: "#111827" }).shapes),
		["#111827", DUOTONE_PRIMARY],
		"sustituir secundario deja intacto el color",
	);
	run.check(
		resolveDuoToneIcon(duo.icon, {}).shapes.every(
			(shape) => !JSON.stringify(shape.paint).toLowerCase().includes("opacity"),
		),
		"DuoTone no resuelve opacidad",
	);
	return run.result();
}

export function probeAccessibility(): ProbeResult {
	const run = probeRun("accesibilidad");
	const source = parseIconSource(VALID_FILL, "Fill");
	if (source.kind !== "ok" || source.icon.variant !== "Fill") {
		run.check(false, "la fuente de prueba no se normalizó");
		return run.result();
	}
	run.deepEqual(
		resolveFillIcon(source.icon, {}).accessibility,
		{ kind: "decorative" },
		"sin label el icono es decorativo",
	);
	run.deepEqual(
		resolveFillIcon(source.icon, { label: "Usuarios" }).accessibility,
		{ kind: "labelled", label: "Usuarios" },
		"con label el icono se anuncia",
	);
	for (const label of ["", "   ", "\n"])
		run.deepEqual(
			resolveFillIcon(source.icon, { label }).accessibility,
			{ kind: "decorative" },
			`label ${JSON.stringify(label)} deja el icono decorativo`,
		);
	return run.result();
}
