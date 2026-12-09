// Copyright (c) 2026 CodeLab614 · MIT · https://github.com/CodeLab614/forge614-design
/**
 * Las fábricas de componentes **Web**.
 *
 * Traducen un `ResolvedIcon` a elementos SVG nativos del navegador. No deciden nada: qué color, qué
 * grosor y si el icono se anuncia lo decidió ya `resolve.ts`, que es código compartido con la
 * implementación de React Native.
 *
 * De lo que hace una fábrica, este fichero y su gemela `../native/factory.tsx` solo duplican el dibujo,
 * porque es justo el punto donde las plataformas dibujan de verdad distinto: aquí `<path>`, allí
 * `<Path>` de `react-native-svg`. Dar nombre al componente y elegir el resolver de cada variante vive
 * una sola vez en `../factory-core.ts`.
 *
 * ## Accesibilidad
 *
 * Sin `label` el icono es decorativo y se marca `aria-hidden`: no aparece en el árbol
 * accesible y ningún lector de pantalla lo anuncia. Con etiqueta pasa a ser `role="img"` con
 * `aria-label`. No hay estado intermedio, y ningún `<title>` del SVG fuente llega hasta aquí.
 */

import {
	type AriaAttributes,
	type ReactElement,
	type SVGProps,
	useId,
} from "react";

import {
	type ColorIconProps,
	DEFAULT_ICON_SIZE,
	type DuoToneIconProps,
	type ExpandedOutlineIconProps,
	type FillIconProps,
	type OutlineIconProps,
} from "../contract";
import {
	type IconComponent as CoreIconComponent,
	createIconFactories,
} from "../factory-core";
import type {
	ColorGradient,
	ColorIconShape,
	ColorIconSource,
	DuoToneIconSource,
	ExpandedOutlineIconSource,
	FillIconSource,
	StrokedOutlineIconSource,
} from "../geometry";
import {
	type IconAccessibility,
	type ResolvedIcon,
	type ResolvedShape,
	shapeKey,
} from "../resolve";

export type {
	ColorIconSource,
	DuoToneIconSource,
	ExpandedOutlineIconSource,
	FillIconSource,
	StrokedOutlineIconSource,
} from "../geometry";

/** Un componente de icono, con nombre para las herramientas de desarrollo de React. */
export type IconComponent<TProps> = CoreIconComponent<TProps, ReactElement>;

const WEB_FIXED_OR_FILTERED_SVG_PROPS = [
	"viewBox",
	"width",
	"height",
	"role",
	"aria-hidden",
	"aria-label",
	"focusable",
	"children",
	"size",
	"label",
	"color",
	"secondaryColor",
	"strokeWidth",
	"fill",
	"stroke",
] as const;

type WebSvgProps = Omit<
	SVGProps<SVGSVGElement>,
	keyof AriaAttributes | (typeof WEB_FIXED_OR_FILTERED_SVG_PROPS)[number]
>;

export type WebFillIconProps = FillIconProps & WebSvgProps;
export type WebOutlineIconProps = OutlineIconProps & WebSvgProps;
export type WebExpandedOutlineIconProps = ExpandedOutlineIconProps &
	WebSvgProps;
export type WebDuoToneIconProps = DuoToneIconProps & WebSvgProps;
export type WebColorIconProps = ColorIconProps & WebSvgProps;

/** Atributos accesibles del `<svg>` raíz, según participe o no en el árbol accesible. */
interface AccessibilityAttributes {
	readonly role?: "img";
	readonly "aria-label"?: string;
	readonly "aria-hidden"?: true;
	readonly focusable: false;
}

function accessibilityAttributes(
	accessibility: IconAccessibility,
): AccessibilityAttributes {
	if (accessibility.kind === "decorative") {
		// `focusable={false}` no es redundante con `aria-hidden`: Internet Explorer y algunos motores
		// antiguos hacen focusable todo `<svg>`, y un elemento oculto que recibe foco es una trampa de
		// teclado.
		return { "aria-hidden": true, focusable: false };
	}
	return { role: "img", "aria-label": accessibility.label, focusable: false };
}

