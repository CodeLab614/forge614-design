// Copyright (c) 2026 CodeLab614 · MIT · https://github.com/CodeLab614/forge614-design
/**
 * De props a atributos: las funciones **puras** que deciden qué se dibuja.
 *
 * ## Por qué esta capa existe
 *
 * Porque es donde vive toda la lógica del contrato —qué color gana, qué grosor se aplica, si el
 * icono entra o no en el árbol accesible— y las fábricas de cada plataforma quedan reducidas a
 * traducir este resultado a JSX. Web y React Native comparten así **la misma decisión**, no dos
 * copias de la misma decisión.
 *
 * Las pruebas ejercitan estas funciones directamente, sin necesitar un DOM ni un simulador.
 *
 * Nada de aquí importa React.
 */

import {
	DEFAULT_ICON_SIZE,
	type DuoToneIconProps,
	type FillIconProps,
	type OutlineIconProps,
} from "./contract";
import type {
	DuoToneIconSource,
	FillIconSource,
	FillRule,
	IconPaint,
	IconShape,
	StrokedOutlineIconSource,
	StrokeLinecap,
	StrokeLinejoin,
} from "./geometry";
import type {
	IconAccessibility,
	ResolvedIcon,
	ResolvedPaint,
	ResolvedShape,
} from "./resolve/types";

export type {
	IconAccessibility,
	ResolvedIcon,
	ResolvedPaint,
	ResolvedShape,
} from "./resolve/types";

/** Los colores concretos con los que se rellenan las ranuras de una geometría. */
interface SlotColors {
	readonly primary: string;
	readonly secondary: string;
}

export interface IconColorDefaults {
	readonly color?: string;
	readonly secondaryColor?: string;
}

/**
 * Un `label` vacío o de solo espacios es lo mismo que no haberlo puesto.
 *
 * WHY: `label={t("…")}` con una clave que devuelve cadena vacía anunciaría un elemento
 * sin nombre, que para un lector de pantalla es ruido — peor que no anunciarlo.
 */
function accessibilityOf(label: string | undefined): IconAccessibility {
	if (label === undefined || label.trim() === "") {
		return { kind: "decorative" };
	}
	return { kind: "labelled", label };
}

/** `size` inválido —cero, negativo o no finito— cae al valor por defecto en lugar de desaparecer. */
function sizeOf(size: number | undefined): number {
	if (size === undefined || !Number.isFinite(size) || size <= 0) {
		return DEFAULT_ICON_SIZE;
	}
	return size;
}

/**
 * Resuelve la pintura de una forma.
 *
 * `strokeWidth` se emite **solo** cuando hay trazo: ponerlo en una forma sin `stroke` es un atributo
 * inerte que ensucia el árbol y que en React Native obliga al motor a procesarlo igualmente.
 */
function resolvePaint(
	paint: IconPaint,
	colors: SlotColors,
	strokeWidth: number | undefined,
): ResolvedPaint {
	const resolved: {
		fill: string;
		stroke?: string;
		strokeWidth?: number;
		fillRule?: FillRule;
		clipRule?: FillRule;
		strokeLinecap?: StrokeLinecap;
		strokeLinejoin?: StrokeLinejoin;
	} = {
		fill: paint.fill === "none" ? "none" : colors[paint.fill],
	};

	if (paint.stroke !== "none") {
		resolved.stroke = colors[paint.stroke];
		if (strokeWidth !== undefined) {
			resolved.strokeWidth = strokeWidth;
		}
	}
	if (paint.fillRule !== undefined) {
		resolved.fillRule = paint.fillRule;
	}
	if (paint.clipRule !== undefined) {
		resolved.clipRule = paint.clipRule;
	}
	if (paint.strokeLinecap !== undefined) {
		resolved.strokeLinecap = paint.strokeLinecap;
	}
	if (paint.strokeLinejoin !== undefined) {
		resolved.strokeLinejoin = paint.strokeLinejoin;
	}
	return resolved;
}

/**
 * Sustituye la pintura de una forma conservando su geometría.
 *
 * El `switch` es exhaustivo por construcción: añadir una etiqueta a `IconShape` sin tratarla aquí es
 * un error de compilación, no una forma que deja de dibujarse en silencio.
 */
