/** Lista de permitidos para SVG no confiables. Las pinturas seguras se canonizan aquí. */

import { parseCssColor } from "./colors.ts";
import type { XmlElement } from "./xml.ts";

/** Los elementos que pueden aparecer en el árbol seguro. `title` y `desc` se descartan antes. */
export const ALLOWED_ELEMENTS = [
	"svg",
	"g",
	"path",
	"circle",
	"ellipse",
	"rect",
	"line",
	"polyline",
	"polygon",
] as const;

const COLOR_GRADIENT_ELEMENTS = [
	"defs",
	"linearGradient",
	"radialGradient",
	"stop",
] as const;

export type AllowedElement =
	| (typeof ALLOWED_ELEMENTS)[number]
	| (typeof COLOR_GRADIENT_ELEMENTS)[number];

/** Se aceptan y se descartan: su contenido nunca llega al artefacto generado. */
const DISCARDED_ELEMENTS = new Set(["title", "desc"]);

/** Atributos que existen legítimamente y que no aportan nada al modelo: se descartan. */
const DISCARDED_ATTRIBUTES = new Set([
	"xmlns",
	"xmlns:xlink",
	"version",
	"id",
	"xml:space",
]);

/** Atributos de presentación, heredables de `<svg>` y `<g>` a sus hijos. */
export const PRESENTATION_ATTRIBUTES = [
	"fill",
	"stroke",
	"stroke-width",
	"stroke-linecap",
	"stroke-linejoin",
	"fill-rule",
	"clip-rule",
	"opacity",
	"fill-opacity",
	"stroke-opacity",
] as const;

/** Atributos de geometría de cada forma. El orden es el que se emite en el artefacto. */
export const GEOMETRY_ATTRIBUTES: Readonly<Record<string, readonly string[]>> =
	{
		svg: ["viewBox", "width", "height"],
		g: [],
		path: ["d"],
		circle: ["cx", "cy", "r"],
		ellipse: ["cx", "cy", "rx", "ry"],
		rect: ["x", "y", "width", "height", "rx", "ry"],
		line: ["x1", "y1", "x2", "y2"],
		polyline: ["points"],
		polygon: ["points"],
	};

/** Atributos con un rechazo **explicado**, porque quien pegó el SVG necesita entender el motivo. */
const NAMED_REJECTIONS: readonly (readonly [RegExp, string])[] = [
	[/^on/i, "es un manejador de eventos: un SVG no ejecuta código"],
	[/^(?:xlink:)?href$|^src$/i, "es una referencia externa"],
	[/^style$/i, "son estilos incrustados, que pueden traer una `url(…)`"],
	[/^class$/i, "depende de una hoja de estilos externa"],
	[/^(?:clip-path|mask|filter)$/i, "referencia otro nodo del documento"],
	[/^marker-/i, "referencia otro nodo del documento"],
];

/** Subcadenas que no pueden aparecer en el valor de ningún atributo. */
const FORBIDDEN_VALUE_TOKENS: readonly (readonly [string, string])[] = [
	["url(", "una `url(…)` referencia un recurso o un gradiente"],
	["javascript:", "es una URL de JavaScript"],
	["data:", "es un recurso incrustado"],
	["expression(", "es una expresión ejecutable"],
	["<", "contiene marcado"],
];

/** Un elemento ya saneado: solo lo permitido, con los valores normalizados. */
export interface SafeElement {
	readonly name: AllowedElement;
	readonly location: string;
	/** Atributos admitidos, con el valor ya normalizado. En orden estable de inserción. */
	readonly attributes: ReadonlyMap<string, string>;
	readonly children: readonly SafeElement[];
}

export type SecurityResult =
	| {
			readonly kind: "ok";
			readonly root: SafeElement;
			readonly conversions: readonly string[];
	  }
	| { readonly kind: "error"; readonly problems: readonly string[] };

function isAllowedElement(
	name: string,
	allowGradients: boolean,
): name is AllowedElement {
	return (
		(ALLOWED_ELEMENTS as readonly string[]).includes(name) ||
		(allowGradients &&
			(COLOR_GRADIENT_ELEMENTS as readonly string[]).includes(name))
	);
}

/** Un número positivo sin unidades. */
function normalizeNumber(raw: string): string | undefined {
	const value = raw.trim();
	return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) ? value : undefined;
}

/** Coordenadas: admiten signo y notación científica, que es lo que exporta cualquier editor. */
const COORDINATE = /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/;

