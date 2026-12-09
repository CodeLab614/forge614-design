/**
 * Sondas de seguridad: qué se rechaza de un SVG no confiable, y con qué mensaje.
 *
 * ```
 * H  <script>                J  <foreignObject>       K  referencia externa
 * I  handler onload/onclick  +  entidades XML externas, url(…), data:, javascript:,
 *                               estilos incrustados, opacidad, clip-path y texto suelto
 * ```
 *
 * **Se comprueba también el mensaje, no solo que falle.** Un rechazo genérico deja a quien pegó el
 * SVG sin saber qué quitar, y lo siguiente que hace es pegar otro distinto a ver si cuela.
 *
 * WHY además se comprueba que el parser **no** es una expresión regular: las tres variantes del
 * `<script>` —con espacios raros, con mayúsculas, partido entre líneas— pasan por el mismo camino y
 * las tres tienen que caer. Un `includes("<script")` acertaría solo en la primera.
 */

import { type ProbeResult, probeRun } from "../../probes/run.ts";
import { parseIconSource } from "../normalize.ts";
import { parseXml } from "../xml.ts";
import { REJECTED_SVGS } from "./fixtures.ts";

/** H, I, J, K y el resto del catálogo de rechazos. */
export function probeRejections(): ProbeResult {
	const run = probeRun("seguridad");

	for (const [label, expectedFragment, svg] of REJECTED_SVGS) {
		const result = parseIconSource(svg, "Fill");
		run.check(
			result.kind === "error",
			`"${label}" debería rechazarse y no se rechazó`,
		);
		if (result.kind === "error") {
			run.check(
				result.problems.some((problem) => problem.includes(expectedFragment)),
				`el rechazo de "${label}" debería mencionar "${expectedFragment}": ${result.problems.join(" · ")}`,
			);
		}
	}

	return run.result();
}

/**
 * Las formas de escribir lo mismo que una comprobación textual dejaría pasar.
 *
 * Todas son `<script>` o un manejador de eventos, escritos de manera que una búsqueda de cadenas
 * fallaría: mayúsculas mezcladas, espacios dentro de la etiqueta, saltos de línea entre el nombre
 * del atributo y su valor. El parser las ve como lo que son.
 */
const EVASIONS: readonly (readonly [string, string])[] = [
	[
		"etiqueta en mayúsculas",
		`<svg viewBox="0 0 24 24"><SCRIPT>alert(1)</SCRIPT></svg>`,
	],
	[
		"espacios dentro de la etiqueta",
		`<svg viewBox="0 0 24 24"><script\n  type="text/javascript">alert(1)</script></svg>`,
	],
	[
		"handler con salto de línea",
		`<svg viewBox="0 0 24 24"><path\n  onload\n  =\n  "alert(1)"\n  d="M4 4h16v16H4Z" fill="#112233"/></svg>`,
	],
	[
		"handler en mayúsculas",
		`<svg viewBox="0 0 24 24" ONLOAD="alert(1)"><path d="M0 0h1v1H0Z"/></svg>`,
	],
	[
		"javascript: con mayúsculas",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="JavaScript:alert(1)"/></svg>`,
	],
	[
		"url con espacios",
		`<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4Z" fill="  url(#g)  "/></svg>`,
	],
];

export function probeEvasions(): ProbeResult {
	const run = probeRun("evasión");

	for (const [label, svg] of EVASIONS) {
		run.check(
			parseIconSource(svg, "Fill").kind === "error",
			`"${label}" debería rechazarse: es la clase de escritura que una búsqueda de cadenas deja pasar`,
		);
	}

	return run.result();
}

/** Lo que el analizador XML admite y lo que no, comprobado directamente sobre él. */
export function probeXmlParser(): ProbeResult {
	const run = probeRun("parser XML");

	// Lo que un editor exporta de verdad y tiene que entrar.
	const accepted: readonly (readonly [string, string])[] = [
		["declaración XML", `<?xml version="1.0"?><svg a="1"/>`],
		["comentario", `<!-- de Figma --><svg a="1"/>`],
		["comentario interior", `<svg><!-- capa 1 --><path d="M0 0"/></svg>`],
		["comillas simples", `<svg a='1'/>`],
		["entidad predefinida", `<svg a="uno &amp; dos"/>`],
		["atributos multilínea", `<svg\n  a="1"\n  b="2"\n/>`],
	];
	for (const [label, source] of accepted) {
		const result = parseXml(source);
		run.check(
			result.kind === "ok",
			`"${label}" debería analizarse: ${JSON.stringify(result)}`,
		);
	}

	// Lo que no es XML, o lo que sí lo es y aun así no queremos.
	const rejected: readonly (readonly [string, string])[] = [
		["etiqueta sin cerrar", `<svg><path d="M0 0"></svg>`],
		["cierre cruzado", "<svg><g></svg></g>"],
		["atributo sin comillas", "<svg a=1/>"],
		["atributo duplicado", `<svg a="1" a="2"/>`],
		["CDATA", "<svg><![CDATA[x]]></svg>"],
		["instrucción de proceso interior", "<svg><?php echo 1; ?></svg>"],
		["entidad numérica", `<svg a="&#60;"/>`],
		["contenido tras la raíz", "<svg/><svg/>"],
		["documento vacío", ""],
		["ampersand suelto", `<svg a="uno & dos"/>`],
	];
	for (const [label, source] of rejected) {
		const result = parseXml(source);
		run.check(result.kind === "error", `"${label}" debería rechazarse`);
	}

	// El límite de tamaño existe y se aplica a entradas no confiables.
	const huge = `<svg viewBox="0 0 24 24">${"<path d='M0 0'/>".repeat(20_000)}</svg>`;
	run.check(
		parseXml(huge).kind === "error",
		"un documento enorme debería rechazarse por tamaño",
	);

	// Y el anidamiento también, para que un documento hostil no agote la pila.
	const deep = `${"<g>".repeat(200)}<path d="M0 0"/>${"</g>".repeat(200)}`;
	run.check(
		parseXml(`<svg>${deep}</svg>`).kind === "error",
		"un anidamiento excesivo debería rechazarse en lugar de desbordar la pila",
	);

	return run.result();
}