function renderShape(shape: ResolvedShape): ReactElement {
	const key = shapeKey(shape);
	switch (shape.tag) {
		case "path":
			return <path key={key} d={shape.d} {...shape.paint} />;
		case "circle":
			return (
				<circle
					key={key}
					cx={shape.cx}
					cy={shape.cy}
					r={shape.r}
					{...shape.paint}
				/>
			);
		case "ellipse":
			return (
				<ellipse
					key={key}
					cx={shape.cx}
					cy={shape.cy}
					rx={shape.rx}
					ry={shape.ry}
					{...shape.paint}
				/>
			);
		case "rect":
			return (
				<rect
					key={key}
					x={shape.x}
					y={shape.y}
					width={shape.width}
					height={shape.height}
					rx={shape.rx}
					ry={shape.ry}
					{...shape.paint}
				/>
			);
		case "line":
			return (
				<line
					key={key}
					x1={shape.x1}
					y1={shape.y1}
					x2={shape.x2}
					y2={shape.y2}
					{...shape.paint}
				/>
			);
		case "polyline":
			return <polyline key={key} points={shape.points} {...shape.paint} />;
		case "polygon":
			return <polygon key={key} points={shape.points} {...shape.paint} />;
	}
}

function renderIcon(icon: ResolvedIcon, props: object): ReactElement {
	const svgProps = Object.fromEntries(
		Object.entries(props).filter(
			([key]) =>
				!(WEB_FIXED_OR_FILTERED_SVG_PROPS as readonly string[]).includes(key),
		),
	);
	return (
		// El nombre accesible no sale nunca de un `<title>` del documento, sino de la prop
		// `label`, que `accessibilityAttributes()` convierte en `role="img"` +
		// `aria-label`. Sin etiqueta el icono es decorativo y queda `aria-hidden`, que es el
		// comportamiento correcto — y lo que esta regla no puede ver desde aquí.
		// biome-ignore lint/a11y/noSvgWithoutTitle: el nombre accesible se asigna mediante la prop `label`.
		<svg
			{...svgProps}
			viewBox={icon.viewBox}
			width={icon.size}
			height={icon.size}
			{...accessibilityAttributes(icon.accessibility)}
		>
			{icon.shapes.map(renderShape)}
		</svg>
	);
}

const factories = createIconFactories(renderIcon, {
	color: "currentColor",
	secondaryColor:
		"var(--icon-secondary, color-mix(in srgb, currentColor 38%, transparent))",
});

export function createFillIcon(
	displayName: string,
	source: FillIconSource,
): IconComponent<WebFillIconProps> {
	return factories.createFillIcon(
		displayName,
		source,
	) as IconComponent<WebFillIconProps>;
}

export function createOutlineIcon(
	displayName: string,
	source: StrokedOutlineIconSource,
): IconComponent<WebOutlineIconProps>;
export function createOutlineIcon(
	displayName: string,
	source: ExpandedOutlineIconSource,
): IconComponent<WebExpandedOutlineIconProps>;
export function createOutlineIcon(
	displayName: string,
	source: StrokedOutlineIconSource | ExpandedOutlineIconSource,
): IconComponent<WebOutlineIconProps | WebExpandedOutlineIconProps> {
	return factories.createOutlineIcon(displayName, source) as IconComponent<
		WebOutlineIconProps | WebExpandedOutlineIconProps
	>;
}

export function createDuoToneIcon(
	displayName: string,
	source: DuoToneIconSource,
): IconComponent<WebDuoToneIconProps> {
	return factories.createDuoToneIcon(
		displayName,
		source,
	) as IconComponent<WebDuoToneIconProps>;
}

