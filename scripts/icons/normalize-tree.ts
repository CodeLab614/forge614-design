/** Utilidades para aplanar el árbol seguro del SVG y construir geometría. */
import type {
	FillRule,
	IconPaint,
	IconShape,
	StrokeLinecap,
	StrokeLinejoin,
} from "./foundation.ts";
import { PRESENTATION_ATTRIBUTES, type SafeElement } from "./security.ts";

export interface EffectivePaint {
	readonly fill: string;
	readonly stroke: string;
	readonly strokeWidth: string;
	readonly opacity: number;
	readonly fillOpacity: number;
	readonly strokeOpacity: number;
	readonly fillRule?: FillRule;
	readonly clipRule?: FillRule;
	readonly strokeLinecap?: StrokeLinecap;
	readonly strokeLinejoin?: StrokeLinejoin;
}

export interface FlatShape {
	readonly tag:
		| "path"
		| "circle"
		| "ellipse"
		| "rect"
		| "line"
		| "polyline"
		| "polygon";
	readonly attributes: ReadonlyMap<string, string>;
	readonly location: string;
	readonly paint: EffectivePaint;
}

const INITIAL_FILL = "#000000";
const INITIAL_STROKE = "none";
const INITIAL_STROKE_WIDTH = "1";

function isFillRule(value: string): value is FillRule {
	return value === "nonzero" || value === "evenodd";
}

function isLinecap(value: string): value is StrokeLinecap {
	return value === "butt" || value === "round" || value === "square";
}

function isLinejoin(value: string): value is StrokeLinejoin {
	return value === "miter" || value === "round" || value === "bevel";
}

function inherit(
	inherited: ReadonlyMap<string, string>,
	own: ReadonlyMap<string, string>,
): ReadonlyMap<string, string> {
	const merged = new Map(inherited);
	for (const attribute of PRESENTATION_ATTRIBUTES) {
		const value = own.get(attribute);
		if (value !== undefined) {
			merged.set(
				attribute,
				attribute === "opacity"
					? String(Number(merged.get(attribute) ?? 1) * Number(value))
					: value,
			);
		}
	}
	return merged;
}

function effectivePaint(
	attributes: ReadonlyMap<string, string>,
): EffectivePaint {
	const fillRule = attributes.get("fill-rule");
	const clipRule = attributes.get("clip-rule");
	const linecap = attributes.get("stroke-linecap");
	const linejoin = attributes.get("stroke-linejoin");
	return {
		fill: attributes.get("fill") ?? INITIAL_FILL,
		stroke: attributes.get("stroke") ?? INITIAL_STROKE,
		strokeWidth: attributes.get("stroke-width") ?? INITIAL_STROKE_WIDTH,
		opacity: Number(attributes.get("opacity") ?? 1),
		fillOpacity: Number(attributes.get("fill-opacity") ?? 1),
		strokeOpacity: Number(attributes.get("stroke-opacity") ?? 1),
		...(fillRule !== undefined && isFillRule(fillRule) ? { fillRule } : {}),
		...(clipRule !== undefined && isFillRule(clipRule) ? { clipRule } : {}),
		...(linecap !== undefined && isLinecap(linecap)
			? { strokeLinecap: linecap }
			: {}),
		...(linejoin !== undefined && isLinejoin(linejoin)
			? { strokeLinejoin: linejoin }
			: {}),
	};
}

export function flatten(
	element: SafeElement,
	inherited: ReadonlyMap<string, string>,
	shapes: FlatShape[],
): void {
	const merged = inherit(inherited, element.attributes);
	if (element.name === "defs") return;
	if (element.name === "svg" || element.name === "g") {
		for (const child of element.children) flatten(child, merged, shapes);
		return;
	}
	if (
		element.name !== "path" &&
		element.name !== "circle" &&
		element.name !== "ellipse" &&
		element.name !== "rect" &&
		element.name !== "line" &&
		element.name !== "polyline" &&
		element.name !== "polygon"
	)
		return;
	shapes.push({
		tag: element.name,
		attributes: element.attributes,
		location: element.location,
		paint: effectivePaint(merged),
	});
}

export function resolveViewBox(
	root: SafeElement,
): { readonly value: string } | { readonly problem: string } {
	const declared = root.attributes.get("viewBox");
	if (declared !== undefined) return { value: declared };
	const width = root.attributes.get("width");
	const height = root.attributes.get("height");
	if (width === undefined || height === undefined) {
		return {
			problem:
				"el <svg> no tiene viewBox y no se puede derivar: hacen falta width y height, y falta " +
				`${width === undefined ? "width" : "height"}`,
		};
	}
	return { value: `0 0 ${width} ${height}` };
}

export function toIconShape(
	shape: FlatShape,
	paint: IconPaint,
	problems: string[],
): IconShape | undefined {
	const attributes = shape.attributes;
	const required = (name: string): string => {
		const value = attributes.get(name);
		if (value === undefined) {
			problems.push(
				`<${shape.tag}> no tiene el atributo obligatorio "${name}"`,
			);
			return "";
		}
		return value;
	};
	switch (shape.tag) {
		case "path":
			return { tag: "path", d: required("d"), paint };
		case "circle":
			return {
				tag: "circle",
				cx: required("cx"),
				cy: required("cy"),
				r: required("r"),
				paint,
			};
		case "ellipse":
			return {
				tag: "ellipse",
				cx: required("cx"),
				cy: required("cy"),
				rx: required("rx"),
				ry: required("ry"),
				paint,
			};
		case "rect": {
			const rx = attributes.get("rx");
			const ry = attributes.get("ry");
			return {
				tag: "rect",
				x: attributes.get("x") ?? "0",
				y: attributes.get("y") ?? "0",
				width: required("width"),
				height: required("height"),
				...(rx === undefined ? {} : { rx }),
				...(ry === undefined ? {} : { ry }),
				paint,
			};
		}
		case "line":
			return {
				tag: "line",
				x1: required("x1"),
				y1: required("y1"),
				x2: required("x2"),
				y2: required("y2"),
				paint,
			};
		case "polyline":
			return { tag: "polyline", points: required("points"), paint };
		case "polygon":
			return { tag: "polygon", points: required("points"), paint };
	}
}

export function decorations(
	paint: EffectivePaint,
): Omit<IconPaint, "fill" | "stroke"> {
	return {
		...(paint.fillRule === undefined ? {} : { fillRule: paint.fillRule }),
		...(paint.clipRule === undefined ? {} : { clipRule: paint.clipRule }),
		...(paint.strokeLinecap === undefined
			? {}
			: { strokeLinecap: paint.strokeLinecap }),
		...(paint.strokeLinejoin === undefined
			? {}
			: { strokeLinejoin: paint.strokeLinejoin }),
	};
}

export function shapeIdentity(shape: IconShape): string {
	return JSON.stringify(shape);
}
