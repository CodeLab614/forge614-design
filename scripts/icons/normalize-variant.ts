/** Comprueba colores, opacidades y rasgos por variante; genera las ranuras canónicas. */
import type { Variant } from "./contract.ts";
import type {
	ColorGradient,
	ColorIconShape,
	ColorIconSource,
	DuoToneIconSource,
	ExpandedOutlineIconSource,
	FillIconSource,
	IconGeometry,
	IconPaint,
	IconShape,
	StrokedOutlineIconSource,
} from "./foundation.ts";
import {
	decorations,
	type FlatShape,
	flatten,
	resolveViewBox,
	shapeIdentity,
	toIconShape,
} from "./normalize-tree.ts";
import type { SafeElement } from "./security.ts";

export type NormalizedIcon =
	| ({ readonly variant: "Color" } & ColorIconSource)
	| ({ readonly variant: "Mono" } & FillIconSource)
	| ({ readonly variant: "Fill" } & FillIconSource)
	| ({ readonly variant: "Outline" } & (
			| ExpandedOutlineIconSource
			| StrokedOutlineIconSource
	  ))
	| ({ readonly variant: "DuoTone" | "DuoToneOutline" } & DuoToneIconSource);

export type NormalizeResult =
	| {
			readonly kind: "ok";
			readonly icon: NormalizedIcon;
			readonly conversions: readonly string[];
	  }
	| { readonly kind: "error"; readonly problems: readonly string[] };

const INITIAL_STROKE_WIDTH = "1";

