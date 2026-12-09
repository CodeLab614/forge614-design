/**
 * Sondas del pipeline: qué entra, con qué valores, y qué se rechaza por contrato.
 *
 * Ejercitan `parseIconSource()` —la misma función que usan `bun icon:register` y
 * `bun icons:validate`— con SVG escritos a mano y el resultado esperado escrito también a mano. Un
 * Un validador que derivase lo esperado del propio código no podría detectar regresiones.
 *
 * ```
 * A  Fill válido                     F  DuoTone de un color        → FAIL
 * B  Outline válido                  G  DuoTone de tres colores    → FAIL
 * C  DuoTone válido, dos colores     L  contrato de viewBox ausente
 * N  nombres inválidos → FAIL        O  colisión case-insensitive
 * ```
 */

import { type ProbeResult, probeRun } from "../../probes/run.ts";
import { normalizeIconName } from "../naming.ts";
import { parseIconSource } from "../normalize.ts";
import {
	DUOTONE_ONE_COLOR,
	DUOTONE_PRIMARY,
	DUOTONE_SECONDARY,
	DUOTONE_THREE_COLORS,
	EQUIVALENT_NAMES,
	EXPLICIT_SLUG_NAMES,
	IMPLICIT_BLACK_FILL,
	NESTED_GROUPS,
	NO_VIEWBOX_NO_SIZE,
	NO_VIEWBOX_WITH_SIZE,
	REJECTED_NAMES,
	VALID_DUOTONE,
	VALID_FILL,
	VALID_OUTLINE,
	WITH_TITLE_AND_DESC,
} from "./fixtures.ts";

/** A, B, C — Fill, Outline y DuoTone entran con los valores por defecto de su SVG fuente (DuoToneOutline, aparte). */
export function probeVariants(): ProbeResult {
	const run = probeRun("variantes");

	// --- A. Fill ------------------------------------------------------------------------
	const fill = parseIconSource(VALID_FILL, "Fill");
	run.check(
		fill.kind === "ok",
		`un Fill válido debería entrar: ${JSON.stringify(fill)}`,
	);
	if (fill.kind === "ok" && fill.icon.variant === "Fill") {
		run.equal(fill.icon.color, "#112233", "color por defecto del Fill");
		run.equal(fill.icon.geometry.viewBox, "0 0 24 24", "viewBox del Fill");
		run.equal(fill.icon.geometry.shapes.length, 1, "formas del Fill");
		run.equal(
			fill.icon.geometry.shapes[0]?.paint.fill,
			"primary",
			"ranura de relleno del Fill",
		);
		run.equal(
			fill.icon.geometry.shapes[0]?.paint.stroke,
			"none",
			"ranura de trazo del Fill",
		);
	}

	// --- B. Outline ---------------------------------------------------------------------
	const outline = parseIconSource(VALID_OUTLINE, "Outline");
	run.check(
		outline.kind === "ok",
		`un Outline válido debería entrar: ${JSON.stringify(outline)}`,
	);
	if (outline.kind === "ok" && "strokeWidth" in outline.icon) {
		run.equal(outline.icon.color, "#445566", "color por defecto del Outline");
		// El grosor sale del SVG. Un `1.5` inventado sería un icono que se ve distinto al original.
		run.equal(
			outline.icon.strokeWidth,
			2,
			"strokeWidth heredado del SVG fuente",
		);
		run.equal(outline.icon.geometry.shapes.length, 2, "formas del Outline");
		run.equal(
			outline.icon.geometry.shapes[0]?.paint.fill,
			"none",
			"ranura de relleno del Outline",
		);
		run.equal(
			outline.icon.geometry.shapes[0]?.paint.stroke,
			"primary",
			"ranura de trazo",
		);
		// Los atributos de presentación del `<svg>` se heredan a las formas.
		run.equal(
			outline.icon.geometry.shapes[0]?.paint.strokeLinecap,
			"round",
			"stroke-linecap heredado",
		);
	}

	// --- C, D. DuoTone: dos colores reales, y los dos se conservan -----------------------
	const duotone = parseIconSource(VALID_DUOTONE, "DuoTone");
	run.check(
		duotone.kind === "ok",
		`un DuoTone válido debería entrar: ${JSON.stringify(duotone)}`,
	);
	if (duotone.kind === "ok" && duotone.icon.variant === "DuoTone") {
		run.equal(
			duotone.icon.primaryColor,
			DUOTONE_PRIMARY,
			"primaryColor por defecto",
		);
		run.equal(
			duotone.icon.secondaryColor,
			DUOTONE_SECONDARY,
			"secondaryColor por defecto",
		);
		run.equal(
			duotone.icon.geometry.shapes[0]?.paint.fill,
			"secondary",
			"ranura secundaria de la primera forma clara",
		);
		run.equal(
			duotone.icon.geometry.shapes[1]?.paint.fill,
			"primary",
			"ranura primaria de la segunda forma oscura",
		);
		run.equal(
			duotone.icon.geometry.shapes[1]?.tag,
			"circle",
			"la segunda forma es un círculo",
		);
	}

	return run.result();
}