function resolveShape(
	shape: IconShape,
	colors: SlotColors,
	strokeWidth: number | undefined,
): ResolvedShape {
	const paint = resolvePaint(shape.paint, colors, strokeWidth);
	switch (shape.tag) {
		case "path":
			return { tag: "path", d: shape.d, paint };
		case "circle":
			return { tag: "circle", cx: shape.cx, cy: shape.cy, r: shape.r, paint };
		case "ellipse":
			return {
				tag: "ellipse",
				cx: shape.cx,
				cy: shape.cy,
				rx: shape.rx,
				ry: shape.ry,
				paint,
			};
		case "rect":
			return {
				tag: "rect",
				x: shape.x,
				y: shape.y,
				width: shape.width,
				height: shape.height,
				...(shape.rx === undefined ? {} : { rx: shape.rx }),
				...(shape.ry === undefined ? {} : { ry: shape.ry }),
				paint,
			};
		case "line":
			return {
				tag: "line",
				x1: shape.x1,
				y1: shape.y1,
				x2: shape.x2,
				y2: shape.y2,
				paint,
			};
		case "polyline":
			return { tag: "polyline", points: shape.points, paint };
		case "polygon":
			return { tag: "polygon", points: shape.points, paint };
	}
}

/** `Fill`: un solo color, sin trazo. */
export function resolveFillIcon(
	source: FillIconSource,
	props: FillIconProps,
	defaults?: IconColorDefaults,
): ResolvedIcon {
	const color = props.color ?? defaults?.color ?? source.color;
	const colors: SlotColors = { primary: color, secondary: color };
	return {
		viewBox: source.geometry.viewBox,
		size: sizeOf(props.size),
		shapes: source.geometry.shapes.map((shape) =>
			resolveShape(shape, colors, undefined),
		),
		accessibility: accessibilityOf(props.label),
	};
}

/** `Outline`: un solo color de trazo, con el grosor del SVG fuente como valor por defecto. */
export function resolveOutlineIcon(
	source: StrokedOutlineIconSource,
	props: OutlineIconProps,
	defaults?: IconColorDefaults,
): ResolvedIcon {
	const color = props.color ?? defaults?.color ?? source.color;
	const colors: SlotColors = { primary: color, secondary: color };
	const strokeWidth =
		props.strokeWidth !== undefined &&
		Number.isFinite(props.strokeWidth) &&
		props.strokeWidth > 0
			? props.strokeWidth
			: source.strokeWidth;
	return {
		viewBox: source.geometry.viewBox,
		size: sizeOf(props.size),
		shapes: source.geometry.shapes.map((shape) =>
			resolveShape(shape, colors, strokeWidth),
		),
		accessibility: accessibilityOf(props.label),
	};
}

/** `DuoTone` y `DuoToneOutline`: dos colores reales, cada uno sustituible por separado. */
export function resolveDuoToneIcon(
	source: DuoToneIconSource,
	props: DuoToneIconProps,
	defaults?: IconColorDefaults,
): ResolvedIcon {
	const colors: SlotColors = {
		primary: props.color ?? defaults?.color ?? source.primaryColor,
		secondary:
			props.secondaryColor ?? defaults?.secondaryColor ?? source.secondaryColor,
	};
	return {
		viewBox: source.geometry.viewBox,
		size: sizeOf(props.size),
		shapes: source.geometry.shapes.map((shape) =>
			resolveShape(shape, colors, undefined),
		),
		accessibility: accessibilityOf(props.label),
	};
}

/**
 * Identidad estable de una forma, para la `key` de React.
 *
 * WHY no el índice del array: React lo desaconseja y Biome lo prohíbe, con razón — una `key` por
 * índice hace que reordenar las formas reutilice el nodo equivocado. WHY sirve el contenido: al
 * registrar un icono se rechaza que dos formas sean idénticas, así que dentro de un mismo icono esta
 * cadena es única por construcción. Lo comprueba `bun icons:validate`.
 */
export function shapeKey(shape: ResolvedShape): string {
	switch (shape.tag) {
		case "path":
			return `path:${shape.d}`;
		case "circle":
			return `circle:${shape.cx},${shape.cy},${shape.r}`;
		case "ellipse":
			return `ellipse:${shape.cx},${shape.cy},${shape.rx},${shape.ry}`;
		case "rect":
			return `rect:${shape.x},${shape.y},${shape.width},${shape.height},${shape.rx ?? ""},${shape.ry ?? ""}`;
		case "line":
			return `line:${shape.x1},${shape.y1},${shape.x2},${shape.y2}`;
		case "polyline":
			return `polyline:${shape.points}`;
		case "polygon":
			return `polygon:${shape.points}`;
	}
}