/** El juego de caracteres de un `d` de path o de un `points`. Nada de letras fuera de los comandos. */
const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9\s,.\-+eE]*$/;

const VIEW_BOX = /^-?\d+(?:\.\d+)?(?:\s+-?\d+(?:\.\d+)?){3}$/;

const LINECAPS = new Set(["butt", "round", "square"]);
const LINEJOINS = new Set(["miter", "round", "bevel"]);
const FILL_RULES = new Set(["nonzero", "evenodd"]);

/**
 * Normaliza y valida el valor de un atributo admitido.
 *
 * Devuelve el valor normalizado o un mensaje de error. **Ningún valor pasa sin comprobarse**: el
 * juego de caracteres de un `d` es tan importante como la lista de atributos, porque es donde cabría
 * cualquier cosa si se dejase pasar.
 */
function normalizeValue(
	element: string,
	name: string,
	raw: string,
): { readonly value: string } | { readonly problem: string } {
	const value = raw.trim().replace(/\s+/g, " ");
	if (
		["x1", "y1", "x2", "y2", "cx", "cy", "r", "fx", "fy"].includes(name) &&
		/^-?(?:\d+(?:\.\d+)?|\.\d+)%$/.test(value)
	) {
		return { value };
	}

	switch (name) {
		case "fill":
		case "stroke": {
			const color = parseCssColor(value)?.hex;
			if (color === undefined) {
				return {
					problem:
						`<${element} ${name}="${raw}"> no es un color plano admitido. ` +
						"Se aceptan `#rgb`, `#rrggbb`, `none`, `transparent` y `currentColor`",
				};
			}
			return { value: color };
		}
		case "opacity":
		case "fill-opacity":
		case "stroke-opacity": {
			const amount = Number(value);
			return /^(?:0(?:\.\d+)?|\.\d+|1(?:\.0+)?)$/.test(value) &&
				amount >= 0 &&
				amount <= 1
				? { value: String(amount) }
				: {
						problem: `<${element} ${name}="${raw}"> debe ser una opacidad entre 0 y 1`,
					};
		}
		case "stroke-width": {
			const number = normalizeNumber(value);
			if (number === undefined) {
				return {
					problem: `<${element} ${name}="${raw}"> debe ser un número sin unidades`,
				};
			}
			return { value: number };
		}
		case "stroke-linecap":
			return LINECAPS.has(value)
				? { value }
				: {
						problem: `<${element} stroke-linecap="${raw}"> debe ser butt, round o square`,
					};
		case "stroke-linejoin":
			return LINEJOINS.has(value)
				? { value }
				: {
						problem: `<${element} stroke-linejoin="${raw}"> debe ser miter, round o bevel`,
					};
		case "fill-rule":
		case "clip-rule":
			return FILL_RULES.has(value)
				? { value }
				: {
						problem: `<${element} ${name}="${raw}"> debe ser nonzero o evenodd`,
					};
		case "viewBox":
			return VIEW_BOX.test(value)
				? { value }
				: {
						problem: `viewBox="${raw}" debe ser cuatro números separados por espacios`,
					};
		case "width":
		case "height": {
			// Solo aparecen en el `<svg>` raíz, y solo se usan para derivar un `viewBox` ausente. El
			// tamaño pintado lo decide siempre la prop `size`, nunca el fichero fuente.
			const number = normalizeNumber(value.replace(/px$/i, ""));
			if (number === undefined) {
				return {
					problem: `<${element} ${name}="${raw}"> debe ser un número, con o sin \`px\``,
				};
			}
			return { value: number };
		}
		case "d":
		case "points":
			return PATH_DATA.test(value)
				? { value }
				: {
						problem: `<${element} ${name}="…"> contiene caracteres que no son datos de trazado`,
					};
		default:
			return COORDINATE.test(value)
				? { value }
				: {
						problem: `<${element} ${name}="${raw}"> debe ser una coordenada numérica`,
					};
	}
}

const GRADIENT_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
	defs: [],
	linearGradient: [
		"id",
		"href",
		"xlink:href",
		"x1",
		"y1",
		"x2",
		"y2",
		"gradientUnits",
		"gradientTransform",
		"spreadMethod",
	],
	radialGradient: [
		"id",
		"href",
		"xlink:href",
		"cx",
		"cy",
		"r",
		"fx",
		"fy",
		"gradientUnits",
		"gradientTransform",
		"spreadMethod",
	],
	stop: ["offset", "stop-color", "stop-opacity"],
};