function renderColorShape(
	shape: ColorIconShape,
	index: number,
	fill: string,
): ReactElement {
	const { fill: _sourceFill, tag, ...geometry } = shape;
	void _sourceFill;
	void tag;
	const key = `${shape.tag}-${index}`;
	const props = { ...geometry, fill, opacity: shape.opacity };
	switch (shape.tag) {
		case "path":
			return <path key={key} {...props} d={shape.d} />;
		case "circle":
			return (
				<circle key={key} {...props} cx={shape.cx} cy={shape.cy} r={shape.r} />
			);
		case "ellipse":
			return (
				<ellipse
					key={key}
					{...props}
					cx={shape.cx}
					cy={shape.cy}
					rx={shape.rx}
					ry={shape.ry}
				/>
			);
		case "rect":
			return (
				<rect
					key={key}
					{...props}
					x={shape.x}
					y={shape.y}
					width={shape.width}
					height={shape.height}
					rx={shape.rx}
					ry={shape.ry}
				/>
			);
		case "line":
			return (
				<line
					key={key}
					{...props}
					x1={shape.x1}
					y1={shape.y1}
					x2={shape.x2}
					y2={shape.y2}
				/>
			);
		case "polyline":
			return <polyline key={key} {...props} points={shape.points} />;
		case "polygon":
			return <polygon key={key} {...props} points={shape.points} />;
		default:
			return <path d="" />;
	}
}

function renderColorGradient(
	gradient: ColorGradient,
	prefix: string,
): ReactElement {
	const id = `${prefix}-${gradient.id}`;
	const stops = gradient.stops.map((stop) => (
		<stop
			key={`${gradient.id}-${stop.offset}-${stop.color}-${stop.opacity ?? 1}`}
			offset={stop.offset}
			stopColor={stop.color}
			stopOpacity={stop.opacity}
		/>
	));
	return gradient.type === "linear" ? (
		<linearGradient
			key={gradient.id}
			id={id}
			x1={gradient.x1}
			y1={gradient.y1}
			x2={gradient.x2}
			y2={gradient.y2}
			gradientUnits={gradient.units}
			gradientTransform={gradient.transform}
		>
			{stops}
		</linearGradient>
	) : (
		<radialGradient
			key={gradient.id}
			id={id}
			cx={gradient.cx}
			cy={gradient.cy}
			r={gradient.r}
			fx={gradient.fx}
			fy={gradient.fy}
			gradientUnits={gradient.units}
			gradientTransform={gradient.transform}
		>
			{stops}
		</radialGradient>
	);
}

export function createColorIcon(
	displayName: string,
	source: ColorIconSource,
): IconComponent<WebColorIconProps> {
	const component = (props: WebColorIconProps): ReactElement => {
		const idPrefix = useId();
		const { size, label, ...svgProps } = props;
		const resolvedSize =
			typeof size === "number" && Number.isFinite(size) && size > 0
				? size
				: DEFAULT_ICON_SIZE;
		const accessibility = label?.trim()
			? { role: "img" as const, "aria-label": label, focusable: false as const }
			: { "aria-hidden": true as const, focusable: false as const };
		return (
			// biome-ignore lint/a11y/noSvgWithoutTitle: the SVG receives role and aria-label through accessibility attributes.
			<svg
				{...svgProps}
				viewBox={source.geometry.viewBox}
				width={resolvedSize}
				height={resolvedSize}
				{...accessibility}
			>
				{source.geometry.gradients?.length ? (
					<defs>
						{source.geometry.gradients.map((gradient) =>
							renderColorGradient(gradient, idPrefix),
						)}
					</defs>
				) : null}
				{source.geometry.shapes.map((shape, index) =>
					renderColorShape(
						shape,
						index,
						typeof shape.fill === "string"
							? shape.fill
							: `url(#${idPrefix}-${shape.fill.gradient})`,
					),
				)}
			</svg>
		);
	};
	component.displayName = displayName;
	return component;
}