/**
 * `DuoToneOutline` — el duotono **de línea**.
 *
 * Comparte contrato con `DuoTone` a propósito: un icono de línea no tiene por qué llevar `stroke`,
 * y la mayoría de los sets exportan el contorno ya convertido en formas rellenas. Lo que separa las
 * dos variantes es el dibujo, y eso lo declara quien registra.
 *
 * Lo que sí se comprueba es que **el mismo nombre cabe dos veces** con variantes distintas: es la
 * razón de que la variante exista.
 */
export function probeDuoToneOutline(): ProbeResult {
	const run = probeRun("DuoToneOutline");

	const icon = parseIconSource(VALID_DUOTONE, "DuoToneOutline");
	run.check(
		icon.kind === "ok",
		`un DuoToneOutline válido debería entrar: ${JSON.stringify(icon)}`,
	);
	if (icon.kind === "ok" && icon.icon.variant === "DuoToneOutline") {
		run.equal(
			icon.icon.primaryColor,
			DUOTONE_PRIMARY,
			"primaryColor por defecto",
		);
		run.equal(
			icon.icon.secondaryColor,
			DUOTONE_SECONDARY,
			"secondaryColor por defecto",
		);
		run.equal(
			icon.icon.geometry.shapes[0]?.paint.fill,
			"secondary",
			"ranura secundaria de la primera forma clara",
		);
		run.equal(
			icon.icon.geometry.shapes[1]?.paint.fill,
			"primary",
			"ranura primaria de la segunda forma oscura",
		);
	}

	// El mismo SVG cabe en las dos: la variante la elige quien registra, no la técnica del dibujo.
	const solid = parseIconSource(VALID_DUOTONE, "DuoTone");
	run.check(
		solid.kind === "ok",
		"el mismo dibujo debería entrar también como DuoTone",
	);

	// Y un color solo sigue mandando a Fill, como en DuoTone.
	const one = parseIconSource(DUOTONE_ONE_COLOR, "DuoToneOutline");
	run.check(
		one.kind === "error",
		"un DuoToneOutline de un solo color debería fallar",
	);
	if (one.kind === "error") {
		run.check(
			one.problems.some((problem) => problem.includes("Fill")),
			`el mensaje debería sugerir Fill: ${one.problems.join(" · ")}`,
		);
	}

	return run.result();
}

/** F, G — un DuoTone que no tenga exactamente dos colores no cabe en el contrato. */
export function probeDuoToneColorCount(): ProbeResult {
	const run = probeRun("colores de DuoTone");

	const one = parseIconSource(DUOTONE_ONE_COLOR, "DuoTone");
	run.check(one.kind === "error", "un DuoTone de un solo color debería fallar");
	if (one.kind === "error") {
		run.check(
			one.problems.some((problem) => problem.includes("Fill")),
			`el mensaje debería sugerir Fill: ${one.problems.join(" · ")}`,
		);
	}

	const three = parseIconSource(DUOTONE_THREE_COLORS, "DuoTone");
	run.check(
		three.kind === "error",
		"un DuoTone de tres colores debería fallar",
	);
	if (three.kind === "error") {
		run.check(
			three.problems.some((problem) => problem.includes("#00ff00")),
			`el mensaje debería enumerar los colores: ${three.problems.join(" · ")}`,
		);
	}

	// El mismo dibujo de un solo color sí es un Fill: el rechazo es del contrato, no del dibujo.
	const asFill = parseIconSource(DUOTONE_ONE_COLOR, "Fill");
	run.check(
		asFill.kind === "ok",
		"el mismo dibujo de un color sí debería entrar como Fill",
	);

	// Y el de tres colores no entra en ninguna variante: no hay contrato que lo represente.
	for (const variant of ["Fill", "Outline"] as const) {
		run.check(
			parseIconSource(DUOTONE_THREE_COLORS, variant).kind === "error",
			`tres colores tampoco caben en un ${variant}`,
		);
	}

	return run.result();
}

/** L — el contrato del `viewBox` ausente: se deriva solo cuando es inequívoco. */
export function probeViewBoxContract(): ProbeResult {
	const run = probeRun("viewBox");

	const derived = parseIconSource(NO_VIEWBOX_WITH_SIZE, "Fill");
	run.check(derived.kind === "ok", "con width y height, el viewBox se deriva");
	if (derived.kind === "ok") {
		run.equal(
			derived.icon.geometry.viewBox,
			"0 0 48 48",
			"viewBox derivado de width y height",
		);
	}

	const rejected = parseIconSource(NO_VIEWBOX_NO_SIZE, "Fill");
	run.check(rejected.kind === "error", "sin viewBox y sin height, se rechaza");
	if (rejected.kind === "error") {
		run.check(
			rejected.problems.some((problem) => problem.includes("height")),
			`el mensaje debería decir qué falta: ${rejected.problems.join(" · ")}`,
		);
	}

	return run.result();
}