/** Sanea un elemento y sus hijos, acumulando **todos** los problemas en lugar de parar en el primero. */
function sanitize(
	element: XmlElement,
	problems: string[],
	conversions: string[],
	isRoot: boolean,
	location: string,
	allowGradients: boolean,
): SafeElement | undefined {
	if (DISCARDED_ELEMENTS.has(element.name)) {
		return undefined;
	}
	if (!isAllowedElement(element.name, allowGradients)) {
		problems.push(
			(element.name === "defs"
				? "<defs> contiene recursos como linearGradient, radialGradient o máscaras, no admitidos en Color. "
				: `<${element.name}> no está admitido. `) +
				"Los iconos solo llevan formas: " +
				`${ALLOWED_ELEMENTS.join(", ")}`,
		);
		return undefined;
	}
	if (isRoot && element.name !== "svg") {
		problems.push(
			`el documento debe empezar por <svg> y empieza por <${element.name}>`,
		);
		return undefined;
	}
	if (!isRoot && element.name === "svg") {
		problems.push("un <svg> anidado dentro de otro no está admitido");
		return undefined;
	}
	if (element.text.trim() !== "") {
		problems.push(
			`<${element.name}> contiene texto suelto, que un icono nunca lleva`,
		);
	}

	const geometry = GEOMETRY_ATTRIBUTES[element.name] ?? [];
	const allowed = new Set<string>([
		...geometry,
		...PRESENTATION_ATTRIBUTES,
		...(allowGradients ? (GRADIENT_ATTRIBUTES[element.name] ?? []) : []),
	]);
	const attributes = new Map<string, string>();
	const colorAlpha = new Map<string, number>();

	for (const attribute of element.attributes) {
		if (
			DISCARDED_ATTRIBUTES.has(attribute.name) &&
			!(
				allowGradients &&
				(element.name === "linearGradient" ||
					element.name === "radialGradient") &&
				attribute.name === "id"
			)
		) {
			continue;
		}

		const gradientHref =
			allowGradients &&
			(element.name === "linearGradient" ||
				element.name === "radialGradient") &&
			(attribute.name === "href" || attribute.name === "xlink:href");
		if (gradientHref) {
			if (!/^#[A-Za-z_][\w.-]*$/.test(attribute.value)) {
				problems.push(
					`<${element.name} ${attribute.name}> debe apuntar a un degradado local por id`,
				);
			} else {
				attributes.set("href", attribute.value.slice(1));
			}
			continue;
		}
		const named = NAMED_REJECTIONS.find(([pattern]) =>
			pattern.test(attribute.name),
		);
		if (named !== undefined) {
			problems.push(`<${element.name} ${attribute.name}> ${named[1]}`);
			continue;
		}
		if (!allowed.has(attribute.name)) {
			problems.push(
				`<${element.name} ${attribute.name}> no es un atributo admitido`,
			);
			continue;
		}

		const lowered = attribute.value.toLowerCase();
		const forbidden = FORBIDDEN_VALUE_TOKENS.find(([token]) =>
			lowered.includes(token),
		);
		const localGradientFill =
			allowGradients &&
			attribute.name === "fill" &&
			/^url\(\s*#[A-Za-z_][\w.-]*\s*\)$/i.test(attribute.value);
		if (forbidden !== undefined && !localGradientFill) {
			problems.push(
				`<${element.name} ${attribute.name}="${attribute.value}"> ${forbidden[1]}`,
			);
			continue;
		}

		if (localGradientFill) {
			attributes.set("fill", attribute.value.replace(/\s/g, ""));
			continue;
		}
		if (element.name === "stop" && attribute.name === "stop-color") {
			const color = parseCssColor(attribute.value);
			if (
				color === undefined ||
				color.hex === "none" ||
				color.hex === "currentColor"
			) {
				problems.push(
					`<stop stop-color="${attribute.value}"> debe ser un color hexadecimal o CSS convertible`,
				);
			} else {
				attributes.set("stop-color", color.hex);
				if (color.alpha < 1) {
					colorAlpha.set("stop-opacity", color.alpha);
					conversions.push(
						`${location} stop-color: alfa ${color.alpha} se convierte en stop-opacity`,
					);
				}
				if (color.converted)
					conversions.push(
						`${location} stop-color: ${attribute.value} → ${color.hex}`,
					);
			}
			continue;
		}
		if (attribute.name === "id") {
			if (!/^[A-Za-z_][\w.-]*$/.test(attribute.value))
				problems.push(`<${element.name} id> no es un id válido`);
			else attributes.set("id", attribute.value);
			continue;
		}
		if (attribute.name === "spreadMethod") {
			if (attribute.value !== "pad")
				problems.push(
					`<${element.name} spreadMethod="${attribute.value}"> solo admite pad`,
				);
			else attributes.set("spreadMethod", "pad");
			continue;
		}
		if (attribute.name === "gradientUnits") {
			if (
				attribute.value !== "userSpaceOnUse" &&
				attribute.value !== "objectBoundingBox"
			)
				problems.push(
					`<${element.name} gradientUnits> debe ser userSpaceOnUse u objectBoundingBox`,
				);
			else attributes.set("gradientUnits", attribute.value);
			continue;
		}
		if (attribute.name === "gradientTransform") {
			if (
				!/^[\w(),.+\-\s]+$/.test(attribute.value) ||
				!/^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\s*\([^)]*\)\s*)+$/.test(
					attribute.value.trim(),
				)
			)
				problems.push(
					`<${element.name} gradientTransform> no es una transformación admitida`,
				);
			else
				attributes.set(
					"gradientTransform",
					attribute.value.trim().replace(/\s+/g, " "),
				);
			continue;
		}
		if (attribute.name === "offset") {
			const raw = attribute.value.trim();
			const value = raw.endsWith("%")
				? Number(raw.slice(0, -1)) / 100
				: Number(raw);
			if (!Number.isFinite(value) || value < 0 || value > 1)
				problems.push(
					`<stop offset="${raw}"> debe estar entre 0 y 1 o entre 0% y 100%`,
				);
			else attributes.set("offset", String(value));
			continue;
		}
		if (attribute.name === "stop-opacity") {
			const value = Number(attribute.value);
			if (!Number.isFinite(value) || value < 0 || value > 1)
				problems.push(
					`<stop stop-opacity="${attribute.value}"> debe estar entre 0 y 1`,
				);
			else attributes.set("stop-opacity", String(value));
			continue;
		}
		if (attribute.name === "fill" || attribute.name === "stroke") {
			const color = parseCssColor(attribute.value);
			if (color === undefined) {
				problems.push(
					`<${element.name} ${attribute.name}="${attribute.value}"> no es un color plano admitido`,
				);
				continue;
			}
			attributes.set(attribute.name, color.hex);
			if (color.converted)
				conversions.push(
					`${location} ${attribute.name}: ${attribute.value} → ${color.hex}`,
				);
			if (color.alpha < 1) {
				colorAlpha.set(`${attribute.name}-opacity`, color.alpha);
				conversions.push(
					`${location} ${attribute.name}: alfa ${color.alpha} se convierte en opacidad que se quitará`,
				);
			}
			continue;
		}
		const normalized = normalizeValue(
			element.name,
			attribute.name,
			attribute.value,
		);
		if ("problem" in normalized) {
			problems.push(normalized.problem);
			continue;
		}
		attributes.set(attribute.name, normalized.value);
	}

	for (const [name, alpha] of colorAlpha) {
		const explicit = Number(attributes.get(name) ?? 1);
		attributes.set(name, String(Number((alpha * explicit).toFixed(6))));
	}

	const children: SafeElement[] = [];
	const indexes = new Map<string, number>();
	for (const child of element.children) {
		const index = (indexes.get(child.name) ?? 0) + 1;
		indexes.set(child.name, index);
		const safe = sanitize(
			child,
			problems,
			conversions,
			false,
			`${location}/${child.name}[${index}]`,
			allowGradients,
		);
		if (safe !== undefined) {
			children.push(safe);
		}
	}

	for (const name of ["opacity", "fill-opacity", "stroke-opacity"]) {
		const value = attributes.get(name);
		if (value !== undefined)
			conversions.push(`${location} se quitará ${name}="${value}"`);
	}
	return { name: element.name, location, attributes, children };
}

/**
 * Sanea un documento ya analizado.
 *
 * Acumula todos los problemas: quien pegó un SVG con tres cosas mal prefiere verlas de una vez a
 * descubrirlas en tres intentos.
 */
export function sanitizeSvg(
	root: XmlElement,
	allowGradients = false,
): SecurityResult {
	const problems: string[] = [];
	const conversions: string[] = [];
	const safe = sanitize(
		root,
		problems,
		conversions,
		true,
		"/svg",
		allowGradients,
	);

	if (problems.length > 0 || safe === undefined) {
		return {
			kind: "error",
			problems:
				problems.length > 0
					? problems
					: ["el documento no contiene un <svg> utilizable"],
		};
	}
	return { kind: "ok", root: safe, conversions };
}