/** Luminancia relativa sRGB de un color hexadecimal canónico. */
function colorLuminance(color: string): number {
	const channels = [1, 3, 5].map(
		(offset) => Number.parseInt(color.slice(offset, offset + 2), 16) / 255,
	);
	const [red = 0, green = 0, blue = 0] = channels.map((channel) =>
		channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
	);
	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function normalizeIcon(
	root: SafeElement,
	variant: Variant,
): NormalizeResult {
	if (variant === "Color") return normalizeColor(root);
	if (variant === "Mono") {
		const normalized = normalizeIcon(root, "Fill");
		if (normalized.kind === "error") return normalized;
		if (normalized.icon.variant !== "Fill")
			return { kind: "error", problems: ["no se pudo normalizar Mono"] };
		return { ...normalized, icon: { ...normalized.icon, variant: "Mono" } };
	}
	const problems: string[] = [];
	const conversions: string[] = [];
	const viewBox = resolveViewBox(root);
	if ("problem" in viewBox) problems.push(viewBox.problem);

	const flat: FlatShape[] = [];
	flatten(root, new Map(), flat);
	if (flat.length === 0)
		problems.push("el <svg> no contiene ninguna forma dibujable");
	for (const shape of flat) {
		for (const color of [shape.paint.fill, shape.paint.stroke]) {
			if (color === "currentColor") {
				problems.push(
					`<${shape.tag}> usa "currentColor", que no existe en React Native. ` +
						"Sustitúyelo por un color hexadecimal: el color por defecto tiene que ser concreto",
				);
			}
		}
	}

	const stroked = flat.filter((shape) => shape.paint.stroke !== "none");
	const filled = flat.filter((shape) => shape.paint.fill !== "none");
	const expandedOutline =
		variant === "Outline" &&
		stroked.length === 0 &&
		filled.length === flat.length;
	if (variant === "Outline") {
		if (stroked.length > 0 && filled.length > 0) {
			problems.push(
				"un Outline no mezcla formas con trazo y formas con relleno; elige una sola técnica o usa DuoToneOutline si son dos colores",
			);
		} else if (stroked.length !== flat.length && !expandedOutline) {
			problems.push(
				"un Outline necesita todas sus formas con trazo o todas expandidas como relleno; añade trazos o expande las líneas a relleno",
			);
		}
	} else if (stroked.length > 0) {
		problems.push(
			`un ${variant} se dibuja solo con relleno, y ${stroked.length} forma(s) llevan trazo. Registra el icono como Outline`,
		);
	} else if (filled.length !== flat.length) {
		problems.push(
			`un ${variant} se dibuja solo con relleno, y ${flat.length - filled.length} forma(s) no lo tienen`,
		);
	}

	const twoTone = variant === "DuoTone" || variant === "DuoToneOutline";
	const colors: string[] = [];
	for (const shape of variant === "Outline" && !expandedOutline
		? stroked
		: filled) {
		const color =
			variant === "Outline" && !expandedOutline
				? shape.paint.stroke
				: shape.paint.fill;
		if (color !== "none" && color !== "currentColor" && !colors.includes(color))
			colors.push(color);
	}

	const opacityOf = (shape: FlatShape): number =>
		shape.paint.opacity *
		(variant === "Outline" && !expandedOutline
			? shape.paint.strokeOpacity
			: shape.paint.fillOpacity);
	const translucent = flat.filter((shape) => opacityOf(shape) < 1);
	if (translucent.some((shape) => opacityOf(shape) === 0)) {
		problems.push(
			"la opacidad 0 no se admite; quita opacity/fill-opacity/stroke-opacity del SVG",
		);
	}
	if (!twoTone && translucent.length > 0) {
		problems.push(
			variant === "Outline"
				? "un Outline no admite opacidad; quita opacity/fill-opacity/stroke-opacity"
				: `la opacidad no cabe en ${variant}; quita opacity/fill-opacity/stroke-opacity o elige DuoTone`,
		);
	}
	if (twoTone && colors.length > 1) {
		for (const color of colors) {
			const levels = new Set(
				flat.filter((shape) => shape.paint.fill === color).map(opacityOf),
			);
			if (levels.size > 1)
				problems.push(
					`varios niveles de opacidad en ${color}; unifica la opacidad de ese tono`,
				);
		}
	}

	const inferredSecondary =
		twoTone && colors.length === 1 && translucent.length > 0;
	if (inferredSecondary) {
		for (const shape of translucent)
			conversions.push(`${shape.location} opacity → secondary`);
		const hasPrimary = flat.some((shape) => opacityOf(shape) === 1);
		const levels = new Set(translucent.map(opacityOf));
		if (levels.size > 1) {
			problems.push(
				"varios niveles de opacidad en el tono secundario; unifica opacity/fill-opacity/stroke-opacity",
			);
		}
		if (!hasPrimary) {
			problems.push(
				"la opacidad dejaría un solo color; quítala en algunas formas para crear el tono primario",
			);
		}
		if (hasPrimary && levels.size === 1) colors.push(colors[0] ?? "");
	}

	if (twoTone && !inferredSecondary && colors.length === 2) {
		const [first, second] = colors;
		if (
			first !== undefined &&
			second !== undefined &&
			colorLuminance(first) === colorLuminance(second)
		) {
			problems.push(
				`los dos colores DuoTone tienen la misma luminancia (${first} y ${second}); ` +
					"elige dos tonos con luminancias distintas para identificar el claro y el oscuro",
			);
		}
	}

	if (variant === "Outline" && colors.length > 1) {
		problems.push(
			`un Outline tiene dos colores: ${colors.join(", ")}; registra como DuoToneOutline`,
		);
	}
	if (problems.length === 0 && colors.length !== (twoTone ? 2 : 1)) {
		problems.push(
			twoTone
				? `un ${variant} son exactamente dos colores reales y este tiene ${colors.length}` +
						(colors.length < 2
							? ": si solo tiene uno, la variante correcta es Fill"
							: `: ${colors.join(", ")}`)
				: `un ${variant} tiene exactamente un color y este tiene ${colors.length}` +
						(colors.length > 1
							? `: ${colors.join(", ")}. Si son dos, la variante correcta es DuoTone`
							: ""),
		);
	}

	if (variant === "Outline" && !expandedOutline) {
		const widths = [
			...new Set(stroked.map((shape) => shape.paint.strokeWidth)),
		];
		if (problems.length === 0 && widths.length !== 1) {
			problems.push(
				`un Outline tiene un solo grosor de trazo y este tiene ${widths.length}: ${widths.join(", ")}`,
			);
		}
	}
	if (problems.length > 0) return { kind: "error", problems };

	const normalizedColors =
		twoTone && !inferredSecondary && colors.length === 2
			? [...colors].sort(
					(left, right) => colorLuminance(left) - colorLuminance(right),
				)
			: colors;
	const [primary, secondary] = normalizedColors;
	const shapes: IconShape[] = [];
	const seen = new Set<string>();
	for (const shape of flat) {
		const paint: IconPaint =
			variant === "Outline" && !expandedOutline
				? { fill: "none", stroke: "primary", ...decorations(shape.paint) }
				: variant === "Outline"
					? { fill: "primary", stroke: "none", ...decorations(shape.paint) }
					: {
							fill: inferredSecondary
								? opacityOf(shape) < 1
									? "secondary"
									: "primary"
								: shape.paint.fill === secondary
									? "secondary"
									: "primary",
							stroke: "none",
							...decorations(shape.paint),
						};
		const built = toIconShape(shape, paint, problems);
		if (built === undefined) continue;
		const identity = shapeIdentity(built);
		if (seen.has(identity)) {
			problems.push(
				`<${shape.tag}> aparece dos veces con la misma geometría y la misma pintura: una forma duplicada solo añade peso al bundle`,
			);
			continue;
		}
		seen.add(identity);
		shapes.push(built);
	}
	if (problems.length > 0 || primary === undefined) {
		return {
			kind: "error",
			problems:
				problems.length > 0
					? problems
					: ["no se pudo determinar el color del icono"],
		};
	}

	const geometry: IconGeometry = {
		viewBox: "value" in viewBox ? viewBox.value : "",
		shapes,
	};
	if (variant === "Fill")
		return {
			kind: "ok",
			icon: { variant, geometry, color: primary },
			conversions,
		};
	if (variant === "Outline") {
		if (expandedOutline) {
			return {
				kind: "ok",
				icon: { variant, geometry, color: primary },
				conversions,
			};
		}
		const width = stroked[0]?.paint.strokeWidth ?? INITIAL_STROKE_WIDTH;
		return {
			kind: "ok",
			icon: { variant, geometry, color: primary, strokeWidth: Number(width) },
			conversions,
		};
	}
	return {
		kind: "ok",
		icon: {
			variant,
			geometry,
			primaryColor: primary,
			secondaryColor: secondary ?? primary,
		},
		conversions,
	};
}

function normalizeColor(root: SafeElement): NormalizeResult {
	const problems: string[] = [];
	const viewBox = resolveViewBox(root);
	if ("problem" in viewBox) problems.push(viewBox.problem);
	const flat: FlatShape[] = [];
	flatten(root, new Map(), flat);
	const gradientNodes = new Map<string, SafeElement>();
	const visit = (element: SafeElement) => {
		if (
			element.name === "linearGradient" ||
			element.name === "radialGradient"
		) {
			const id = element.attributes.get("id");
			if (id !== undefined) {
				if (gradientNodes.has(id))
					problems.push(`id de degradado duplicado: ${id}`);
				gradientNodes.set(id, element);
			}
		}
		for (const child of element.children) visit(child);
	};
	visit(root);
	const resolving = new Set<string>();
	const resolved = new Map<string, ColorGradient>();
	const resolveGradient = (id: string): ColorGradient | undefined => {
		const existing = resolved.get(id);
		if (existing) return existing;
		const node = gradientNodes.get(id);
		if (!node || resolving.has(id)) {
			problems.push(
				`fill referencia un degradado inexistente o circular: ${id}`,
			);
			return undefined;
		}
		resolving.add(id);
		const own = node.attributes;
		const baseId = own.get("href");
		const base = baseId ? resolveGradient(baseId) : undefined;
		const attr = (name: string, fallback?: string) => own.get(name) ?? fallback;
		const units = attr("gradientUnits", base?.units ?? "objectBoundingBox");
		const stops = node.children.filter((child) => child.name === "stop");
		const normalizedStops = stops.length
			? stops.flatMap((stop) => {
					const color = stop.attributes.get("stop-color");
					const offset = stop.attributes.get("offset");
					if (!color || !offset) {
						problems.push("<stop> necesita offset y stop-color");
						return [];
					}
					const opacity = stop.attributes.get("stop-opacity");
					return [
						{
							offset,
							color: color as `#${string}`,
							...(opacity === undefined || Number(opacity) === 1
								? {}
								: { opacity: Number(opacity) }),
						},
					];
				})
			: (base?.stops ?? []);
		if (normalizedStops.length === 0)
			problems.push(
				`<${node.name}> debe tener al menos una parada, directamente o por herencia`,
			);
		const transform = attr("gradientTransform", base?.transform);
		const common = {
			id,
			units: (units === "userSpaceOnUse" ? units : "objectBoundingBox") as
				| "objectBoundingBox"
				| "userSpaceOnUse",
			...(transform === undefined ? {} : { transform }),
			stops: normalizedStops,
		};
		const gradient: ColorGradient =
			node.name === "linearGradient"
				? {
						...common,
						type: "linear",
						x1: attr("x1", base?.type === "linear" ? base.x1 : "0%"),
						y1: attr("y1", base?.type === "linear" ? base.y1 : "0%"),
						x2: attr("x2", base?.type === "linear" ? base.x2 : "100%"),
						y2: attr("y2", base?.type === "linear" ? base.y2 : "0%"),
					}
				: {
						...common,
						type: "radial",
						cx: attr("cx", base?.type === "radial" ? base.cx : "50%"),
						cy: attr("cy", base?.type === "radial" ? base.cy : "50%"),
						r: attr("r", base?.type === "radial" ? base.r : "50%"),
						fx: attr(
							"fx",
							base?.type === "radial" ? base.fx : attr("cx", "50%"),
						),
						fy: attr(
							"fy",
							base?.type === "radial" ? base.fy : attr("cy", "50%"),
						),
					};
		resolving.delete(id);
		resolved.set(id, gradient);
		return gradient;
	};
	const gradients: ColorGradient[] = [...gradientNodes.keys()].flatMap((id) => {
		const gradient = resolveGradient(id);
		return gradient === undefined ? [] : [gradient];
	});
	if (flat.length === 0)
		problems.push("el <svg> no contiene ninguna forma dibujable");
	const shapes: ColorIconShape[] = [];
	for (const shape of flat) {
		if (shape.paint.stroke !== "none")
			problems.push(`<${shape.tag}> usa stroke, no admitido en Color`);
		if (shape.paint.strokeOpacity !== 1)
			problems.push(`<${shape.tag}> usa stroke-opacity, no admitida en Color`);
		if (shape.paint.fill === "none") {
			problems.push(
				`<${shape.tag}> no tiene un relleno hexadecimal, necesario en Color`,
			);
			continue;
		}
		const geometry = toIconShape(
			shape,
			{ fill: "primary", stroke: "none" },
			problems,
		);
		if (geometry === undefined) continue;
		const { paint: _paint, ...coordinates } = geometry;
		const gradientRef = /^url\(#([A-Za-z_][\w.-]*)\)$/.exec(
			shape.paint.fill,
		)?.[1];
		if (shape.paint.fill.startsWith("url(") && gradientRef === undefined) {
			problems.push(`<${shape.tag}> debe referenciar un gradiente local`);
			continue;
		}
		shapes.push({
			...coordinates,
			fill:
				gradientRef === undefined
					? (shape.paint.fill as `#${string}`)
					: { gradient: gradientRef },
			...(shape.paint.opacity * shape.paint.fillOpacity < 1
				? {
						opacity: Number(
							(shape.paint.opacity * shape.paint.fillOpacity).toFixed(6),
						),
					}
				: {}),
		} as ColorIconShape);
	}
	if (
		shapes.some(
			({ fill }) => typeof fill === "string" && !/^#[0-9a-f]{6}$/i.test(fill),
		)
	)
		problems.push(
			"Color solo admite rellenos hexadecimales #rgb o #rrggbb; no admite currentColor",
		);
	for (const shape of shapes)
		if (typeof shape.fill !== "string" && !resolved.has(shape.fill.gradient))
			problems.push(
				`<forma> referencia un gradiente inexistente: ${shape.fill.gradient}`,
			);
	if (problems.length > 0) return { kind: "error", problems };
	return {
		kind: "ok",
		icon: {
			variant: "Color",
			geometry: {
				viewBox: "value" in viewBox ? viewBox.value : "",
				shapes,
				...(gradients.length ? { gradients } : {}),
			},
		},
		conversions: [],
	};
}