/** La normalización estructural: herencia, aplanado, metadatos descartados y negro implícito. */
export function probeNormalization(): ProbeResult {
	const run = probeRun("normalización");

	// Los grupos desaparecen y la herencia queda resuelta forma a forma.
	const nested = parseIconSource(NESTED_GROUPS, "DuoTone");
	run.check(
		nested.kind === "ok",
		`los grupos anidados deberían aplanarse: ${JSON.stringify(nested)}`,
	);
	if (nested.kind === "ok" && nested.icon.variant === "DuoTone") {
		run.equal(
			nested.icon.geometry.shapes.length,
			2,
			"formas tras aplanar los grupos",
		);
		run.equal(
			nested.icon.primaryColor,
			"#112233",
			"el color oscuro heredado se vuelve principal",
		);
		run.equal(
			nested.icon.secondaryColor,
			"#445566",
			"el color claro del svg queda secundario",
		);
		run.check(
			nested.icon.geometry.shapes.every((shape) => shape.tag === "path"),
			"tras aplanar no puede quedar ningún <g> en la geometría",
		);
	}

	// `<title>` y `<desc>` entran y no dejan rastro: el nombre accesible nunca sale del fichero.
	const titled = parseIconSource(WITH_TITLE_AND_DESC, "Fill");
	run.check(titled.kind === "ok", "un SVG con <title> y <desc> debería entrar");
	if (titled.kind === "ok") {
		run.equal(
			titled.icon.geometry.shapes.length,
			1,
			"el <title> no produce ninguna forma",
		);
		run.check(
			!JSON.stringify(titled.icon).includes("cuadrado"),
			"el texto del <title> no puede llegar a la geometría",
		);
		run.check(
			!JSON.stringify(titled.icon).includes("editor"),
			"el texto del <desc> no puede llegar a la geometría",
		);
	}

	// Sin `fill` declarado en ninguna parte, SVG pinta negro. El icono nace con ese color.
	const implicit = parseIconSource(IMPLICIT_BLACK_FILL, "Fill");
	run.check(implicit.kind === "ok", "un SVG sin fill declarado debería entrar");
	if (implicit.kind === "ok" && implicit.icon.variant === "Fill") {
		run.equal(implicit.icon.color, "#000000", "color por defecto de SVG");
	}

	return run.result();
}

/** N, O — la normalización de nombres: qué se acepta, qué se rechaza y qué colisiona. */
export function probeNaming(): ProbeResult {
	const run = probeRun("nombres");

	for (const [input, expectedName, expectedSlug] of EQUIVALENT_NAMES) {
		const result = normalizeIconName(input);
		run.check(result.kind === "ok", `"${input}" debería aceptarse`);
		if (result.kind === "ok") {
			run.equal(result.name, expectedName, `nombre de "${input}"`);
			run.equal(result.slug, expectedSlug, `slug de "${input}"`);
		}
	}
	for (const [input, expectedName] of EXPLICIT_SLUG_NAMES) {
		const result = normalizeIconName(input);
		run.check(result.kind === "ok", `"${input}" debería aceptarse`);
		if (result.kind === "ok") {
			run.equal(result.name, expectedName, `nombre de "${input}"`);
			run.check(
				result.slug === undefined,
				`"${input}" debería requerir un slug explícito`,
			);
		}
	}

	for (const [input, expectedFragment] of REJECTED_NAMES) {
		const result = normalizeIconName(input);
		run.check(result.kind === "error", `"${input}" debería rechazarse`);
		if (result.kind === "error") {
			run.check(
				result.problem.includes(expectedFragment),
				`el motivo de "${input}" debería mencionar "${expectedFragment}": ${result.problem}`,
			);
		}
	}

	// O — la colisión entre mayúsculas y minúsculas se detecta **sobre el slug**, no preguntándole al
	// sistema de ficheros: macOS diría que `Users/` y `users/` son el mismo directorio y Linux que no.
	const variations = ["Users", "users", "USERS"];
	const slugs = new Set(
		variations
			.map((input) => normalizeIconName(input))
			.map((result) =>
				result.kind === "ok" ? result.slug : `error:${result.problem}`,
			),
	);
	run.equal(
		slugs.size,
		1,
		"las tres grafías de Users deberían dar el mismo slug",
	);

	return run.result();
}
